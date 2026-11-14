import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { createSignalCipher } from "@/lib/signal-cipher";

export type SessionRole = "owner" | "viewer";

export type SessionSignal =
  | { kind: "ready" }
  | { kind: "offer"; sdp: string }
  | { kind: "answer"; sdp: string }
  | { kind: "ice"; candidate: RTCIceCandidateInit }
  | { kind: "stop" };

export type PeerPresence = {
  /** Any participant other than this browser. */
  peerOnline: boolean;
  /** The Android agent is in the channel. */
  agentOnline: boolean;
  /** The agent already started capturing the screen. */
  agentReady: boolean;
  agentVersion: string | null;
};

export const EMPTY_PRESENCE: PeerPresence = {
  peerOnline: false,
  agentOnline: false,
  agentReady: false,
  agentVersion: null,
};

type ConnectOptions = {
  sessionId: string;
  /** `sessions.session_token` — used to encrypt the signaling payload. */
  token: string;
  role: SessionRole;
  onSignal: (signal: SessionSignal) => void;
  onPresence: (presence: PeerPresence) => void;
  onReady: () => void;
};

export type SessionChannel = {
  send: (signal: SessionSignal) => void;
  close: () => void;
  ready: () => boolean;
};

type PresenceEntry = { role?: string; ready?: boolean | string; version?: string };

/**
 * Supabase Realtime broadcast channel used as the WebRTC signaling transport.
 * The browser viewer, the owner and the Android agent all join `session:<id>`;
 * no database changes are required.
 */
export function connectSessionChannel({
  sessionId,
  token,
  role,
  onSignal,
  onPresence,
  onReady,
}: ConnectOptions): SessionChannel {
  const cipher = createSignalCipher(token);
  const queue: SessionSignal[] = [];
  let channel: RealtimeChannel | null = null;
  let subscribed = false;
  let closed = false;
  let sendChain: Promise<void> = Promise.resolve();

  function send(signal: SessionSignal) {
    if (closed) return;
    if (!subscribed || !channel) {
      queue.push(signal);
      return;
    }
    sendChain = sendChain
      .then(async () => {
        const target = channel;
        if (closed || !subscribed || !target) return;
        const payload = await cipher.seal(signal);
        await target.send({ type: "broadcast", event: "signal", payload });
      })
      .catch(() => undefined);
  }

  const next = supabase
    .channel(`session:${sessionId}`, {
      config: {
        broadcast: { self: false, ack: false },
        presence: { key: `${role}-${Math.random().toString(36).slice(2, 10)}` },
      },
    })
    .on("broadcast", { event: "signal" }, ({ payload }) => {
      if (closed) return;
      void cipher.open(payload).then((signal) => {
        if (signal && !closed) onSignal(signal as SessionSignal);
      });
    })
    .on("presence", { event: "sync" }, () => {
      if (closed) return;
      const state = next.presenceState<PresenceEntry>();
      const presence: PeerPresence = { ...EMPTY_PRESENCE };
      for (const entries of Object.values(state)) {
        for (const entry of entries) {
          if (!entry.role) continue;
          if (entry.role !== role) presence.peerOnline = true;
          if (entry.role === "agent") {
            presence.agentOnline = true;
            presence.agentReady = entry.ready === true || entry.ready === "true";
            presence.agentVersion = entry.version ?? null;
          }
        }
      }
      onPresence(presence);
    });

  channel = next;

  next.subscribe((status) => {
    if (closed) return;
    if (status === "SUBSCRIBED") {
      subscribed = true;
      void next.track({ role });
      while (queue.length > 0) {
        const queued = queue.shift();
        if (queued) send(queued);
      }
      onReady();
    }
  });

  return {
    send,
    ready: () => subscribed,
    close: () => {
      closed = true;
      subscribed = false;
      queue.length = 0;
      const target = channel;
      channel = null;
      if (!target) return;
      void target.untrack().catch(() => undefined);
      void supabase.removeChannel(target);
    },
  };
}
