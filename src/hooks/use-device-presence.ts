import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type AgentPresence = {
  online: boolean;
  ready: boolean;
  version: string | null;
};

const OFFLINE: AgentPresence = { online: false, ready: false, version: null };

/**
 * The Android agent keeps a presence entry on `device:<id>` while its
 * foreground service is running. That gives the panel a real-time "agent
 * online" signal without any database change.
 */
export function useAgentPresence(deviceId: string | null) {
  const [presence, setPresence] = useState<AgentPresence>(OFFLINE);

  useEffect(() => {
    if (!deviceId) {
      setPresence(OFFLINE);
      return;
    }

    let disposed = false;
    const channel = supabase.channel(`device:${deviceId}`, {
      config: { presence: { key: `panel-${Math.random().toString(36).slice(2, 10)}` } },
    });

    channel.on("presence", { event: "sync" }, () => {
      if (disposed) return;
      const state = channel.presenceState<{
        role?: string;
        ready?: boolean | string;
        version?: string;
      }>();
      let found: { ready: boolean; version: string | null } | null = null;
      for (const entries of Object.values(state)) {
        for (const entry of entries) {
          if (entry.role !== "agent") continue;
          found = {
            ready: entry.ready === true || entry.ready === "true",
            version: entry.version ?? null,
          };
        }
      }
      setPresence(found ? { online: true, ...found } : OFFLINE);
    });

    channel.subscribe();

    return () => {
      disposed = true;
      void supabase.removeChannel(channel);
    };
  }, [deviceId]);

  return presence;
}
