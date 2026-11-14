import { MonitorSmartphone } from "lucide-react";
export function Logo() {
  return (
    <div className="flex items-center gap-2">
      <div className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground shadow-glow">
        <MonitorSmartphone className="size-4" />
      </div>
      <span className="font-semibold tracking-tight">
        Remote<span className="text-primary">Control</span>
      </span>
    </div>
  );
}
