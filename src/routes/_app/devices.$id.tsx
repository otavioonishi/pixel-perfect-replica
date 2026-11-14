import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Download, Smartphone } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { deviceSessionsQuery, devicesQuery } from "@/lib/queries";
import { fmtDate, formatCode, isOnline, OS_LABEL } from "@/lib/remote";
import { useAgentPresence } from "@/hooks/use-device-presence";
import { PageHeader, Panel } from "@/components/page";
import { StatusDot, StatusPill } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/_app/devices/$id")({
  head: () => ({
    meta: [
      { title: "Dispositivo — RemoteControl" },
      { name: "description", content: "Detalhes e histórico do dispositivo." },
      { property: "og:title", content: "Dispositivo — RemoteControl" },
      { property: "og:description", content: "Detalhes e histórico do dispositivo." },
    ],
  }),
  component: DevicePage,
});

function DevicePage() {
  const { id } = Route.useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { data: devices = [], isPending } = useQuery(devicesQuery);
  const { data: sessions = [] } = useQuery(deviceSessionsQuery(id));
  const device = devices.find((item) => item.id === id);
  const agent = useAgentPresence(device?.os === "android" ? id : null);
  const agentOnline = agent.online || isOnline(device?.last_seen_at ?? null);

  if (isPending && !device) {
    return (
      <>
        <Skeleton className="mb-6 h-10 w-64" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </>
    );
  }

  if (!device) {
    return (
      <>
        <PageHeader title="Dispositivo não encontrado">
          <Button asChild variant="outline">
            <Link to="/devices">
              <ArrowLeft /> Voltar
            </Link>
          </Button>
        </PageHeader>
        <Panel className="p-8 text-sm text-muted-foreground">
          O dispositivo pode ter sido removido definitivamente.
        </Panel>
      </>
    );
  }

  async function revoke() {
    if (!confirm("Revogar este dispositivo e todas as autorizações? O histórico é preservado."))
      return;
    const { error } = await supabase.rpc("revoke_device", { p_device_id: id });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Dispositivo revogado");
    await qc.invalidateQueries();
  }

  async function remove() {
    if (
      !confirm(
        "Excluir definitivamente? Todo o histórico de sessões deste dispositivo também será apagado. Para apenas bloquear novas conexões, use Revogar.",
      )
    )
      return;
    const { error } = await supabase.from("devices").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    await qc.invalidateQueries();
    nav({ to: "/devices" });
  }

  return (
    <>
      <PageHeader
        title={device.name}
        sub={`${OS_LABEL[device.os]} · ${device.model || "Modelo não informado"}`}
      >
        <Button asChild variant="outline">
          <Link to="/devices">
            <ArrowLeft /> Dispositivos
          </Link>
        </Button>
        {!device.revoked_at && (
          <Button variant="outline" onClick={() => void revoke()}>
            Revogar autorizações
          </Button>
        )}
        <Button variant="destructive" onClick={() => void remove()}>
          Excluir
        </Button>
      </PageHeader>

      <Panel className="grid gap-4 p-6 sm:grid-cols-3">
        <div>
          <p className="text-xs text-muted-foreground">ID exclusivo</p>
          <p className="font-mono text-xl text-primary">{formatCode(device.device_code)}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Status</p>
          {device.revoked_at ? (
            <span className="text-destructive">Revogado</span>
          ) : agent.online ? (
            <span className="text-success">Agente conectado</span>
          ) : agentOnline ? (
            <span className="text-success">Heartbeat recente</span>
          ) : (
            <StatusDot online={false} />
          )}
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Última conexão</p>
          <p>{fmtDate(device.last_seen_at)}</p>
        </div>
      </Panel>

      {!device.revoked_at && (
        <Panel className="mt-6 flex flex-wrap items-start justify-between gap-4 p-5">
          <div className="flex gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-primary">
              <Smartphone className="size-5" />
            </div>
            <div>
              <p className="text-sm font-medium">Agente Android</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {agent.online
                  ? `Conectado${agent.version ? ` · versão ${agent.version}` : ""}${
                      agent.ready ? " · transmitindo" : " · aguardando sessão"
                    }`
                  : "Instale o APK neste aparelho para transmitir a tela e aceitar toques do painel."}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                No app, informe o ID{" "}
                <span className="font-mono text-primary">{formatCode(device.device_code)}</span>{" "}
                para vincular este dispositivo.
              </p>
            </div>
          </div>
          <Button asChild variant="outline">
            <Link to="/download">
              <Download /> Baixar app Android
            </Link>
          </Button>
        </Panel>
      )}

      <Panel className="mt-6">
        <h2 className="border-b px-5 py-4 font-medium">Histórico de sessões</h2>
        {sessions.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">Sem sessões registradas.</p>
        ) : (
          <ul className="divide-y">
            {sessions.map((session) => (
              <li key={session.id}>
                <Link
                  to="/session/$id"
                  params={{ id: session.id }}
                  className="flex items-center justify-between gap-3 px-5 py-3 text-sm hover:bg-accent/40"
                >
                  <span className="truncate">
                    {session.requester_email} · {fmtDate(session.started_at)}
                  </span>
                  <StatusPill status={session.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
