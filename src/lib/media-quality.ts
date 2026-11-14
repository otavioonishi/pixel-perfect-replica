export type ConnectionStats = {
  latencyMs: number | null;
  bitrateKbps: number | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  audio: boolean;
};

export const EMPTY_STATS: ConnectionStats = {
  latencyMs: null,
  bitrateKbps: null,
  width: null,
  height: null,
  fps: null,
  audio: false,
};

export type QualityTone = "success" | "warning" | "muted";

export type Quality = { label: string; tone: QualityTone };

/**
 * Maps raw WebRTC stats to a human readable quality label.
 * Exported as a pure function so it can be unit tested without a browser.
 */
export function describeQuality(stats: ConnectionStats): Quality {
  if (stats.latencyMs === null && stats.bitrateKbps === null) {
    return { label: "Aguardando", tone: "muted" };
  }
  const latency = stats.latencyMs ?? 0;
  const bitrate = stats.bitrateKbps ?? 0;

  if (latency <= 120 && bitrate >= 800) return { label: "Excelente", tone: "success" };
  if (latency <= 250 && bitrate >= 300) return { label: "Boa", tone: "success" };
  if (latency <= 450 && bitrate >= 120) return { label: "Instável", tone: "warning" };
  return { label: "Ruim", tone: "warning" };
}

export function formatBitrate(bitrateKbps: number | null): string {
  if (bitrateKbps === null) return "—";
  if (bitrateKbps >= 1000) return `${(bitrateKbps / 1000).toFixed(1)} Mbps`;
  return `${bitrateKbps} kbps`;
}
