import { createFileRoute } from "@tanstack/react-router";
import { AndroidDownload } from "@/components/android-download";
import { PageHeader } from "@/components/page";

export const Route = createFileRoute("/_app/download")({
  head: () => ({
    meta: [
      { title: "Baixar o agente Android — RemoteControl" },
      {
        name: "description",
        content: "APK do agente Android para transmissão de tela e controle remoto autorizado.",
      },
      { property: "og:title", content: "Baixar o agente Android — RemoteControl" },
      {
        property: "og:description",
        content: "APK do agente Android para transmissão de tela e controle remoto autorizado.",
      },
    ],
  }),
  component: DownloadPage,
});

function DownloadPage() {
  return (
    <>
      <PageHeader
        title="Baixar app Android"
        sub="O agente que transmite a tela e aplica os comandos enviados pelo painel."
      />
      <AndroidDownload />
    </>
  );
}
