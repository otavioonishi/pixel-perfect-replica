import { useCallback, useEffect, useRef, useState } from "react";
import { encodeCommand, type ControlCommand } from "@/lib/input-protocol";
import { EMPTY_STATS, type ConnectionStats } from "@/lib/media-quality";
import {
  connectSessionChannel,
  EMPTY_PRESENCE,
  type PeerPresence,
  type SessionChannel,
  type SessionRole,
  type SessionSignal,
} from "@/lib/signaling";

export type MediaStatus = "idle" | "waiting" | "connecting" | "live" | "error";

type Options = {
  sessionId: string;
  token: string;
  role: SessionRole;
  /** Only opens a channel while the session is active. */
  enabled: boolean;
};

type MediaApi = {
  startShare: () => Promise<void>;
  stopShare: (options?: { notify?: boolean }) => void;
  retry: () => void;
  sendInput: (command: ControlCommand) => boolean;
};

function iceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: ["stun:stun.l.google.com:19302", "stun:global.stun.twilio.com:3478"] },
  ];
  const turnUrl = import.meta.env["VITE_TURN_URL"];
  if (typeof turnUrl === "string" && turnUrl.length > 0) {
    const server: RTCIceServer = { urls: turnUrl };
    const username = import.meta.env["VITE_TURN_USERNAME"];
    const credential = import.meta.env["VITE_TURN_CREDENTIAL"];
    if (typeof username === "string" && username) server.username = username;
    if (typeof credential === "string" && credential) server.credential = credential;
    servers.push(server);
  }
  return servers;
}

function isUserCancelled(error: unknown): boolean {
  return (
    error instanceof DOMException &&
    (error.name === "NotAllowedError" || error.name === "AbortError")
  );
}

function describeMediaError(error: unknown): string {
  if (error instanceof DOMException) {
    switch (error.name) {
      case "NotFoundError":
        return "Nenhuma tela disponível para compartilhar.";
      case "NotReadableError":
        return "O sistema bloqueou a captura de tela. Feche outros gravadores e tente de novo.";
      case "OverconstrainedError":
        return "A resolução pedida não é suportada pelo seu dispositivo.";
      default:
        return `Não foi possível iniciar o compartilhamento (${error.name}).`;
    }
  }
  return "Não foi possível iniciar o compartilhamento de tela.";
}

