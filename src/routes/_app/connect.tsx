import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { PlugZap } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { requestsQuery } from "@/lib/queries";
import { sendSessionPush } from "@/lib/push-notifications";
import { fmtDate, useRealtimeInvalidate } from "@/lib/remote";
import { PageHeader, Panel } from "@/components/page";
import { StatusPill } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/_app/connect")({
  head: () => ({
    meta: [
      { title: "Conexão Remota — RemoteControl" },
      { name: "description", content: "Solicite acesso a um dispositivo pelo ID." },
      { property: "og:title", content: "Conexão Remota — RemoteControl" },
      { property: "og:description", content: "Solicite acesso a um dispositivo pelo ID." },
    ],
  }),
  component: Connect,
});

function Connect() {
  const { user } = useAuth();
  const notifyPush = useServerFn(sendSessionPush);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const { data = [], isPending } = useQuery(requestsQuery);
  useRealtimeInvalidate(["session_requests"], [["requests"]]);
  const mine = data.filter((request) => request.requester_id === user?.id);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    const digits = code.replace(/\D/g, "");
    if (digits.length !== 9) {
      toast.error("Digite o ID de 9 dígitos do dispositivo.");
      return;
    }
    setBusy(true);
    const { data, error } = await supabase.rpc("request_connection", { p_device_code: digits });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Solicitação enviada. Aguardando o proprietário.");
    setCode("");
    if (data?.device_id) {
      void notifyPush({
        data: {
          kind: "request",
          deviceId: data.device_id,
          deviceName: data.device_name,
          requesterEmail: data.requester_email,
        },
      }).catch(() => {
        // Push is optional; the owner still sees the request in the panel.
      });
    }
  }

  async function cancel(requestId: string) {
    const { error } = await supabase.rpc("cancel_request", { p_request_id: requestId });
    if (error) toast.error(error.message);
    else toast.success("Solicitação cancelada");
  }

  return (
    <>
      <PageHeader
        title="Conexão Remota"
        sub="Nenhuma conexão acontece sem autorização do proprietário."
      />
      <Panel className="p-6">
        <form onSubmit={send} className="flex flex-col gap-3 sm:flex-row">
          <Input
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder="ID do dispositivo (9 dígitos)"
            inputMode="numeric"
            maxLength={11}
            className="font-mono text-lg"
            required
          />
          <Button variant="glow" disabled={busy}>
            <PlugZap /> Solicitar acesso
          </Button>
        </form>
        <p className="mt-3 text-xs text-muted-foreground">
          O proprietário recebe o pedido em tempo real e tem 2 minutos para aceitar. Você pode
          cancelar enquanto ele não responder.
        </p>
      </Panel>

      <Panel className="mt-6">
        <h2 className="border-b px-5 py-4 font-medium">Minhas solicitações</h2>
        {isPending ? (
          <div className="space-y-2 p-5">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-10 w-full" />
            ))}
          </div>
        ) : mine.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">
            Nenhuma solicitação enviada ainda. Use o ID de um dispositivo para começar.
          </p>
        ) : (
          <ul className="divide-y">
            {mine.map((request) => (
              <li key={request.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate">{request.device_name}</p>
                  <p className="text-xs text-muted-foreground">
                    Código <span className="font-mono text-primary">{request.connection_code}</span>{" "}
                    · {fmtDate(request.created_at)}
                  </p>
                </div>
                <StatusPill status={request.status} />
                {request.status === "pending" && (
                  <Button size="sm" variant="outline" onClick={() => void cancel(request.id)}>
                    Cancelar
                  </Button>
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
    </>
  );
}
