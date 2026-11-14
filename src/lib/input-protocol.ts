/**
 * Wire format for remote control commands sent from the browser to the Android
 * agent over the WebRTC data channel. Coordinates are normalized (0–1) against
 * the transmitted video frame, so the agent can map them to whatever screen
 * size/orientation it has at injection time.
 */

export type ControlKey = "back" | "home" | "recents" | "enter" | "delete";

export type ControlCommand =
  | { t: "tap"; x: number; y: number }
  | { t: "long"; x: number; y: number }
  | { t: "swipe"; x1: number; y1: number; x2: number; y2: number; ms: number }
  | { t: "scroll"; x: number; y: number; dy: number }
  | { t: "key"; code: ControlKey }
  | { t: "text"; value: string };

export type Box = { left: number; top: number; width: number; height: number };

const KEYS: ControlKey[] = ["back", "home", "recents", "enter", "delete"];

function clamp(value: number) {
  return Math.min(1, Math.max(0, value));
}

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * Rect actually painted by a `object-contain` video inside its element. Clicks
 * on the letterbox bars must not be translated into taps.
 */
export function contentBox(container: Box, videoWidth: number, videoHeight: number): Box | null {
  if (container.width <= 0 || container.height <= 0) return null;
  if (videoWidth <= 0 || videoHeight <= 0) return container;

  const containerRatio = container.width / container.height;
  const videoRatio = videoWidth / videoHeight;

  let width = container.width;
  let height = container.height;
  if (videoRatio > containerRatio) {
    height = width / videoRatio;
  } else {
    width = height * videoRatio;
  }

  return {
    left: container.left + (container.width - width) / 2,
    top: container.top + (container.height - height) / 2,
    width,
    height,
  };
}

/** Converts a pointer position to normalized video coordinates, or null outside the frame. */
export function normalizePoint(
  clientX: number,
  clientY: number,
  container: Box,
  videoWidth: number,
  videoHeight: number,
): { x: number; y: number } | null {
  const box = contentBox(container, videoWidth, videoHeight);
  if (!box) return null;
  const x = (clientX - box.left) / box.width;
  const y = (clientY - box.top) / box.height;
  if (x < 0 || x > 1 || y < 0 || y > 1) return null;
  return { x, y };
}

export function encodeCommand(command: ControlCommand): string {
  return JSON.stringify(command);
}

export function decodeCommand(raw: string): ControlCommand | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const value = parsed as Record<string, unknown>;

  switch (value["t"]) {
    case "tap":
    case "long":
      if (!isNumber(value["x"]) || !isNumber(value["y"])) return null;
      return { t: value["t"], x: clamp(value["x"]), y: clamp(value["y"]) };
    case "swipe":
      if (
        !isNumber(value["x1"]) ||
        !isNumber(value["y1"]) ||
        !isNumber(value["x2"]) ||
        !isNumber(value["y2"])
      ) {
        return null;
      }
      return {
        t: "swipe",
        x1: clamp(value["x1"]),
        y1: clamp(value["y1"]),
        x2: clamp(value["x2"]),
        y2: clamp(value["y2"]),
        ms: isNumber(value["ms"]) ? Math.min(2000, Math.max(50, value["ms"])) : 250,
      };
    case "scroll":
      if (!isNumber(value["x"]) || !isNumber(value["y"]) || !isNumber(value["dy"])) return null;
      return { t: "scroll", x: clamp(value["x"]), y: clamp(value["y"]), dy: value["dy"] };
    case "key":
      if (!KEYS.includes(value["code"] as ControlKey)) return null;
      return { t: "key", code: value["code"] as ControlKey };
    case "text":
      if (typeof value["value"] !== "string" || value["value"].length === 0) return null;
      return { t: "text", value: value["value"].slice(0, 2000) };
    default:
      return null;
  }
}
