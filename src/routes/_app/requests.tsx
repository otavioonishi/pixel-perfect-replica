import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { requestsQuery } from "@/lib/queries";
import { fmtDate, useRealtimeInvalidate } from "@/lib/remote";
import { PageHeader, Panel } from "@/components/page";
import { StatusPill } from "@/components/status";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_app/requests")({
  head: () => ({ meta: [{ title: "Solicitações — RemoteControl" }, { name: "description", content: "Aprove ou rejeite pedidos de acesso aos seus dispositivos." }, { property: "og:title", content: "Solicitações — RemoteControl" }, { property: "og:description", content: "Aprove ou rejeite pedidos de acesso aos seus dispositivos." }] }),
  component: Requests,
});

function Requests() {
  const { user } = useAuth();
  const { data = [] } = useQuery(requestsQuery);
  useRealtimeInvalidate(["session_requests"], [["requests"], ["pending-count"]]);
  const incoming = data.filter((r) => r.owner_id === user?.id);
  async function respond(id: string, accept: boolean) {
    const { error } = await supabase.rpc("respond_request", { p_request_id: id, p_accept: accept });
    if (error) toast.error(error.message); else toast.success(accept ? "Sessão autorizada" : "Rejeitada");
  }
  return (
    <>
      <PageHeader title="Solicitações recebidas" sub="Verifique quem está pedindo acesso antes de aceitar." />
      <Panel><ul className="divide-y">{incoming.length === 0 && <li className="p-6 text-sm text-muted-foreground">Nenhuma solicitação.</li>}
        {incoming.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-4 text-sm">
            <div className="flex-1"><p><b>{r.requester_email}</b> quer acessar <b>{r.device_name}</b></p>
              <p className="text-xs text-muted-foreground">Código {r.connection_code} · {fmtDate(r.created_at)}</p></div>
            <StatusPill status={r.status} />
            {r.status === "pending" && <><Button size="sm" variant="glow" onClick={() => respond(r.id, true)}>Aceitar</Button>
              <Button size="sm" variant="outline" onClick={() => respond(r.id, false)}>Rejeitar</Button></>}
          </li>))}</ul></Panel>
    </>
  );
}