function numberOf(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function useSessionMedia({ sessionId, token, role, enabled }: Options) {
  const [status, setStatusState] = useState<MediaStatus>("idle");
  const [sharing, setSharing] = useState(false);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [presence, setPresence] = useState<PeerPresence>(EMPTY_PRESENCE);
  const [controlReady, setControlReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<ConnectionStats>(EMPTY_STATS);

  const statusRef = useRef<MediaStatus>("idle");
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const apiRef = useRef<MediaApi | null>(null);
  const previousBytes = useRef<{ bytes: number; at: number } | null>(null);

  useEffect(() => {
    if (!sessionId || !enabled) {
      setStatusState("idle");
      setSharing(false);
      setControlReady(false);
      setPresence(EMPTY_PRESENCE);
      return;
    }

    let disposed = false;
    let channel: SessionChannel | null = null;
    let pc: RTCPeerConnection | null = null;
    let local: MediaStream | null = null;
    let control: RTCDataChannel | null = null;
    let candidates: RTCIceCandidateInit[] = [];
    let peer = false;
    let agent = false;
    let sharingNow = false;
    let readySentAt = 0;

    const updateStatus = (next: MediaStatus) => {
      statusRef.current = next;
      if (!disposed) setStatusState(next);
    };

    const fail = (cause: unknown, message = "Falha na transmissão. Tente novamente.") => {
      console.error("[session-media]", cause);
      if (disposed) return;
      setError(message);
      updateStatus("error");
    };

    function setControlChannel(next: RTCDataChannel | null) {
      control = next;
      if (disposed) return;
      setControlReady(next?.readyState === "open");
      if (!next) return;
      next.onopen = () => {
        if (!disposed) setControlReady(true);
      };
      next.onclose = () => {
        if (!disposed) setControlReady(false);
      };
      next.onerror = () => {
        if (!disposed) setControlReady(false);
      };
    }

    function clearPeer() {
      setControlChannel(null);
      if (pc) {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.ondatachannel = null;
        pc.onconnectionstatechange = null;
        try {
          pc.close();
        } catch {
          // ignore
        }
      }
      pc = null;
      pcRef.current = null;
      candidates = [];
      previousBytes.current = null;
      if (!disposed) setRemoteStream(null);
    }

    function flushCandidates(target: RTCPeerConnection) {
      const pending = candidates;
      candidates = [];
      for (const candidate of pending) {
        void target.addIceCandidate(candidate).catch(() => undefined);
      }
    }

    function createPeer(): RTCPeerConnection {
      clearPeer();
      const connection = new RTCPeerConnection({ iceServers: iceServers() });
      pc = connection;
      pcRef.current = connection;

      connection.onicecandidate = (event) => {
        if (event.candidate) channel?.send({ kind: "ice", candidate: event.candidate.toJSON() });
      };

      connection.ontrack = (event) => {
        const [stream] = event.streams;
        if (stream && !disposed) setRemoteStream(stream);
      };

      // The Android agent is the offerer and creates the `control` data channel;
      // the browser receives it here.
      connection.ondatachannel = (event) => {
        if (event.channel.label === "control") setControlChannel(event.channel);
      };

      connection.onconnectionstatechange = () => {
        switch (connection.connectionState) {
          case "connected":
            setError(null);
            updateStatus("live");
            break;
          case "connecting":
            updateStatus("connecting");
            break;
          case "disconnected":
            updateStatus("connecting");
            break;
          case "failed":
            setError(
              "A conexão direta falhou. Redes muito restritivas exigem um servidor TURN configurado (VITE_TURN_URL).",
            );
            updateStatus("error");
            break;
          default:
            break;
        }
      };

      return connection;
    }

    async function createOffer() {
      if (disposed || role !== "owner" || !sharingNow || !peer) return;
      const current = pc;
      if (
        current &&
        (current.connectionState === "new" ||
          current.connectionState === "connecting" ||
          current.connectionState === "connected")
      ) {
        return;
      }
      setError(null);
      updateStatus("connecting");
      const connection = createPeer();
      if (local) {
        for (const track of local.getTracks()) connection.addTrack(track, local);
      }
      const description = await connection.createOffer();
      await connection.setLocalDescription(description);
      channel?.send({ kind: "offer", sdp: description.sdp ?? "" });
    }

    async function acceptOffer(sdp: string) {
      // Anyone who is not sharing locally can watch: a viewer, or the owner when
      // the Android agent owns the capture.
      if (disposed || sharingNow) return;
      // ICE may arrive before the offer; createPeer() resets the queue, so keep
      // those candidates around and replay them once the offer is applied.
      const early = candidates;
      setError(null);
      updateStatus("connecting");
      const connection = createPeer();
      candidates = early;
      await connection.setRemoteDescription({ type: "offer", sdp });
      if (disposed || pc !== connection) return;
      flushCandidates(connection);
      const answer = await connection.createAnswer();
      await connection.setLocalDescription(answer);
      if (disposed || pc !== connection) return;
      channel?.send({ kind: "answer", sdp: answer.sdp ?? "" });
    }

    async function acceptAnswer(sdp: string) {
      if (!pc) return;
      await pc.setRemoteDescription({ type: "answer", sdp });
      flushCandidates(pc);
    }

    async function acceptCandidate(candidate: RTCIceCandidateInit) {
      if (!pc || !pc.remoteDescription) {
        candidates.push(candidate);
        return;
      }
      await pc.addIceCandidate(candidate).catch(() => undefined);
    }

    function handleSignal(signal: SessionSignal) {
      if (disposed) return;
      switch (signal.kind) {
        case "ready":
          void createOffer().catch((cause) => fail(cause));
          break;
        case "offer":
          void acceptOffer(signal.sdp).catch((cause) => fail(cause));
          break;
        case "answer":
          void acceptAnswer(signal.sdp).catch((cause) => fail(cause));
          break;
        case "ice":
          void acceptCandidate(signal.candidate).catch(() => undefined);
          break;
        case "stop":
          clearPeer();
          updateStatus("waiting");
          break;
        default:
          break;
      }
    }

    function stopShare({ notify = true }: { notify?: boolean } = {}) {
      if (!sharingNow) return;
      sharingNow = false;
      if (!disposed) setSharing(false);
      if (notify) channel?.send({ kind: "stop" });
      clearPeer();
      if (local) {
        for (const track of local.getTracks()) track.stop();
        local = null;
      }
      if (!disposed) {
        setLocalStream(null);
        updateStatus("waiting");
      }
    }

    async function startShare() {
      if (role !== "owner" || sharingNow || disposed) return;
      if (agent) {
        setError("O agente Android deste dispositivo já está transmitindo a tela.");
        return;
      }
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getDisplayMedia) {
        setError("Este navegador não suporta compartilhamento de tela.");
        updateStatus("error");
        return;
      }

      setError(null);
      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: 30 } },
          audio: true,
        });
      } catch (firstError) {
        if (isUserCancelled(firstError)) return;
        try {
          stream = await navigator.mediaDevices.getDisplayMedia({
            video: { frameRate: { ideal: 30 } },
          });
        } catch (secondError) {
          if (isUserCancelled(secondError)) return;
          setError(describeMediaError(secondError));
          updateStatus("error");
          return;
        }
      }

      if (disposed || !stream) return;
      const [videoTrack] = stream.getVideoTracks();
      if (!videoTrack) {
        for (const track of stream.getTracks()) track.stop();
        setError("Nenhuma tela foi selecionada.");
        return;
      }

      local = stream;
      sharingNow = true;
      setLocalStream(stream);
      setSharing(true);
      videoTrack.addEventListener("ended", () => stopShare());
      updateStatus(peer ? "connecting" : "waiting");
      if (peer) void createOffer().catch((cause) => fail(cause));
    }

    function retry() {
      if (disposed) return;
      setError(null);
      clearPeer();
      if (role === "owner" && sharingNow) {
        updateStatus("waiting");
        if (peer) void createOffer().catch((cause) => fail(cause));
      } else {
        updateStatus("waiting");
        readySentAt = 0;
        requestStream();
      }
    }

    function sendInput(command: ControlCommand): boolean {
      const dataChannel = control;
      if (!dataChannel || dataChannel.readyState !== "open") return false;
      try {
        dataChannel.send(encodeCommand(command));
        return true;
      } catch {
        return false;
      }
    }

    /**
     * Asks the Android agent for a fresh offer. The agent resets its peer
     * connection when it gets `ready`, so only ask while we have no usable
     * connection — otherwise every presence update would restart the stream.
     */
    function requestStream() {
      const current = pc;
      if (
        current &&
        (current.connectionState === "new" ||
          current.connectionState === "connecting" ||
          current.connectionState === "connected")
      ) {
        return;
      }
      const now = Date.now();
      if (now - readySentAt < 2_000) return;
      readySentAt = now;
      channel?.send({ kind: "ready" });
    }

    apiRef.current = { startShare, stopShare, retry, sendInput };

    function handlePresence(next: PeerPresence) {
      if (disposed) return;
      peer = next.peerOnline;
      agent = next.agentOnline;
      setPresence(next);

      // The Android agent owns the capture while it is online, so the browser
      // owner must not compete with it.
      if (role === "owner" && next.agentOnline && sharingNow) {
        stopShare({ notify: false });
        return;
      }

      if (!next.peerOnline) {
        clearPeer();
        updateStatus("waiting");
        return;
      }

      if (role === "owner" && sharingNow) {
        void createOffer().catch((cause) => fail(cause));
      } else if (next.agentOnline || role === "viewer") {
        requestStream();
      }
    }

    channel = connectSessionChannel({
      sessionId,
      token,
      role,
      onSignal: handleSignal,
      onPresence: handlePresence,
      onReady: () => {
        if (!sharingNow) updateStatus("waiting");
        if (role === "viewer") channel?.send({ kind: "ready" });
      },
    });

    return () => {
      disposed = true;
      apiRef.current = null;
      if (sharingNow) channel?.send({ kind: "stop" });
      sharingNow = false;
      clearPeer();
      if (local) {
        for (const track of local.getTracks()) track.stop();
        local = null;
      }
      channel?.close();
      channel = null;
    };
  }, [sessionId, token, role, enabled]);

  useEffect(() => {
    if (status !== "live") return;

    const timer = window.setInterval(() => {
      const connection = pcRef.current;
      if (!connection) return;
      void connection
        .getStats()
        .then((report) => {
          let width: number | null = null;
          let height: number | null = null;
          let fps: number | null = null;
          let latency: number | null = null;
          let bytes: number | null = null;

          report.forEach((entry) => {
            const stat = entry as unknown as Record<string, unknown>;
            if (stat["type"] === "inbound-rtp" && stat["kind"] === "video") {
              width = numberOf(stat["frameWidth"]) ?? width;
              height = numberOf(stat["frameHeight"]) ?? height;
              fps = numberOf(stat["framesPerSecond"]) ?? fps;
              bytes = numberOf(stat["bytesReceived"]) ?? bytes;
            }
            if (stat["type"] === "candidate-pair" && stat["state"] === "succeeded") {
              const rtt = numberOf(stat["currentRoundTripTime"]);
              if (rtt !== null) latency = Math.round(rtt * 1000);
            }
          });

          let bitrateKbps: number | null = null;
          const now = performance.now();
          if (bytes !== null) {
            const previous = previousBytes.current;
            if (previous) {
              const elapsed = (now - previous.at) / 1000;
              if (elapsed > 0) {
                bitrateKbps = Math.max(
                  0,
                  Math.round(((bytes - previous.bytes) * 8) / elapsed / 1000),
                );
              }
            }
            previousBytes.current = { bytes, at: now };
          }

          setStats({
            latencyMs: latency,
            bitrateKbps,
            width,
            height,
            fps,
            audio: (remoteStream?.getAudioTracks().length ?? 0) > 0,
          });
        })
        .catch(() => undefined);
    }, 1000);

    return () => window.clearInterval(timer);
  }, [status, remoteStream]);

  const startShare = useCallback(() => apiRef.current?.startShare() ?? Promise.resolve(), []);
  const stopShare = useCallback(
    (options?: { notify?: boolean }) => apiRef.current?.stopShare(options),
    [],
  );
  const retry = useCallback(() => apiRef.current?.retry(), []);
  const sendInput = useCallback((command: ControlCommand) => {
    return apiRef.current?.sendInput(command) ?? false;
  }, []);

  return {
    status,
    sharing,
    localStream,
    remoteStream,
    peerOnline: presence.peerOnline,
    agentOnline: presence.agentOnline,
    agentReady: presence.agentReady,
    agentVersion: presence.agentVersion,
    controlReady,
    error,
    stats,
    startShare,
    stopShare,
    retry,
    sendInput,
  };
}
