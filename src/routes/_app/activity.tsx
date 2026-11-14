import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ACTION_LABEL, fmtDate } from "@/lib/remote";
import { PageHeader, Panel } from "@/components/page";

export const Route = createFileRoute("/_app/activity")({
  head: () => ({ meta: [{ title: "Atividades — RemoteControl" }, { name: "description", content: "Registro de atividades da sua conta." }, { property: "og:title", content: "Atividades — RemoteControl" }, { property: "og:description", content: "Registro de atividades da sua conta." }] }),
  component: Activity,
});

function Activity() {
  const { data = [] } = useQuery({ queryKey: ["activity"], queryFn: async () => {
    const { data } = await supabase.from("activity_logs").select("*").order("created_at", { ascending: false }).limit(200);
    return data ?? [];
  } });
  return (
    <>
      <PageHeader title="Registro de atividades" />
      <Panel><ul className="divide-y">{data.map((l) => (
        <li key={l.id} className="flex justify-between gap-4 px-5 py-3 text-sm">
          <span>{ACTION_LABEL[l.action] ?? l.action} <span className="text-muted-foreground">{(l.details as Record<string, string>)?.device ?? ""}</span></span>
          <span className="text-xs text-muted-foreground">{fmtDate(l.created_at)}</span>
        </li>))}</ul></Panel>
    </>
  );
}
