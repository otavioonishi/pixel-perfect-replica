import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ScrollText } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { ACTION_LABEL, fmtDate, useRealtimeInvalidate } from "@/lib/remote";
import { PageHeader, Panel } from "@/components/page";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/_app/activity")({
  head: () => ({
    meta: [
      { title: "Atividades — RemoteControl" },
      { name: "description", content: "Registro de atividades da sua conta." },
      { property: "og:title", content: "Atividades — RemoteControl" },
      { property: "og:description", content: "Registro de atividades da sua conta." },
    ],
  }),
  component: Activity,
});

function Activity() {
  const {
    data = [],
    isPending,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["activity"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("activity_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data;
    },
  });
  useRealtimeInvalidate(["activity_logs"], [["activity"]]);

  return (
    <>
      <PageHeader
        title="Registro de atividades"
        sub="Últimas 200 ações registradas na sua conta."
      />
      <Panel>
        {isPending ? (
          <div className="space-y-2 p-5">
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} className="h-8 w-full" />
            ))}
          </div>
        ) : isError ? (
          <div className="p-6 text-sm text-muted-foreground">
            Não foi possível carregar o histórico.{" "}
            <button className="text-primary underline" onClick={() => void refetch()}>
              Tentar novamente
            </button>
          </div>
        ) : data.length === 0 ? (
          <div className="grid place-items-center p-12 text-center text-muted-foreground">
            <ScrollText className="size-8 text-primary/60" />
            <p className="mt-3 text-sm">Nenhuma atividade registrada ainda.</p>
          </div>
        ) : (
          <ul className="divide-y">
            {data.map((log) => (
              <li key={log.id} className="flex justify-between gap-4 px-5 py-3 text-sm">
                <span>
                  {ACTION_LABEL[log.action] ?? log.action}{" "}
                  <span className="text-muted-foreground">
                    {(log.details as Record<string, string>)?.["device"] ?? ""}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {fmtDate(log.created_at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
