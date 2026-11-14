import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { AndroidDownload } from "@/components/android-download";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/logo";

export const Route = createFileRoute("/get-app")({
  head: () => ({
    meta: [
      { title: "Baixar o agente Android — RemoteControl" },
      {
        name: "description",
        content:
          "Baixe o APK do agente Android: transmita a tela e permita o controle remoto com consentimento.",
      },
      { property: "og:title", content: "Baixar o agente Android — RemoteControl" },
      {
        property: "og:description",
        content: "APK do agente Android para transmissão de tela e controle remoto autorizado.",
      },
    ],
  }),
  component: GetAppPage,
});

function GetAppPage() {
  return (
    <div className="grid-bg min-h-screen">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6">
        <Logo />
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link to="/">
              <ArrowLeft /> Início
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to="/auth">Entrar</Link>
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-6 pb-24">
        <AndroidDownload />
      </main>
    </div>
  );
}
