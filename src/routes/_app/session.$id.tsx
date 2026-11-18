import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Download,
  Info,
  Maximize,
  PhoneOff,
  Share2,
  ShieldCheck,
  Square,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { sessionQuery } from "@/lib/queries";
import { fmtDate, useRealtimeInvalidate } from "@/lib/remote";
import type { SessionRole } from "@/lib/signaling";
import { useSessionMedia } from "@/hooks/use-session-media";
import { PageHeader, Panel } from "@/components/page";
import { StatusPill } from "@/components/status";
import { ConnectionQuality } from "@/components/connection-quality";
import { SessionStage } from "@/components/session-stage";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/_app/session/$id")({
  head: () => ({
    meta: [
      { title: "Sessão remota — RemoteControl" },
      { name: "description", content: "Transmissão de tela da sessão remota autorizada." },
      { property: "og:title", content: "Sessão remota — RemoteControl" },
      { property: "og:description", content: "Transmissão de tela da sessão remota autorizada." },
    ],
  }),
  component: SessionView,
});

function SessionView() {
  const { id } = Route.useParams();
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const queryClient = useQueryClient();
  const { data: session, isPending } = useQuery(sessionQuery(id));
  useRealtimeInvalidate(["sessions"], [["sessions"], ["session", id]]);
  const [controlEnabled, setControlEnabled] = useState(false);

  const active = session?.status === "active";
  const role: SessionRole = session && user && session.owner_id === user.id ? "owner" : "viewer";
  const media = useSessionMedia({
    sessionId: session?.id ?? "",
    token: session?.session_token ?? "",
    role,
    enabled: Boolean(session) && active,
  });

  function fullscreen() {
    void document.getElementById("session-stage")?.requestFullscreen?.();
  }

  async function endSession() {
    if (!session) return;
    const { error } = await supabase.rpc("end_session", { p_session_id: session.id });
    if (error) {
      toast.error(error.message);
      return;
    }
    media.stopShare();
    toast.success("Sessão encerrada");
    await queryClient.invalidateQueries({ queryKey: ["sessions"] });
    await queryClient.invalidateQueries({ queryKey: ["session", session.id] });
    nav({ to: "/dashboard" });
  }

  function requestBrowserShare() {
    if (!active || role !== "owner" || media.agentOnline || media.sharing) return;
    const ok = window.confirm(
      "Compartilhar a tela deste navegador com o solicitante?\n\n" +
        "• A transmissão acontece apenas nesta sessão autorizada e pode ser interrompida a qualquer momento.\n" +
        "• No modo navegador→navegador o acesso é somente visualização (sem controle remoto).\n" +
        "• Na próxima etapa o navegador pedirá para você escolher o que deseja compartilhar.\n\n" +
        "Deseja continuar?",
    );
    if (!ok) return;
    void media.startShare();
  }

  function toggleControl() {
    if (!active) return;
    if (!controlEnabled) {
      const ok = window.confirm(
        "Ativar o controle remoto deste dispositivo?\n\n" +
          "• Cliques, gestos, teclas e texto digitados aqui serão enviados ao aparelho durante esta sessão autorizada.\n" +
          "• Ative apenas se você tem o consentimento do proprietário e confia nesta sessão.\n" +
          "• Você pode desativar o controle ou encerrar a sessão a qualquer momento.\n\n" +
          "Deseja ativar o controle remoto?",
      );
      if (!ok) return;
      setControlEnabled(true);
      return;
    }
    setControlEnabled(false);
  }

  if (isPending || loading) {
    return (
      <>
        <Skeleton className="mb-6 h-10 w-64" />
        <Skeleton className="aspect-video w-full rounded-xl" />
      </>
    );
  }

  if (!session) {
    return (
      <>
        <PageHeader
          title="Sessão não encontrada"
          sub="Ela pode ter sido removida ou você não tem acesso."
        >
          <Button asChild variant="outline">
            <Link to="/dashboard">
              <ArrowLeft /> Voltar ao dashboard
            </Link>
          </Button>
        </PageHeader>
        <Panel className="p-8 text-sm text-muted-foreground">
          Verifique se o link está correto. Apenas o proprietário do dispositivo e o solicitante
          podem abrir uma sessão.
        </Panel>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={session.device_name ?? "Sessão remota"}
        sub={`Sessão ${session.id.slice(0, 8)} · iniciada ${fmtDate(session.started_at)}`}
      >
        <StatusPill status={session.status} />
        {active &&
          role === "owner" &&
          !media.agentOnline &&
          (media.sharing ? (
            <Button variant="outline" onClick={() => media.stopShare()}>
              <Square /> Parar compartilhamento
            </Button>
          ) : (
            <Button variant="glow" onClick={requestBrowserShare}>
              <Share2 /> Compartilhar tela
            </Button>
          ))}
        <Button variant="outline" onClick={fullscreen}>
          <Maximize /> Tela cheia
        </Button>
        {active && (
          <Button variant="destructive" onClick={() => void endSession()}>
            <PhoneOff /> Encerrar sessão
          </Button>
        )}
      </PageHeader>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <ConnectionQuality stats={media.stats} peerOnline={media.peerOnline} />
        <span className="text-xs text-muted-foreground">Expira {fmtDate(session.expires_at)}</span>
      </div>

      {active && (controlEnabled || (role === "owner" && (media.sharing || media.agentReady))) && (
        <div className="mb-3 flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/5 px-4 py-3 text-sm text-warning">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" />
          <p>
            {controlEnabled
              ? "Controle remoto ativo: cliques, gestos, teclas e texto são enviados ao dispositivo apenas durante esta sessão autorizada. Você pode desativar o controle ou encerrar a sessão a qualquer momento."
              : role === "owner" && media.agentReady
                ? "O aparelho está transmitindo a tela nesta sessão autorizada. Você pode encerrar a sessão a qualquer momento para interromper o acesso."
                : "Você está transmitindo sua tela nesta sessão autorizada (somente visualização no modo navegador). Você pode parar o compartilhamento ou encerrar a sessão a qualquer momento."}
          </p>
        </div>
      )}

      <SessionStage
        status={media.status}
        stream={media.remoteStream}
        role={role}
        sharing={media.sharing}
        peerOnline={media.peerOnline}
        agentOnline={media.agentOnline}
        agentReady={media.agentReady}
        controlEnabled={controlEnabled}
        controlReady={media.controlReady}
        error={media.error}
        active={active}
        onStartShare={requestBrowserShare}
        onStopShare={media.stopShare}
        onRetry={media.retry}
        onToggleControl={toggleControl}
        onSendInput={media.sendInput}
      />

      <div className="mt-6 grid gap-6 md:grid-cols-4">
        <Panel className="p-5">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Solicitante</p>
          <p className="mt-1 truncate text-sm">
            {session.requester_email ?? "—"}
            {session.requester_id === user?.id ? " (você)" : ""}
          </p>
        </Panel>
        <Panel className="p-5">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Proprietário</p>
          <p className="mt-1 truncate text-sm">
            {session.owner_id === user?.id ? "Você" : "Outra conta autorizada"}
          </p>
        </Panel>
        <Panel className="p-5">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Agente Android</p>
          <p className="mt-1 flex items-center gap-2 text-sm">
            {media.agentOnline ? (
              <>
                <span className="size-2 rounded-full bg-success" />
                {media.agentReady ? "Transmitindo" : "Conectado"}
                {media.agentVersion ? (
                  <span className="font-mono text-xs text-muted-foreground">
                    v{media.agentVersion}
                  </span>
                ) : null}
              </>
            ) : (
              <>
                <span className="size-2 rounded-full bg-muted-foreground" />
                Não conectado
              </>
            )}
          </p>
        </Panel>
        <Panel className="p-5">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Encerrada em</p>
          <p className="mt-1 text-sm">
            {session.ended_at ? fmtDate(session.ended_at) : "Em aberto"}
          </p>
        </Panel>
      </div>

      <Panel className="mt-6 flex flex-wrap items-start justify-between gap-4 p-5">
        <div className="flex gap-3 text-sm text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0 text-primary" />
          <div className="space-y-1">
            {media.agentOnline ? (
              <>
                <p>
                  O agente Android está conectado e transmite a tela direto do aparelho. Ative{" "}
                  <span className="font-medium text-foreground">Controlar dispositivo</span> para
                  enviar toques, gestos, botões e texto.
                </p>
                <p>
                  Coordenadas são normalizadas: o toque cai no mesmo ponto da tela do aparelho,
                  independente do zoom ou do tamanho da janela. <kbd>Esc</kbd> volta,{" "}
                  <kbd>Enter</kbd> confirma e <kbd>Backspace</kbd> apaga.
                </p>
              </>
            ) : (
              <>
                <p>
                  Sem o agente Android o painel funciona no modo navegador→navegador: o proprietário
                  precisa manter esta página aberta e compartilhar a tela. Esse modo é somente
                  visualização.
                </p>
                <p>
                  Para transmitir do aparelho e permitir o controle remoto, instale o APK e vincule
                  o dispositivo pelo ID de 9 dígitos.
                </p>
              </>
            )}
            <p className="text-xs">
              Redes muito restritivas podem precisar de um servidor TURN (
              <code className="font-mono text-xs">VITE_TURN_URL</code>).
            </p>
          </div>
        </div>
        {!media.agentOnline && (
          <Button asChild variant="outline">
            <Link to="/download">
              <Download /> Baixar app Android
            </Link>
          </Button>
        )}
      </Panel>
    </>
  );
}
