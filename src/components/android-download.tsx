import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  Accessibility,
  AlertTriangle,
  CheckCircle2,
  Download,
  Fingerprint,
  KeyRound,
  Lock,
  MonitorSmartphone,
  ShieldCheck,
  Smartphone,
  Terminal,
} from "lucide-react";
import { apkInfo, isAbsoluteUrl, isApkPublished } from "@/lib/apk";
import { Button } from "@/components/ui/button";

const STEPS = [
  {
    n: "01",
    t: "Baixe e instale o APK",
    d: "O Android vai pedir para permitir a instalação de fontes desconhecidas. Isso é normal para apps fora da Play Store.",
  },
  {
    n: "02",
    t: "Entre com a conta do proprietário",
    d: "Use o mesmo e-mail e senha do painel. O agente só enxerga os dispositivos dessa conta.",
  },
  {
    n: "03",
    t: "Vincule pelo ID de 9 dígitos",
    d: "Digite o ID do dispositivo cadastrado no painel (ou deixe o app criar um novo).",
  },
  {
    n: "04",
    t: "Ative a Acessibilidade",
    d: "Configurações → Acessibilidade → RemoteControl Agente. Sem isso o app transmite, mas não injeta toques.",
  },
  {
    n: "05",
    t: "Inicie o agente",
    d: "O app fica em primeiro plano com uma notificação permanente. Ao aceitar um pedido no painel, ele pede a captura de tela e conecta sozinho.",
  },
  {
    n: "06",
    t: "Teste antes de confiar",
    d: "Abra uma sessão com outra conta, confirme que o vídeo aparece e que os toques chegam. Encerre pela notificação para ver o corte imediato.",
  },
];

const PERMISSIONS = [
  {
    icon: MonitorSmartphone,
    title: "Captura de tela (MediaProjection)",
    why: "Transmite a tela para o navegador.",
    how: "Diálogo do sistema sempre que a transmissão começa. Você pode parar pela notificação.",
  },
  {
    icon: Accessibility,
    title: "Serviço de Acessibilidade",
    why: "Injeta toques, gestos e texto enviados pelo painel.",
    how: "Precisa ser ativado manualmente em Configurações → Acessibilidade. O Android não permite conceder sozinho.",
  },
  {
    icon: Fingerprint,
    title: "Notificações",
    why: "Mostra que a tela está sendo compartilhada e oferece o botão Parar.",
    how: "Pedido na primeira execução.",
  },
  {
    icon: Lock,
    title: "Internet",
    why: "Conecta ao Supabase para sinalização e ao painel via WebRTC.",
    how: "Concedida na instalação.",
  },
];

