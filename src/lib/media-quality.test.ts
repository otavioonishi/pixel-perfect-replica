import { describe, expect, it } from "vitest";
import { describeQuality, formatBitrate, EMPTY_STATS } from "@/lib/media-quality";

describe("describeQuality", () => {
  it("waits while there are no stats", () => {
    expect(describeQuality(EMPTY_STATS)).toEqual({ label: "Aguardando", tone: "muted" });
  });

  it("labels a low latency, high bitrate connection as excellent", () => {
    expect(describeQuality({ ...EMPTY_STATS, latencyMs: 40, bitrateKbps: 2500 }).label).toBe(
      "Excelente",
    );
  });

  it("labels a mid range connection as good", () => {
    expect(describeQuality({ ...EMPTY_STATS, latencyMs: 200, bitrateKbps: 500 }).label).toBe("Boa");
  });

  it("labels a poor connection as unstable", () => {
    expect(describeQuality({ ...EMPTY_STATS, latencyMs: 900, bitrateKbps: 80 })).toEqual({
      label: "Ruim",
      tone: "warning",
    });
  });
});

describe("formatBitrate", () => {
  it("handles missing values", () => {
    expect(formatBitrate(null)).toBe("—");
  });

  it("uses kbps below one megabit", () => {
    expect(formatBitrate(850)).toBe("850 kbps");
  });

  it("uses Mbps above one megabit", () => {
    expect(formatBitrate(2400)).toBe("2.4 Mbps");
  });
});
