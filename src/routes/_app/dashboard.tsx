import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { MonitorSmartphone, Wifi, Radio, History, PlugZap } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { devicesQuery, sessionsQuery } from "@/lib/queries";
import { fmtDate, formatCode, isOnline, OS_LABEL, useRealtimeInvalidate } from "@/lib/remote";
import { PageHeader, Panel } from "@/components/page";
import { StatusDot, StatusPill } from "@/components/status";
import { Button } from "@/components/ui/button";
import { AddDeviceDialog } from "@/components/add-device-dialog";

export const Route = createFileRoute("/_app/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — RemoteControl" },
      { name: "description", content: "Visão geral de dispositivos e sessões." },
      { property: "og:title", content: "Dashboard — RemoteControl" },
      { property: "og:description", content: "Visão geral de dispositivos e sessões." },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const { user } = useAuth();
  const { data: devices = [] } = useQuery({ ...devicesQuery, refetchInterval: 30_000 });
  const { data: sessions = [] } = useQuery(sessionsQuery);
  useRealtimeInvalidate(["devices", "sessions"], [["devices"], ["sessions"]]);

  const active = devices.filter((d) => !d.revoked_at);
  const online = active.filter((d) => isOnline(d.last_seen_at));
  const activeSessions = sessions.filter((s) => s.status === "active");

  const stats = [
    { label: "Dispositivos", value: active.length, icon: MonitorSmartphone },
    { label: "Online", value: online.length, icon: Wifi },
    { label: "Sessões ativas", value: activeSessions.length, icon: Radio },
    { label: "Conexões registradas", value: sessions.length, icon: History },
  ];

  return (
    <>
      <PageHeader title="Dashboard" sub={`Olá, ${user?.email}`}>
        <AddDeviceDialog />
        <Button asChild variant="glow">
          <Link to="/connect">
            <PlugZap /> Iniciar conexão
          </Link>
        </Button>
      </PageHeader>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s, i) => (
          <Panel key={s.label} className="fade-up p-5">
            <div
              className="flex items-center justify-between text-muted-foreground"
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <span className="text-xs uppercase tracking-wider">{s.label}</span>
              <s.icon className="size-4 text-primary" />
            </div>
            <p className="mt-3 font-mono text-3xl font-semibold">{s.value}</p>
          </Panel>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Panel className="lg:col-span-3">
          <div className="flex items-center justify-between border-b px-5 py-4">
            <h2 className="font-medium">Status dos dispositivos</h2>
            <span className="text-xs text-muted-foreground">tempo real</span>
          </div>
          {active.length === 0 ? (
            <p className="p-8 text-center text-sm text-muted-foreground">
              Nenhum dispositivo cadastrado ainda.
            </p>
          ) : (
            <ul className="divide-y">
              {active.slice(0, 8).map((d) => (
                <li key={d.id}>
                  <Link
                    to="/devices/$id"
                    params={{ id: d.id }}
                    className="flex items-center gap-4 px-5 py-3 hover:bg-accent/40"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{d.name}</p>
                      <p className="font-mono text-xs text-muted-foreground">
                        {formatCode(d.device_code)} · {OS_LABEL[d.os]}
                      </p>
                    </div>
                    <StatusDot online={isOnline(d.last_seen_at)} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel className="lg:col-span-2">
          <div className="border-b px-5 py-4">
            <h2 className="font-medium">Histórico de conexões</h2>
          </div>
          {sessions.length === 0 ? (
            <p className="p-8 text-center text-sm text-muted-foreground">Nenhuma sessão ainda.</p>
          ) : (
            <ul className="divide-y">
              {sessions.slice(0, 8).map((s) => (
                <li key={s.id}>
                  <Link
                    to="/session/$id"
                    params={{ id: s.id }}
                    className="flex items-center gap-3 px-5 py-3 hover:bg-accent/40"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{s.device_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {fmtDate(s.started_at)} ·{" "}
                        {s.requester_id === user?.id ? "você acessou" : s.requester_email}
                      </p>
                    </div>
                    <StatusPill status={s.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
