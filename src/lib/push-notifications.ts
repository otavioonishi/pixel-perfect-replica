import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type PushNotificationInput = {
  kind: "request" | "session";
  deviceId: string;
  requestId?: string | null;
  sessionId?: string | null;
};

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Wakes the owner's Android agent through FCM. The browser sends only ids:
 * every display string is read from the database on the server, so a caller
 * cannot inject arbitrary text into the owner's notification. The server also
 * verifies the caller and reads the token from the owner's Auth metadata.
 * Missing credentials, tokens or network are intentionally non-fatal.
 */
export const sendSessionPush = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: PushNotificationInput) => input)
  .handler(async ({ data, context }) => {
    try {
      if (!UUID.test(data.deviceId)) return { sent: 0 };

      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: device } = await supabaseAdmin
        .from("devices")
        .select("owner_id, name")
        .eq("id", data.deviceId)
        .maybeSingle();
      if (!device) return { sent: 0 };

      let deviceLabel = device.name?.trim() || "seu aparelho";
      let requester = "Alguém";
      let sessionId = "";

      if (data.kind === "request") {
        if (!data.requestId || !UUID.test(data.requestId)) return { sent: 0 };
        const { data: request } = await supabaseAdmin
          .from("session_requests")
          .select("id, device_name, requester_email")
          .eq("id", data.requestId)
          .eq("device_id", data.deviceId)
          .eq("requester_id", context.userId)
          .maybeSingle();
        if (!request) return { sent: 0 };
        deviceLabel = request.device_name?.trim() || deviceLabel;
        requester = request.requester_email?.trim() || requester;
      } else {
        // Only the owner can announce a real, active session on their device.
        if (device.owner_id !== context.userId) return { sent: 0 };
        if (!data.sessionId || !UUID.test(data.sessionId)) return { sent: 0 };
        const { data: session } = await supabaseAdmin
          .from("sessions")
          .select("id, device_name, requester_email")
          .eq("id", data.sessionId)
          .eq("device_id", data.deviceId)
          .eq("owner_id", context.userId)
          .eq("status", "active")
          .maybeSingle();
        if (!session) return { sent: 0 };
        sessionId = session.id;
        deviceLabel = session.device_name?.trim() || deviceLabel;
        requester = session.requester_email?.trim() || requester;
      }

      const { data: owner, error } = await supabaseAdmin.auth.admin.getUserById(device.owner_id);
      if (error || !owner?.user) return { sent: 0 };
      const tokens = owner.user.user_metadata?.["fcm_tokens"] as
        Record<string, unknown> | undefined;
      const token = tokens?.[data.deviceId];
      if (typeof token !== "string" || !token) return { sent: 0 };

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
          sessionId,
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
