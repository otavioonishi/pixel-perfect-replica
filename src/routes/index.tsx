import { createFileRoute, Link } from "@tanstack/react-router";
import { ShieldCheck, KeyRound, Activity } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/logo";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "RemoteControl — Acesso remoto com consentimento" },
      {
        name: "description",
        content:
          "Conecte Android, Windows e web com autorização explícita do proprietário, sessões temporárias e registro de atividades.",
      },
      { property: "og:title", content: "RemoteControl — Acesso remoto com consentimento" },
      {
        property: "og:description",
        content: "Sessões temporárias, autorização explícita e auditoria completa.",
      },
    ],
  }),
  component: Landing,
});

function Landing() {
  const items = [
    {
      icon: ShieldCheck,
      t: "Consentimento explícito",
      d: "Nenhuma sessão começa sem o proprietário aceitar.",
    },
    {
      icon: KeyRound,
      t: "Tokens temporários",
      d: "Cada sessão tem identificador único e expira sozinha.",
    },
    {
      icon: Activity,
      t: "Auditoria completa",
      d: "Toda solicitação, aceite e encerramento fica registrado.",
    },
  ];
  return (
    <div className="grid-bg min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Logo />
        <Button asChild variant="outline">
          <Link to="/auth">Entrar</Link>
        </Button>
      </header>
      <main className="mx-auto max-w-6xl px-6 pb-24 pt-16">
        <p className="fade-up font-mono text-xs uppercase tracking-[0.3em] text-primary">
          Android · Windows · Web
        </p>
        <h1 className="fade-up mt-4 max-w-3xl text-5xl font-semibold leading-tight tracking-tight md:text-6xl">
          Acesso remoto que <span className="text-primary">pede permissão</span> antes de tudo.
        </h1>
        <p className="fade-up mt-6 max-w-xl text-lg text-muted-foreground">
          Gerencie dispositivos, solicite conexões e autorize sessões com segurança e transparência.
        </p>
        <div className="mt-10 flex flex-wrap gap-3">
          <Button asChild variant="glow" size="lg">
            <Link to="/auth">Começar agora</Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link to="/get-app">Baixar app Android</Link>
          </Button>
        </div>

        <ol className="mt-16 grid gap-4 md:grid-cols-3">
          {[
            {
              n: "01",
              t: "Cadastre o dispositivo",
              d: "Cada dispositivo recebe um ID exclusivo de 9 dígitos.",
            },
            {
              n: "02",
              t: "Peça acesso",
              d: "Outra conta solicita a conexão usando esse ID.",
            },
            {
              n: "03",
              t: "Autorize e compartilhe",
              d: "Você aprova e transmite a tela pela sessão WebRTC.",
            },
          ].map((step) => (
            <li key={step.n} className="rounded-xl border border-dashed bg-card/40 p-5">
              <span className="font-mono text-xs text-primary">{step.n}</span>
              <h3 className="mt-2 text-sm font-medium">{step.t}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{step.d}</p>
            </li>
          ))}
        </ol>

        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {items.map((i) => (
            <div key={i.t} className="rounded-xl border bg-card/60 p-6 backdrop-blur">
              <i.icon className="size-5 text-primary" />
              <h3 className="mt-4 font-medium">{i.t}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{i.d}</p>
            </div>
          ))}
        </div>
        <p className="mt-10 max-w-2xl text-xs text-muted-foreground">
          O agente Android transmite a tela e aplica toques, gestos e texto enviados pelo painel —
          sempre com o consentimento de captura e a notificação de transmissão visível. Sem o agente
          instalado, o painel continua funcionando no modo navegador→navegador, somente
          visualização.
        </p>
      </main>
    </div>
  );
}
