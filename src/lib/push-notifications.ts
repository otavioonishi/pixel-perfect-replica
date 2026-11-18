import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type PushNotificationInput = {
  kind: "request" | "session";
  deviceId: string;
  deviceName?: string | null;
  requesterEmail?: string | null;
  sessionId?: string | null;
};

/**
 * Wakes the owner's Android agent through FCM. The browser only sends ids;
 * the server verifies the caller, reads the token from the owner's Auth
 * metadata and talks to Google with secrets that never reach the client.
 * Missing credentials, tokens or network are intentionally non-fatal.
 */
export const sendSessionPush = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: PushNotificationInput) => input)
  .handler(async ({ data, context }) => {
    try {
      if (!data.deviceId || !/^[0-9a-f-]{36}$/i.test(data.deviceId)) return { sent: 0 };

      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: device } = await supabaseAdmin
        .from("devices")
        .select("owner_id")
        .eq("id", data.deviceId)
        .maybeSingle();
      if (!device) return { sent: 0 };

      if (data.kind === "session") {
        // Only the owner can announce a session on their own device.
        if (device.owner_id !== context.userId) return { sent: 0 };
      } else {
        // Only a requester with a real request for this device can notify.
        const { data: request } = await supabaseAdmin
          .from("session_requests")
          .select("id")
          .eq("device_id", data.deviceId)
          .eq("requester_id", context.userId)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (!request) return { sent: 0 };
      }

      const { data: owner, error } = await supabaseAdmin.auth.admin.getUserById(device.owner_id);
      if (error || !owner?.user) return { sent: 0 };
      const tokens = owner.user.user_metadata?.["fcm_tokens"] as
        Record<string, unknown> | undefined;
      const token = tokens?.[data.deviceId];
      if (typeof token !== "string" || !token) return { sent: 0 };

      const deviceLabel = data.deviceName?.trim() || "seu aparelho";
      const requester = data.requesterEmail?.trim() || "Alguém";
      const title = data.kind === "request" ? "Novo pedido de acesso" : "Sessão autorizada";
      const body =
        data.kind === "request"
          ? `${requester} quer acessar ${deviceLabel}. Abra o painel para decidir.`
          : `${requester} está conectado a ${deviceLabel}. Toque para autorizar a captura.`;

      const { sendFcmPush } = await import("./fcm");
      const sent = await sendFcmPush({
        token,
        data: {
          type: data.kind,
          deviceId: data.deviceId,
          sessionId: data.sessionId ?? "",
          title,
          body,
        },
      });
      return { sent: sent ? 1 : 0 };
    } catch (error) {
      // Push is best-effort: never break the request/accept flow.
      console.error("[push] notification skipped", error);
      return { sent: 0 };
    }
  });
