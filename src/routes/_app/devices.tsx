import { createFileRoute, Link, Outlet, useMatchRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Cpu, Globe, Monitor, Smartphone } from "lucide-react";
import { devicesQuery } from "@/lib/queries";
import { fmtDate, formatCode, isOnline, OS_LABEL, useRealtimeInvalidate } from "@/lib/remote";
import { PageHeader, Panel } from "@/components/page";
import { StatusDot } from "@/components/status";
import { AddDeviceDialog } from "@/components/add-device-dialog";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/_app/devices")({
  head: () => ({
    meta: [
      { title: "Dispositivos — RemoteControl" },
      { name: "description", content: "Gerencie seus dispositivos cadastrados." },
      { property: "og:title", content: "Dispositivos — RemoteControl" },
      { property: "og:description", content: "Gerencie seus dispositivos cadastrados." },
    ],
  }),
  component: DevicesLayout,
});

export const OS_ICON = { android: Smartphone, windows: Monitor, web: Globe, other: Cpu } as const;

function DevicesLayout() {
  const match = useMatchRoute();
  if (match({ to: "/devices/$id", fuzzy: true })) return <Outlet />;
  return <DevicesList />;
}

function DevicesList() {
  const { data: devices = [], isPending } = useQuery({ ...devicesQuery, refetchInterval: 30_000 });
  useRealtimeInvalidate(["devices"], [["devices"]]);

  return (
    <>
      <PageHeader
        title="Dispositivos"
        sub="Cada dispositivo possui um ID exclusivo usado para solicitar conexões."
      >
        <AddDeviceDialog variant="glow" />
      </PageHeader>

      {isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-44 w-full rounded-xl" />
          ))}
        </div>
      ) : devices.length === 0 ? (
        <Panel className="p-12 text-center text-muted-foreground">
          Cadastre seu primeiro dispositivo para começar.
        </Panel>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {devices.map((device) => {
            const Icon = OS_ICON[device.os as keyof typeof OS_ICON] ?? Cpu;
            return (
              <Link key={device.id} to="/devices/$id" params={{ id: device.id }}>
                <Panel
                  className={`fade-up p-5 transition-all hover:border-primary/50 hover:shadow-glow ${device.revoked_at ? "opacity-50" : ""}`}
                >
                  <div className="flex items-start justify-between">
                    <div className="grid size-10 place-items-center rounded-lg bg-accent text-primary">
                      <Icon className="size-5" />
                    </div>
                    {device.revoked_at ? (
                      <span className="text-xs text-destructive">Revogado</span>
                    ) : (
                      <StatusDot online={isOnline(device.last_seen_at)} />
                    )}
                  </div>
                  <h3 className="mt-4 truncate font-medium">{device.name}</h3>
                  <p className="font-mono text-lg tracking-wider text-primary">
                    {formatCode(device.device_code)}
                  </p>
                  <p className="mt-3 truncate text-xs text-muted-foreground">
                    {OS_LABEL[device.os]} · {device.model || "Modelo não informado"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Última conexão: {fmtDate(device.last_seen_at)}
                  </p>
                </Panel>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
