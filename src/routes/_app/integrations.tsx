import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Panel } from "@/components/page";

export const Route = createFileRoute("/_app/integrations")({
  head: () => ({
    meta: [
      { title: "Integrações — RemoteControl" },
      { name: "description", content: "Estado das integrações com clientes nativos." },
      { property: "og:title", content: "Integrações — RemoteControl" },
      { property: "og:description", content: "Estado das integrações com clientes nativos." },
    ],
  }),
  component: Integrations,
});

type Status = "Pronto" | "Requer app nativo" | "Parcial";

const ITEMS: Array<{ title: string; detail: string; status: Status }> = [
  {
    title: "Painel web, autenticação e dispositivos",
    detail: "Cadastro, edição, revogação e IDs exclusivos de 9 dígitos.",
    status: "Pronto",
  },
  {
    title: "Solicitações e autorização de sessões",
    detail: "Pedido por ID, aceite/rejeição em tempo real e expiração automática.",
    status: "Pronto",
  },
  {
    title: "Compartilhamento de tela pelo navegador (WebRTC)",
    detail:
      "Fallback navegador→navegador quando o aparelho não tem o agente instalado, com sinalização cifrada.",
    status: "Pronto",
  },
  {
    title: "Agente Android (APK)",
    detail:
      "Login, vínculo por ID, serviço em primeiro plano, MediaProjection e WebRTC com data channel.",
    status: "Parcial",
  },
  {
    title: "Controle remoto de toque, gestos, botões e texto",
    detail: "Enviado pelo painel por data channel e injetado no Android via AccessibilityService.",
    status: "Parcial",
  },
  {
    title: "Acordar o agente com o app fechado (FCM)",
    detail:
      "Push FCM implementado; é preciso configurar o Firebase e recompilar o agente para ativá-lo.",
    status: "Parcial",
  },
  {
    title: "Cliente Windows",
    detail: "Captura de tela, áudio e controle de entrada no desktop.",
    status: "Requer app nativo",
  },
  {
    title: "iOS",
    detail: "O iOS não permite captura de tela nem injeção de toque por apps de terceiros.",
    status: "Requer app nativo",
  },
];

function tone(status: Status) {
  if (status === "Pronto") return "text-success";
  if (status === "Parcial") return "text-warning";
  return "text-muted-foreground";
}

function Integrations() {
  return (
    <>
      <PageHeader
        title="Integrações"
        sub="O que já funciona no navegador e o que depende de clientes nativos."
      />
      <Panel>
        <ul className="divide-y">
          {ITEMS.map((item) => (
            <li
              key={item.title}
              className="flex flex-col gap-1 px-5 py-4 text-sm sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="font-medium">{item.title}</p>
                <p className="text-xs text-muted-foreground">{item.detail}</p>
              </div>
              <span className={`shrink-0 text-xs font-medium ${tone(item.status)}`}>
                {item.status}
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}
