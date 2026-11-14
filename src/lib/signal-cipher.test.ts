import { describe, expect, it } from "vitest";
import { createSignalCipher } from "@/lib/signal-cipher";

const hasSubtle = typeof globalThis.crypto !== "undefined" && "subtle" in globalThis.crypto;

describe("signal cipher", () => {
  it("falls back to plaintext without a token", async () => {
    const cipher = createSignalCipher("");
    const payload = { kind: "ready" };
    const sealed = await cipher.seal(payload);
    expect(sealed).toEqual({ enc: false, data: payload });
    expect(await cipher.open(sealed)).toEqual(payload);
  });

  it("rejects malformed envelopes", async () => {
    const cipher = createSignalCipher("token");
    expect(await cipher.open(null)).toBeNull();
    expect(await cipher.open("nope")).toBeNull();
    expect(await cipher.open({ enc: true, iv: 1, data: 2 })).toBeNull();
  });

  it.skipIf(!hasSubtle)("encrypts with the session token and rejects other tokens", async () => {
    const cipher = createSignalCipher("session-token");
    const sealed = await cipher.seal({ kind: "offer", sdp: "v=0" });
    expect(sealed.enc).toBe(true);
    expect(await cipher.open(sealed)).toEqual({ kind: "offer", sdp: "v=0" });

    const attacker = createSignalCipher("another-token");
    expect(await attacker.open(sealed)).toBeNull();
  });
});