export function AndroidDownload() {
  const info = apkInfo();
  const [published, setPublished] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    void isApkPublished(info.url).then((value) => {
      if (alive) setPublished(value);
    });
    return () => {
      alive = false;
    };
  }, [info.url]);

  const missing = published === false;

  return (
    <div className="space-y-10">
      <section className="fade-up rounded-2xl border bg-card/70 p-6 backdrop-blur md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
              <Smartphone className="size-3.5" /> Agente Android · v{info.version}
            </span>
            <h1 className="mt-4 text-2xl font-semibold tracking-tight md:text-3xl">
              Baixe o app que transmite e recebe o controle
            </h1>
            <p className="mt-3 text-sm text-muted-foreground">
              O agente mantém o aparelho disponível no painel: ele transmite a tela por WebRTC e
              aplica os toques, gestos e texto que você enviar. Tudo só acontece depois que o
              proprietário aceita a solicitação e autoriza a captura.
            </p>
          </div>

          <div className="w-full max-w-xs rounded-xl border bg-background/60 p-5">
            {missing ? (
              <Button variant="outline" className="w-full" disabled>
                <Download /> APK ainda não publicado
              </Button>
            ) : (
              <Button asChild variant="glow" className="w-full">
                <a href={info.url} download={!isAbsoluteUrl(info.url)}>
                  <Download /> Baixar APK
                </a>
              </Button>
            )}
            <dl className="mt-4 space-y-1.5 text-xs text-muted-foreground">
              <div className="flex justify-between gap-3">
                <dt>Versão</dt>
                <dd className="font-mono">{info.version}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>Android mínimo</dt>
                <dd className="font-mono">{info.minAndroid}</dd>
              </div>
              {info.size && (
                <div className="flex justify-between gap-3">
                  <dt>Tamanho</dt>
                  <dd className="font-mono">{info.size} MB</dd>
                </div>
              )}
            </dl>
            {info.sha256 && (
              <div className="mt-4 border-t pt-3">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  SHA-256
                </p>
                <p className="mt-1 break-all font-mono text-[11px] text-muted-foreground">
                  {info.sha256}
                </p>
              </div>
            )}
            {missing && (
              <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
                O arquivo ainda não foi colocado em{" "}
                <code className="font-mono">public/downloads/</code>. Gere o APK pelo workflow{" "}
                <code className="font-mono">Android APK</code> ou compile com{" "}
                <code className="font-mono">./gradlew assembleDebug</code>.
              </p>
            )}
          </div>
        </div>
      </section>

      <section>
        <h2 className="text-lg font-medium">Instalação em 6 passos</h2>
        <ol className="mt-4 grid gap-4 md:grid-cols-2">
          {STEPS.map((step) => (
            <li key={step.n} className="rounded-xl border bg-card/50 p-5">
              <span className="font-mono text-xs text-primary">{step.n}</span>
              <h3 className="mt-2 text-sm font-medium">{step.t}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{step.d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section>
        <h2 className="text-lg font-medium">Permissões que o app pede</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          O Android não permite que um APK baixado conceda permissões sozinho. O agente abre os
          atalhos e explica cada uma — a confirmação é sempre sua.
        </p>
        <div className="mt-4 overflow-hidden rounded-xl border">
          <ul className="divide-y">
            {PERMISSIONS.map((permission) => (
              <li
                key={permission.title}
                className="flex flex-col gap-2 bg-card/40 px-5 py-4 sm:flex-row sm:items-start sm:gap-4"
              >
                <permission.icon className="mt-0.5 size-5 shrink-0 text-primary" />
                <div className="flex-1">
                  <p className="text-sm font-medium">{permission.title}</p>
                  <p className="text-xs text-muted-foreground">{permission.why}</p>
                </div>
                <p className="max-w-xs text-xs text-muted-foreground sm:text-right">
                  {permission.how}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-success/30 bg-success/5 p-5">
          <div className="flex items-center gap-2 text-sm font-medium text-success">
            <ShieldCheck className="size-4" /> O que o agente nunca faz
          </div>
          <ul className="mt-3 space-y-1.5 text-sm text-muted-foreground">
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> Não conecta sem uma
              sessão autorizada no painel.
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> Não esconde a
              transmissão: a notificação fica visível o tempo todo.
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> Não guarda suas
              senhas: apenas o token de sessão do Supabase.
            </li>
          </ul>
        </div>
        <div className="rounded-xl border border-warning/30 bg-warning/5 p-5">
          <div className="flex items-center gap-2 text-sm font-medium text-warning">
            <AlertTriangle className="size-4" /> Limitações reais
          </div>
          <ul className="mt-3 space-y-1.5 text-sm text-muted-foreground">
            <li>Apps com proteção de tela (bancos, DRM) aparecem pretos.</li>
            <li>Alguns apps bloqueiam injeção de gestos por acessibilidade.</li>
            <li>O agente precisa estar rodando; sem FCM ele não acorda sozinho.</li>
            <li>Redes restritivas podem exigir um servidor TURN configurado.</li>
          </ul>
        </div>
      </section>

      <section className="rounded-xl border bg-card/50 p-5">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Terminal className="size-4 text-primary" /> Para quem vai compilar
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          O código do agente está em <code className="font-mono">android/</code>. O workflow{" "}
          <code className="font-mono">Android APK</code> gera o artefato com a URL e a chave
          publishable do Supabase injetadas em tempo de build. Depois é só copiar o{" "}
          <code className="font-mono">.apk</code> para{" "}
          <code className="font-mono">public/downloads/remotecontrol-agent.apk</code> (ou apontar{" "}
          <code className="font-mono">VITE_APK_URL</code> para outro endereço).
        </p>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <code className="rounded bg-muted px-2 py-1 font-mono">./gradlew assembleDebug</code>
          <code className="rounded bg-muted px-2 py-1 font-mono">
            -PsupabaseUrl=... -PsupabaseKey=...
          </code>
        </div>
      </section>

      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <KeyRound className="size-3.5" /> Só instale o APK que você mesmo compilou ou que veio do
        seu próprio workflow — o app tem acesso total à tela e à acessibilidade do aparelho.
      </p>

      <p className="text-xs text-muted-foreground">
        Ainda não tem conta?{" "}
        <Link to="/auth" className="text-primary underline-offset-4 hover:underline">
          Criar conta no painel
        </Link>
        .
      </p>
    </div>
  );
}
