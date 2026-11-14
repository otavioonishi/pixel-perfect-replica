import { describeQuality, formatBitrate, type ConnectionStats } from "@/lib/media-quality";

const TONE_CLASS: Record<string, string> = {
  success: "bg-success/15 text-success border-success/30",
  warning: "bg-warning/15 text-warning border-warning/30",
  muted: "bg-muted text-muted-foreground border-border",
};

export function ConnectionQuality({
  stats,
  peerOnline,
}: {
  stats: ConnectionStats;
  peerOnline: boolean;
}) {
  const quality = describeQuality(stats);
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
      <span className={`rounded-full border px-2 py-0.5 font-medium ${TONE_CLASS[quality.tone]}`}>
        Qualidade: {quality.label}
      </span>
      <span>Latência: {stats.latencyMs !== null ? `${stats.latencyMs} ms` : "—"}</span>
      <span>
        Resolução:{" "}
        {stats.width !== null && stats.height !== null ? `${stats.width}×${stats.height}` : "—"}
      </span>
      <span>Quadros: {stats.fps !== null ? `${Math.round(stats.fps)} fps` : "—"}</span>
      <span>Banda: {formatBitrate(stats.bitrateKbps)}</span>
      <span className={peerOnline ? "text-success" : "text-muted-foreground"}>
        {peerOnline ? "Par conectado" : "Sem par conectado"}
      </span>
    </div>
  );
}
