import { describe, expect, it } from "vitest";
import { formatCode, isOnline, ONLINE_WINDOW_MS, OS_LABEL } from "@/lib/remote";

describe("formatCode", () => {
  it("groups the nine digit device code", () => {
    expect(formatCode("123456789")).toBe("123 456 789");
  });

  it("leaves unexpected codes untouched", () => {
    expect(formatCode("abc")).toBe("abc");
  });
});

describe("isOnline", () => {
  const now = Date.parse("2026-01-01T12:00:00.000Z");

  it("is false without a heartbeat", () => {
    expect(isOnline(null, now)).toBe(false);
  });

  it("is true inside the online window", () => {
    expect(isOnline(new Date(now - ONLINE_WINDOW_MS / 2).toISOString(), now)).toBe(true);
  });

  it("is false after the window", () => {
    expect(isOnline(new Date(now - ONLINE_WINDOW_MS - 1).toISOString(), now)).toBe(false);
  });
});

describe("OS_LABEL", () => {
  it("translates known operating systems", () => {
    expect(OS_LABEL["android"]).toBe("Android");
    expect(OS_LABEL["windows"]).toBe("Windows");
    expect(OS_LABEL["web"]).toBe("Web");
  });
});
