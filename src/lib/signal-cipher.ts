/**
 * End-to-end encryption for WebRTC signaling messages.
 *
 * Supabase Realtime broadcast channels are reachable by anyone holding the
 * project's publishable key, and SDP payloads contain local IP addresses. The
 * channel name is an unguessable session UUID, but we still encrypt the
 * payload with a key derived from `sessions.session_token` (which only the two
 * participants can read, thanks to RLS). If Web Crypto is unavailable we fall
 * back to plaintext so the session keeps working.
 */

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export type SignalPayload = Record<string, unknown> & { kind: string };

export type SignalEnvelope =
  { enc: false; data: SignalPayload } | { enc: true; iv: string; data: string };

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function subtleCrypto(): SubtleCrypto | null {
  if (typeof globalThis.crypto === "undefined") return null;
  return globalThis.crypto.subtle ?? null;
}

async function deriveKey(token: string): Promise<CryptoKey> {
  const subtle = subtleCrypto();
  if (!subtle) throw new Error("Web Crypto indisponível");
  const digest = await subtle.digest("SHA-256", encoder.encode(`remotecontrol:${token}`));
  return subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export type SignalCipher = {
  seal: (payload: SignalPayload) => Promise<SignalEnvelope>;
  open: (envelope: unknown) => Promise<SignalPayload | null>;
};

function isEnvelope(value: unknown): value is SignalEnvelope {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  if (record["enc"] === false) return typeof record["data"] === "object" && record["data"] !== null;
  return (
    record["enc"] === true && typeof record["iv"] === "string" && typeof record["data"] === "string"
  );
}

export function createSignalCipher(token: string): SignalCipher {
  let keyPromise: Promise<CryptoKey> | null = null;
  const key = () => {
    if (!token) return null;
    keyPromise ??= deriveKey(token);
    return keyPromise;
  };

  return {
    async seal(payload) {
      const pendingKey = key();
      if (!pendingKey) return { enc: false, data: payload };
      try {
        const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
        const encrypted = await subtleCrypto()!.encrypt(
          { name: "AES-GCM", iv },
          await pendingKey,
          encoder.encode(JSON.stringify(payload)),
        );
        return { enc: true, iv: toBase64(iv), data: toBase64(new Uint8Array(encrypted)) };
      } catch {
        return { enc: false, data: payload };
      }
    },

    async open(envelope) {
      if (!isEnvelope(envelope)) return null;
      if (!envelope.enc) return envelope.data;

      const pendingKey = key();
      if (!pendingKey) return null;
      try {
        const decrypted = await subtleCrypto()!.decrypt(
          { name: "AES-GCM", iv: fromBase64(envelope.iv) },
          await pendingKey,
          fromBase64(envelope.data),
        );
        const parsed: unknown = JSON.parse(decoder.decode(decrypted));
        if (!parsed || typeof parsed !== "object") return null;
        const payload = parsed as SignalPayload;
        return typeof payload.kind === "string" ? payload : null;
      } catch {
        return null;
      }
    },
  };
}
