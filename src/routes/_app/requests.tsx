import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { BellRing } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { requestsQuery } from "@/lib/queries";
import { sendSessionPush } from "@/lib/push-notifications";
import { fmtDate, useRealtimeInvalidate } from "@/lib/remote";
import { PageHeader, Panel } from "@/components/page";
import { StatusPill } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/_app/requests")({
  head: () => ({
    meta: [
      { title: "Solicitações — RemoteControl" },
      {
        name: "description",
        content: "Aprove ou rejeite pedidos de acesso aos seus dispositivos.",
      },
      { property: "og:title", content: "Solicitações — RemoteControl" },
      {
        property: "og:description",
        content: "Aprove ou rejeite pedidos de acesso aos seus dispositivos.",
      },
    ],
  }),
  component: Requests,
});

function Requests() {
  const { user } = useAuth();
  const notifyPush = useServerFn(sendSessionPush);
  const { data = [], isPending } = useQuery(requestsQuery);
  useRealtimeInvalidate(["session_requests"], [["requests"], ["pending-count"]]);
  const incoming = data.filter((request) => request.owner_id === user?.id);
  const pending = incoming.filter((request) => request.status === "pending");

  async function respond(requestId: string, accept: boolean) {
    const { data, error } = await supabase.rpc("respond_request", {
      p_request_id: requestId,
      p_accept: accept,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(accept ? "Sessão autorizada" : "Solicitação rejeitada");
    if (accept && data?.device_id) {
      void notifyPush({
        data: {
          kind: "session",
          deviceId: data.device_id,
          deviceName: data.device_name,
          requesterEmail: data.requester_email,
          sessionId: data.session_id,
        },
      }).catch(() => {
        // The agent also discovers the session via Realtime/REST polling.
      });
    }
  }

  return (
    <>
      <PageHeader
        title="Solicitações recebidas"
        sub="Verifique quem está pedindo acesso antes de aceitar."
      />
      <Panel>
        {isPending ? (
          <div className="space-y-2 p-5">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-12 w-full" />
            ))}
          </div>
        ) : incoming.length === 0 ? (
          <div className="grid place-items-center p-12 text-center text-muted-foreground">
            <BellRing className="size-8 text-primary/60" />
            <p className="mt-3 text-sm">Nenhuma solicitação recebida.</p>
            <p className="mt-1 text-xs">
              Quando alguém usar o ID de um dos seus dispositivos, o pedido aparece aqui.
            </p>
          </div>
        ) : (
          <ul className="divide-y">
            {incoming.map((request) => (
              <li key={request.id} className="flex flex-wrap items-center gap-3 px-5 py-4 text-sm">
                <div className="min-w-0 flex-1">
                  <p>
                    <b>{request.requester_email}</b> quer acessar <b>{request.device_name}</b>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Código <span className="font-mono text-primary">{request.connection_code}</span>{" "}
                    · {fmtDate(request.created_at)}
                  </p>
                </div>
                <StatusPill status={request.status} />
                {request.status === "pending" && (
                  <>
                    <Button size="sm" variant="glow" onClick={() => void respond(request.id, true)}>
                      Aceitar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void respond(request.id, false)}
                    >
                      Rejeitar
                    </Button>
                  </>
                )}
                {request.status === "accepted" && request.session_id && (
                  <Button size="sm" asChild>
                    <Link to="/session/$id" params={{ id: request.session_id }}>
                      Abrir sessão
                    </Link>
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {pending.length > 0 && (
        <p className="mt-3 text-xs text-muted-foreground">
          {pending.length} solicitação(ões) aguardando resposta. Elas expiram automaticamente em 2
          minutos.
        </p>
      )}
    </>
  );
}
