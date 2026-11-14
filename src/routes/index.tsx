import { createFileRoute, Link } from "@tanstack/react-router";
import { ShieldCheck, KeyRound, Activity } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/logo";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "RemoteControl — Acesso remoto com consentimento" },
      { name: "description", content: "Conecte Android, Windows e web com autorização explícita do proprietário, sessões temporárias e registro de atividades." },
      { property: "og:title", content: "RemoteControl — Acesso remoto com consentimento" },
      { property: "og:description", content: "Sessões temporárias, autorização explícita e auditoria completa." },
    ],
  }),
  component: Landing,
});

function Landing() {
  const items = [
    { icon: ShieldCheck, t: "Consentimento explícito", d: "Nenhuma sessão começa sem o proprietário aceitar." },
    { icon: KeyRound, t: "Tokens temporários", d: "Cada sessão tem identificador único e expira sozinha." },
    { icon: Activity, t: "Auditoria completa", d: "Toda solicitação, aceite e encerramento fica registrado." },
  ];
  return (
    <div className="grid-bg min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Logo />
        <Button asChild variant="outline"><Link to="/auth">Entrar</Link></Button>
      </header>
      <main className="mx-auto max-w-6xl px-6 pb-24 pt-16">
        <p className="fade-up font-mono text-xs uppercase tracking-[0.3em] text-primary">Android · Windows · Web</p>
        <h1 className="fade-up mt-4 max-w-3xl text-5xl font-semibold leading-tight tracking-tight md:text-6xl">
          Acesso remoto que <span className="text-primary">pede permissão</span> antes de tudo.
        </h1>
        <p className="fade-up mt-6 max-w-xl text-lg text-muted-foreground">
          Gerencie dispositivos, solicite conexões e autorize sessões com segurança e transparência.
        </p>
        <div className="mt-10 flex gap-3">
          <Button asChild variant="glow" size="lg"><Link to="/auth">Começar agora</Link></Button>
        </div>
        <div className="mt-20 grid gap-4 md:grid-cols-3">
          {items.map((i) => (
            <div key={i.t} className="rounded-xl border bg-card/60 p-6 backdrop-blur">
              <i.icon className="size-5 text-primary" />
              <h3 className="mt-4 font-medium">{i.t}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{i.d}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
