import "./lib/error-capture";

import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

const APK_FILENAME = "remotecontrol-agent.apk";
const APK_DOWNLOAD_PATHS = new Set([
  "/api/download/remotecontrol-agent.apk",
  "/api/download/agent-apk",
  "/downloads/remotecontrol-agent.apk",
]);

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

async function findApkPath(): Promise<string | null> {
  const candidates = [
    resolve(process.cwd(), "public", "downloads", APK_FILENAME),
    resolve(process.cwd(), ".output", "public", "downloads", APK_FILENAME),
    resolve(process.cwd(), "downloads", APK_FILENAME),
  ];
  for (const candidate of candidates) {
    try {
      const info = await stat(candidate);
      if (info.isFile()) return candidate;
    } catch {
      // try next location
    }
  }
  return null;
}

async function serveApk(request: Request): Promise<Response | null> {
  const { pathname } = new URL(request.url);
  if (!APK_DOWNLOAD_PATHS.has(pathname)) return null;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: { Allow: "GET, HEAD" },
    });
  }

  const filePath = await findApkPath();
  if (!filePath) {
    return new Response("APK não encontrado", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  const headers = new Headers({
    "Content-Type": "application/vnd.android.package-archive",
    "Content-Disposition": `attachment; filename="${APK_FILENAME}"`,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });

  if (request.method === "HEAD") {
    try {
      const info = await stat(filePath);
      headers.set("Content-Length", String(info.size));
    } catch {
      // size unavailable
    }
    return new Response(null, { status: 200, headers });
  }

  try {
    const data = await readFile(filePath);
    headers.set("Content-Length", String(data.byteLength));
    return new Response(data, { status: 200, headers });
  } catch {
    return new Response("Falha ao ler o APK", {
      status: 500,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

// Hosting compresses every response at the edge. Never compress a body (gzip, brotli,
// CompressionStream) or set content-encoding here or in a server route: the body gets encoded
// twice and renders garbled.
export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const apkResponse = await serveApk(request);
      if (apkResponse) return apkResponse;

      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response);
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
