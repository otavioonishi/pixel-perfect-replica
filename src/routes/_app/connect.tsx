import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { requestsQuery } from "@/lib/queries";
import { fmtDate, useRealtimeInvalidate } from "@/lib/remote";
import { PageHeader, Panel } from "@/components/page";
import { StatusPill } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_app/connect")({
  head: () => ({ meta: [{ title: "Conexão Remota — RemoteControl" }, { name: "description", content: "Solicite acesso a um dispositivo pelo ID." }, { property: "og:title", content: "Conexão Remota — RemoteControl" }, { property: "og:description", content: "Solicite acesso a um dispositivo pelo ID." }] }),
  component: Connect,
});

function Connect() {
  const { user } = useAuth();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const { data = [] } = useQuery(requestsQuery);
  useRealtimeInvalidate(["session_requests"], [["requests"]]);
  const mine = data.filter((r) => r.requester_id === user?.id);
  async function send(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    const { error } = await supabase.rpc("request_connection", { p_device_code: code });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Solicitação enviada. Aguardando o proprietário."); setCode("");
  }
  return (
    <>
      <PageHeader title="Conexão Remota" sub="Nenhuma conexão acontece sem autorização do proprietário." />
      <Panel className="p-6">
        <form onSubmit={send} className="flex flex-col gap-3 sm:flex-row">
          <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="ID do dispositivo (9 dígitos)" className="font-mono text-lg" required />
          <Button variant="glow" disabled={busy}>Solicitar acesso</Button>
        </form>
      </Panel>
      <Panel className="mt-6">
        <h2 className="border-b px-5 py-4 font-medium">Minhas solicitações</h2>
        <ul className="divide-y">{mine.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
            <div className="flex-1"><p>{r.device_name}</p><p className="text-xs text-muted-foreground">Código <span className="font-mono text-primary">{r.connection_code}</span> · {fmtDate(r.created_at)}</p></div>
            <StatusPill status={r.status} />
            {r.status === "pending" && <Button size="sm" variant="outline" onClick={() => supabase.rpc("cancel_request", { p_request_id: r.id })}>Cancelar</Button>}
            {r.status === "accepted" && r.session_id && <Button size="sm" asChild><Link to="/session/$id" params={{ id: r.session_id }}>Abrir sessão</Link></Button>}
          </li>))}</ul>
      </Panel>
    </>
  );
}
