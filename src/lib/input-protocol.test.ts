import { describe, expect, it } from "vitest";
import { contentBox, decodeCommand, encodeCommand, normalizePoint } from "@/lib/input-protocol";

const container = { left: 0, top: 0, width: 1000, height: 500 };

describe("contentBox", () => {
  it("letterboxes a 16:9 video inside a 2:1 container", () => {
    const box = contentBox(container, 1920, 1080);
    expect(box).not.toBeNull();
    expect(box!.width).toBeCloseTo(888.888, 2);
    expect(box!.left).toBeCloseTo(55.555, 2);
    expect(box!.height).toBeCloseTo(500, 2);
  });

  it("pillarboxes a tall video inside a wide container", () => {
    const box = contentBox(container, 1080, 1920);
    expect(box!.height).toBeCloseTo(500, 2);
    expect(box!.width).toBeCloseTo(281.25, 2);
  });

  it("falls back to the container when the video has no dimensions yet", () => {
    expect(contentBox(container, 0, 0)).toEqual(container);
  });

  it("returns null for a zero sized container", () => {
    expect(contentBox({ left: 0, top: 0, width: 0, height: 0 }, 100, 100)).toBeNull();
  });
});

describe("normalizePoint", () => {
  it("maps the center of the frame to 0.5/0.5", () => {
    expect(normalizePoint(500, 250, container, 1920, 1080)).toEqual({ x: 0.5, y: 0.5 });
  });

  it("ignores clicks on the letterbox bars", () => {
    expect(normalizePoint(10, 250, container, 1920, 1080)).toBeNull();
  });

  it("maps the top left of the painted frame", () => {
    const box = contentBox(container, 1920, 1080)!;
    const point = normalizePoint(box.left, box.top, container, 1920, 1080);
    expect(point?.x).toBeCloseTo(0, 5);
    expect(point?.y).toBeCloseTo(0, 5);
  });
});

describe("command codec", () => {
  it("round trips a tap", () => {
    const command = { t: "tap", x: 0.25, y: 0.75 } as const;
    expect(decodeCommand(encodeCommand(command))).toEqual(command);
  });

  it("rejects unknown payloads", () => {
    expect(decodeCommand("not json")).toBeNull();
    expect(decodeCommand(JSON.stringify({ t: "tap", x: "a", y: 1 }))).toBeNull();
    expect(decodeCommand(JSON.stringify({ t: "key", code: "power" }))).toBeNull();
    expect(decodeCommand(JSON.stringify({ t: "text", value: "" }))).toBeNull();
  });

  it("clamps coordinates and swipe duration", () => {
    const command = decodeCommand(
      JSON.stringify({ t: "swipe", x1: -1, y1: 0, x2: 2, y2: 1, ms: 99999 }),
    );
    expect(command).toEqual({ t: "swipe", x1: 0, y1: 0, x2: 1, y2: 1, ms: 2000 });
  });
});
