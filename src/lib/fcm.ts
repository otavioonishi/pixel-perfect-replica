/**
 * Server-only Firebase Cloud Messaging HTTP v1 sender.
 *
 * Credentials come from server secrets (never VITE_*): either the full
 * FCM_SERVICE_ACCOUNT_JSON or FCM_PROJECT_ID + FCM_CLIENT_EMAIL +
 * FCM_PRIVATE_KEY. No secret is bundled into the browser.
 */

type Credentials = {
  projectId: string;
  clientEmail: string;
  privateKey: string;
};

function env(name: string): string {
  return process.env?.[name]?.trim() ?? "";
}

function credentials(): Credentials | null {
  const raw = env("FCM_SERVICE_ACCOUNT_JSON");
  let projectId = env("FCM_PROJECT_ID");
  let clientEmail = env("FCM_CLIENT_EMAIL");
  let privateKey = env("FCM_PRIVATE_KEY");

  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      projectId = typeof parsed["project_id"] === "string" ? parsed["project_id"] : projectId;
      clientEmail =
        typeof parsed["client_email"] === "string" ? parsed["client_email"] : clientEmail;
      privateKey = typeof parsed["private_key"] === "string" ? parsed["private_key"] : privateKey;
    } catch (error) {
      console.error("[fcm] invalid FCM_SERVICE_ACCOUNT_JSON", error);
      return null;
    }
  }

  privateKey = privateKey.replace(/\\n/g, "\n");
  if (!projectId || !clientEmail || !privateKey) return null;
  return { projectId, clientEmail, privateKey };
}

function base64Url(value: ArrayBuffer | string): string {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : new Uint8Array(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function pkcs8(privateKey: string): Uint8Array<ArrayBuffer> {
  const base64 = privateKey
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\s+/g, "");
  const binary = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function googleAccessToken(cred: Credentials): Promise<string> {
  const issuedAt = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64Url(
    JSON.stringify({
      iss: cred.clientEmail,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: issuedAt,
      exp: issuedAt + 3600,
    }),
  );
  const unsigned = `${header}.${claims}`;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pkcs8(cred.privateKey),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(unsigned),
  );
  const assertion = `${unsigned}.${base64Url(signature)}`;

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  if (!response.ok) {
    throw new Error(`FCM OAuth failed (${response.status}): ${await response.text()}`);
  }
  const payload = (await response.json()) as { access_token?: string };
  if (!payload.access_token) throw new Error("FCM OAuth returned no access token");
  return payload.access_token;
}

export async function sendFcmPush(input: {
  token: string;
  data: Record<string, string>;
}): Promise<boolean> {
  const cred = credentials();
  if (!cred) return false;
  try {
    const accessToken = await googleAccessToken(cred);
    const response = await fetch(
      `https://fcm.googleapis.com/v1/projects/${cred.projectId}/messages:send`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          // Data-only: the app always receives onMessageReceived and posts its
          // own notification on the existing `session` channel.
          message: {
            token: input.token,
            data: input.data,
            android: { priority: "HIGH" },
          },
        }),
      },
    );
    if (!response.ok) {
      console.error(`[fcm] send failed (${response.status}): ${await response.text()}`);
      return false;
    }
    return true;
  } catch (error) {
    console.error("[fcm] send error", error);
    return false;
  }
}
