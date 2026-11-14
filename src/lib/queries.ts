import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const devicesQuery = queryOptions({
  queryKey: ["devices"],
  queryFn: async () => {
    const { data, error } = await supabase.from("devices").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    return data;
  },
});

export const sessionsQuery = queryOptions({
  queryKey: ["sessions"],
  queryFn: async () => {
    await supabase.rpc("expire_stale");
    const { data, error } = await supabase.from("sessions").select("*").order("started_at", { ascending: false }).limit(100);
    if (error) throw error;
    return data;
  },
});

export const requestsQuery = queryOptions({
  queryKey: ["requests"],
  queryFn: async () => {
    await supabase.rpc("expire_stale");
    const { data, error } = await supabase.from("session_requests").select("*").order("created_at", { ascending: false }).limit(100);
    if (error) throw error;
    return data;
  },
});
