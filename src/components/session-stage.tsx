import { useEffect, useRef, useState } from "react";
import {
  Loader2,
  MonitorOff,
  MonitorUp,
  MousePointerClick,
  RefreshCw,
  Share2,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { MediaStatus } from "@/hooks/use-session-media";
import type { SessionRole } from "@/lib/signaling";
import type { ControlCommand } from "@/lib/input-protocol";
import { ControlOverlay } from "@/components/control-overlay";
import { Button } from "@/components/ui/button";

type Props = {
  status: MediaStatus;
  stream: MediaStream | null;
  role: SessionRole;
  sharing: boolean;
  peerOnline: boolean;
  agentOnline: boolean;
  agentReady: boolean;
  controlEnabled: boolean;
  controlReady: boolean;
  error: string | null;
  active: boolean;
  onStartShare: () => void;
  onStopShare: () => void;
  onRetry: () => void;
  onToggleControl: () => void;
  onSendInput: (command: ControlCommand) => boolean;
};

export function SessionStage({
  status,
  stream,
  role,
  sharing,
  peerOnline,
  agentOnline,
  agentReady,
  controlEnabled,
  controlReady,
  error,
  active,
  onStartShare,
  onStopShare,
  onRetry,
  onToggleControl,
  onSendInput,
}: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const hasAudio = (stream?.getAudioTracks().length ?? 0) > 0;
  const canControl = Boolean(stream) && agentOnline;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.srcObject !== stream) video.srcObject = stream;
    if (stream) {
      void video.play().catch(() => undefined);
    }
  }, [stream]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.muted = muted;
  }, [muted]);

  return (
    <div
      id="session-stage"
      className="relative overflow-hidden rounded-xl border bg-black shadow-glow/20"
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={muted}
        className={`aspect-video w-full bg-black object-contain ${stream ? "opacity-100" : "opacity-0"}`}
      />

      {stream && controlEnabled && (
        <ControlOverlay videoRef={videoRef} ready={controlReady} onSend={onSendInput} />
      )}

      {stream && controlEnabled && (
        <div className="pointer-events-none absolute left-3 right-3 top-12 rounded-md border border-success/40 bg-success/15 px-3 py-1.5 text-center text-xs text-success backdrop-blur">
          Controle remoto ativo nesta sessão autorizada — suas ações são enviadas ao dispositivo.
        </div>
      )}

      {stream && canControl && (
        <button
          type="button"
          onClick={onToggleControl}
          title={
            controlEnabled
              ? "Desativar o envio de cliques, gestos e texto"
              : "Ativar controle remoto (requer confirmação)"
          }
          className={`absolute left-3 top-3 flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs backdrop-blur ${
            controlEnabled
              ? "border-success/40 bg-success/20 text-success"
              : "border-white/15 bg-black/60 text-white hover:bg-black/80"
          }`}
        >
          <MousePointerClick className="size-3.5" />
          {controlEnabled ? "Controle ativo" : "Controlar dispositivo"}
        </button>
      )}

      {stream && hasAudio && (
        <button
          type="button"
          onClick={() => setMuted((value) => !value)}
          className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-md border border-white/15 bg-black/60 px-2.5 py-1.5 text-xs text-white backdrop-blur hover:bg-black/80"
        >
          {muted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
          {muted ? "Ativar som" : "Silenciar"}
        </button>
      )}

      {!stream && (
        <div className="absolute inset-0 grid place-items-center bg-background/80 p-6 text-center">
          <div className="max-w-md">
            {!active ? (
              <>
                <MonitorOff className="mx-auto size-10 text-muted-foreground" />
                <p className="mt-3 font-medium">Sessão encerrada</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Esta sessão não está mais ativa. Solicite uma nova autorização para conectar
                  novamente.
                </p>
              </>
            ) : error ? (
              <>
                <MonitorOff className="mx-auto size-10 text-destructive" />
                <p className="mt-3 font-medium">Não foi possível conectar</p>
                <p className="mt-1 text-sm text-muted-foreground">{error}</p>
                <Button variant="outline" className="mt-4" onClick={onRetry}>
                  <RefreshCw /> Tentar novamente
                </Button>
              </>
            ) : status === "connecting" ? (
              <>
                <Loader2 className="mx-auto size-10 animate-spin text-primary" />
                <p className="mt-3 font-medium">Conectando transmissão…</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Negociando um canal direto entre este navegador e o aparelho.
                </p>
              </>
            ) : role === "owner" && agentOnline ? (
              <>
                <Loader2 className="mx-auto size-10 animate-pulse text-primary" />
                <p className="mt-3 font-medium">
                  {agentReady ? "O aparelho está transmitindo" : "Agente conectado"}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {agentReady
                    ? "A transmissão acontece direto do aparelho para o solicitante. Você pode encerrar a sessão a qualquer momento."
                    : "Autorize a captura de tela na notificação do aparelho para começar a transmitir."}
                </p>
              </>
            ) : role === "owner" && !sharing ? (
              <>
                <MonitorUp className="mx-auto size-10 text-primary" />
                <p className="mt-3 font-medium">Compartilhe a tela deste dispositivo</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  O agente Android não está conectado, então você pode transmitir pelo navegador
                  (somente visualização). Para permitir o controle remoto, instale o APK no
                  aparelho.
                </p>
                <Button variant="glow" className="mt-4" onClick={onStartShare}>
                  <Share2 /> Compartilhar tela
                </Button>
              </>
            ) : role === "owner" ? (
              <>
                <Loader2 className="mx-auto size-10 animate-spin text-primary" />
                <p className="mt-3 font-medium">Você está transmitindo</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Aguardando o solicitante entrar na sessão.
                  {peerOnline ? " O par já está conectado; iniciando a transmissão…" : ""}
                </p>
                <Button variant="outline" className="mt-4" onClick={onStopShare}>
                  Parar compartilhamento
                </Button>
              </>
            ) : agentOnline ? (
              <>
                <Loader2 className="mx-auto size-10 animate-pulse text-primary" />
                <p className="mt-3 font-medium">Aguardando a captura de tela</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  O agente está conectado, mas o proprietário ainda precisa autorizar a captura no
                  aparelho. A tela aparece aqui assim que ele confirmar.
                </p>
              </>
            ) : (
              <>
                <Loader2 className="mx-auto size-10 animate-pulse text-primary" />
                <p className="mt-3 font-medium">Aguardando o proprietário</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  O proprietário precisa abrir esta sessão e liberar a transmissão. Com o agente
                  Android instalado, ele só precisa autorizar a captura no aparelho — e o controle
                  remoto fica disponível.
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
