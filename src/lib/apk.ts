const DEFAULT_APK_URL = "/downloads/remotecontrol-agent.apk";

function readEnv(key: string): string | null {
  const value = import.meta.env[key];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export type ApkInfo = {
  url: string;
  version: string;
  sha256: string | null;
  minAndroid: string;
  size: string | null;
};

/**
 * Metadata for the Android agent APK. Everything is overridable through
 * `VITE_APK_*` variables so the same build can point at a release URL or at a
 * file dropped into `public/downloads/`.
 */
export function apkInfo(): ApkInfo {
  return {
    url: readEnv("VITE_APK_URL") ?? DEFAULT_APK_URL,
    version: readEnv("VITE_APK_VERSION") ?? "1.0.0",
    sha256: readEnv("VITE_APK_SHA256"),
    minAndroid: readEnv("VITE_APK_MIN_ANDROID") ?? "8.0",
    size: readEnv("VITE_APK_SIZE_MB"),
  };
}

export function isAbsoluteUrl(url: string) {
  return /^https?:\/\//i.test(url);
}

/**
 * Returns `false` only when we are reasonably sure the file is missing, so the
 * page can show "APK ainda não publicado" instead of a broken download.
 */
export async function isApkPublished(url: string): Promise<boolean> {
  if (typeof window === "undefined") return true;
  try {
    const response = await fetch(url, { method: "HEAD", cache: "no-store" });
    if (response.status === 405) {
      // Some static hosts reject HEAD; fall back to a one byte ranged GET.
      const ranged = await fetch(url, {
        method: "GET",
        headers: { Range: "bytes=0-0" },
        cache: "no-store",
      });
      return ranged.ok || ranged.status === 206;
    }
    return response.ok;
  } catch {
    return false;
  }
}
