import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const EXPIRE_INTERVAL_MS = 30_000;
let lastExpireCall = 0;

/**
 * Marks stale requests/sessions as expired. Called by several queries, so we
 * collapse the RPC to at most one call every 30s instead of one per query.
 */
async function expireStale() {
  const now = Date.now();
  if (now - lastExpireCall < EXPIRE_INTERVAL_MS) return;
  lastExpireCall = now;
  await supabase.rpc("expire_stale");
}

export const devicesQuery = queryOptions({
  queryKey: ["devices"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("devices")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data;
  },
});

export const sessionsQuery = queryOptions({
  queryKey: ["sessions"],
  queryFn: async () => {
    await expireStale();
    const { data, error } = await supabase
      .from("sessions")
      .select("*")
      .order("started_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    return data;
  },
});

export const sessionQuery = (id: string) =>
  queryOptions({
    queryKey: ["session", id],
    queryFn: async () => {
      await expireStale();
      const { data, error } = await supabase
        .from("sessions")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

export const deviceSessionsQuery = (deviceId: string) =>
  queryOptions({
    queryKey: ["devices", deviceId, "sessions"],
    queryFn: async () => {
      await expireStale();
      const { data, error } = await supabase
        .from("sessions")
        .select("*")
        .eq("device_id", deviceId)
        .order("started_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data;
    },
  });

export const requestsQuery = queryOptions({
  queryKey: ["requests"],
  queryFn: async () => {
    await expireStale();
    const { data, error } = await supabase
      .from("session_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    return data;
  },
});

export const pendingRequestsCountQuery = (userId: string) =>
  queryOptions({
    queryKey: ["pending-count"],
    queryFn: async () => {
      await expireStale();
      const { count } = await supabase
        .from("session_requests")
        .select("id", { count: "exact", head: true })
        .eq("owner_id", userId)
        .eq("status", "pending");
      return count ?? 0;
    },
  });
