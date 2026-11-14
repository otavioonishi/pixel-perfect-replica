import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Maximize, MonitorOff } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { sessionsQuery } from "@/lib/queries";
import { useRealtimeInvalidate } from "@/lib/remote";
import { PageHeader, Panel } from "@/components/page";
import { StatusPill } from "@/components/status";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_app/session/$id")({
  head: () => ({ meta: [{ title: "Sessão remota — RemoteControl" }, { name: "description", content: "Visualização remota da sessão." }, { property: "og:title", content: "Sessão remota — RemoteControl" }, { property: "og:description", content: "Visualização remota da sessão." }] }),
  component: SessionView,
});

function SessionView() {
  const { id } = Route.useParams();
  const nav = useNavigate();
  const { data = [] } = useQuery(sessionsQuery);
  useRealtimeInvalidate(["sessions"], [["sessions"]]);
  const s = data.find((x) => x.id === id);
  if (!s) return <p className="text-muted-foreground">Sessão não encontrada.</p>;
  return (
    <>
      <PageHeader title={s.device_name ?? "Sessão"} sub={`Sessão ${s.id.slice(0, 8)} · expira ${new Date(s.expires_at).toLocaleTimeString("pt-BR")}`}>
        <StatusPill status={s.status} />
        <Button variant="outline" onClick={() => document.getElementById("stage")?.requestFullscreen()}><Maximize /> Tela cheia</Button>
        {s.status === "active" && <Button variant="destructive" onClick={async () => { await supabase.rpc("end_session", { p_session_id: id }); nav({ to: "/dashboard" }); }}>Encerrar sessão</Button>}
      </PageHeader>
      <div className="mb-3 flex gap-6 text-xs text-muted-foreground"><span>Qualidade: —</span><span>Latência: —</span><span>Resolução: —</span></div>
      <Panel className="grid-bg grid aspect-video place-items-center" >
        <div id="stage" className="text-center">
          <MonitorOff className="mx-auto size-10 text-primary" />
          <p className="mt-3 font-medium">Transmissão ainda não implementada</p>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">A sessão foi autorizada, mas a transmissão de tela via WebRTC depende do app nativo Android/Windows, que ainda não existe.</p>
        </div>
      </Panel>
    </>
  );
}
