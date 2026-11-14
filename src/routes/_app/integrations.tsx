import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Panel } from "@/components/page";

export const Route = createFileRoute("/_app/integrations")({
  head: () => ({ meta: [{ title: "Integrações — RemoteControl" }, { name: "description", content: "Estado das integrações com clientes nativos." }, { property: "og:title", content: "Integrações — RemoteControl" }, { property: "og:description", content: "Estado das integrações com clientes nativos." }] }),
  component: Integrations,
});

const ITEMS = [
  ["Painel web, autenticação, dispositivos", "Pronto"],
  ["Solicitações e autorização de sessões (tempo real)", "Pronto"],
  ["Heartbeat de presença (device_heartbeat)", "Pronto — aguardando apps nativos"],
  ["Transmissão de tela WebRTC", "Não implementado"],
  ["App Android (Kotlin, MediaProjection)", "Não implementado"],
  ["Cliente Windows", "Não implementado"],
  ["Controle remoto de entrada", "Não implementado"],
];

function Integrations() {
  return (
    <>
      <PageHeader title="Integrações" sub="O que está pronto e o que depende de clientes nativos." />
      <Panel><ul className="divide-y">{ITEMS.map(([t, s]) => (
        <li key={t} className="flex justify-between px-5 py-3 text-sm"><span>{t}</span>
          <span className={s.startsWith("Pronto") ? "text-success" : "text-muted-foreground"}>{s}</span></li>))}</ul></Panel>
    </>
  );
}
