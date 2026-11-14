import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** A device counts as online when its native agent sent a heartbeat in the last 60s. */
export const ONLINE_WINDOW_MS = 60_000;
export function isOnline(lastSeen: string | null, now = Date.now()) {
  return !!lastSeen && now - new Date(lastSeen).getTime() < ONLINE_WINDOW_MS;
}

export function formatCode(code: string) {
  return code.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3");
}

export function fmtDate(d: string | null) {
  if (!d) return "Nunca";
  return new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

export const OS_LABEL: Record<string, string> = {
  android: "Android",
  windows: "Windows",
  web: "Web",
  other: "Outro",
};

/** Invalidates react-query caches whenever remote tables change (RLS filters rows per user). */
export function useRealtimeInvalidate(tables: string[], keys: string[][]) {
  const qc = useQueryClient();
  useEffect(() => {
    const ch = supabase.channel(`rt-${Math.random().toString(36).slice(2)}`);
    tables.forEach((t) =>
      ch.on("postgres_changes", { event: "*", schema: "public", table: t }, () =>
        keys.forEach((k) => qc.invalidateQueries({ queryKey: k })),
      ),
    );
    ch.subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tables.join(","), qc]);
}

export const ACTION_LABEL: Record<string, string> = {
  "device.added": "Dispositivo adicionado",
  "device.removed": "Dispositivo removido",
  "device.revoked": "Dispositivo revogado",
  "request.sent": "Solicitação enviada",
  "request.received": "Solicitação recebida",
  "request.rejected": "Solicitação rejeitada",
  "request.denied": "Acesso negado pelo proprietário",
  "request.cancelled": "Solicitação cancelada",
  "request.invalid_device": "Tentativa com ID inválido",
  "request.rate_limited": "Bloqueado por excesso de tentativas",
  "session.authorized": "Sessão autorizada",
  "session.started": "Sessão iniciada",
  "session.ended": "Sessão encerrada",
};
