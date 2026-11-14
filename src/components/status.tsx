import { cn } from "@/lib/utils";

export function StatusDot({ online, className }: { online: boolean; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xs font-medium",
        online ? "text-success" : "text-muted-foreground",
        className,
      )}
    >
      <span className={cn("size-2 rounded-full bg-current", online && "pulse-dot")} />
      {online ? "Online" : "Offline"}
    </span>
  );
}

const STYLES: Record<string, string> = {
  pending: "bg-warning/15 text-warning border-warning/30",
  accepted: "bg-success/15 text-success border-success/30",
  active: "bg-success/15 text-success border-success/30",
  rejected: "bg-destructive/15 text-destructive border-destructive/30",
  expired: "bg-muted text-muted-foreground border-border",
  cancelled: "bg-muted text-muted-foreground border-border",
  ended: "bg-muted text-muted-foreground border-border",
};
const LABELS: Record<string, string> = {
  pending: "Aguardando",
  accepted: "Autorizada",
  active: "Ativa",
  rejected: "Rejeitada",
  expired: "Expirada",
  cancelled: "Cancelada",
  ended: "Encerrada",
};
export function StatusPill({ status }: { status: string }) {
  return (
    <span className={cn("rounded-full border px-2 py-0.5 text-xs font-medium", STYLES[status])}>
      {LABELS[status] ?? status}
    </span>
  );
}
