import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { devicesQuery, sessionsQuery } from "@/lib/queries";
import { fmtDate, formatCode, isOnline, OS_LABEL } from "@/lib/remote";
import { PageHeader, Panel } from "@/components/page";
import { StatusDot, StatusPill } from "@/components/status";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_app/devices/$id")({
  head: () => ({ meta: [{ title: "Dispositivo — RemoteControl" }, { name: "description", content: "Detalhes e histórico do dispositivo." }, { property: "og:title", content: "Dispositivo — RemoteControl" }, { property: "og:description", content: "Detalhes e histórico do dispositivo." }] }),
  component: DevicePage,
});

function DevicePage() {
  const { id } = Route.useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { data: devices = [] } = useQuery(devicesQuery);
  const { data: sessions = [] } = useQuery(sessionsQuery);
  const d = devices.find((x) => x.id === id);
  if (!d) return <p className="text-muted-foreground">Dispositivo não encontrado.</p>;
  const hist = sessions.filter((s) => s.device_id === id);
  async function revoke() {
    if (!confirm("Revogar este dispositivo e todas as autorizações?")) return;
    const { error } = await supabase.rpc("revoke_device", { p_device_id: id });
    if (error) { toast.error(error.message); return; }
    toast.success("Dispositivo revogado"); qc.invalidateQueries();
  }
  async function remove() {
    if (!confirm("Remover definitivamente?")) return;
    const { error } = await supabase.from("devices").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    qc.invalidateQueries(); nav({ to: "/devices" });
  }
  return (
    <>
      <PageHeader title={d.name} sub={`${OS_LABEL[d.os]} · ${d.model || "Modelo não informado"}`}>
        {!d.revoked_at && <Button variant="outline" onClick={revoke}>Revogar autorizações</Button>}
        <Button variant="destructive" onClick={remove}>Remover</Button>
      </PageHeader>
      <Panel className="grid gap-4 p-6 sm:grid-cols-3">
        <div><p className="text-xs text-muted-foreground">ID exclusivo</p><p className="font-mono text-xl text-primary">{formatCode(d.device_code)}</p></div>
        <div><p className="text-xs text-muted-foreground">Status</p>{d.revoked_at ? <span className="text-destructive">Revogado</span> : <StatusDot online={isOnline(d.last_seen_at)} />}</div>
        <div><p className="text-xs text-muted-foreground">Última conexão</p><p>{fmtDate(d.last_seen_at)}</p></div>
      </Panel>
      <Panel className="mt-6">
        <h2 className="border-b px-5 py-4 font-medium">Histórico de sessões</h2>
        {hist.length === 0 ? <p className="p-6 text-sm text-muted-foreground">Sem sessões.</p> : (
          <ul className="divide-y">{hist.map((s) => (
            <li key={s.id} className="flex items-center justify-between px-5 py-3 text-sm">
              <span>{s.requester_email} · {fmtDate(s.started_at)}</span><StatusPill status={s.status} />
            </li>))}</ul>)}
      </Panel>
    </>
  );
}
