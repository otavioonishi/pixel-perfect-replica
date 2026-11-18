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
    t: "Instale o APK (sideload, sem Google Play)",
    d: "Use um APK release assinado do seu próprio build. Baixe/abra o .apk (ou instale via ADB), permita “Instalar apps desconhecidos” para a fonte se o Android pedir e, se o Play Protect mostrar “Mais detalhes → Instalar assim mesmo”, prossiga apenas se origem e SHA-256 conferirem. Se aparecer só “Entendi” e não instalar, veja o checklist abaixo.",
  },
  {
    n: "02",
    t: "Abra o app e entre na conta",
    d: "Abra o RemoteControl Agente e entre com o mesmo e-mail e senha do painel. Quando o sistema pedir permissão de Notificações, toque em Permitir (a notificação mostra o estado da sessão e permite parar).",
  },
  {
    n: "03",
    t: "Vincule pelo ID de 9 dígitos",
    d: "Digite o ID do dispositivo cadastrado no painel (ou deixe o app criar um novo) para vincular este aparelho à sua conta.",
  },
  {
    n: "04",
    t: "Ative a Acessibilidade",
    d: "No Android 13+ (app sideload), talvez seja preciso ir em Configurações → Apps → RemoteControl Agente → menu (⋮) → “Permitir configurações restritas” antes. Depois ative em Configurações → Acessibilidade → RemoteControl Agente. Sem isso o app transmite, mas não injeta toques.",
  },
  {
    n: "05",
    t: "Inicie o agente e autorize a captura",
    d: 'Toque em "Iniciar agente" (o app fica em primeiro plano com notificação). Ao aceitar um pedido no painel, toque na notificação do aparelho e autorize a captura de tela no diálogo do sistema quando solicitado — nada é transmitido sem sua confirmação.',
  },
  {
    n: "06",
    t: "Teste antes de confiar",
    d: "Abra uma sessão com outra conta, confirme que o vídeo aparece e que os toques chegam. Encerre pela notificação ou pelo app para verificar o corte imediato.",
  },
];

const PERMISSIONS = [
  {
    icon: MonitorSmartphone,
    title: "Captura de tela (MediaProjection)",
    why: "Transmite a tela para o navegador durante uma sessão autorizada.",
    how: "O sistema mostra um diálogo sempre que a transmissão vai começar — toque em Permitir/Autorizar para iniciar ou em Cancelar para recusar. Você pode parar pela notificação.",
  },
  {
    icon: Accessibility,
    title: "Serviço de Acessibilidade",
    why: "Injeta toques, gestos e texto enviados pelo painel em sessões autorizadas.",
    how: "Precisa ser ativado manualmente em Configurações → Acessibilidade. O Android não permite conceder sozinho; ative apenas se confiar nesta conta.",
  },
  {
    icon: Fingerprint,
    title: "Notificações",
    why: "Mostra o estado do agente/sessão e oferece o botão Parar.",
    how: "Solicitada pelo sistema na primeira execução — toque em Permitir quando aparecer.",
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
              Instale o app que transmite e recebe o controle
            </h1>
            <p className="mt-3 text-sm text-muted-foreground">
              O agente mantém o aparelho disponível no painel: ele transmite a tela por WebRTC e
              aplica os toques, gestos e texto que você enviar. Tudo só acontece depois que o
              proprietário aceita a solicitação e autoriza a captura.
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              Você pode usar o app <strong>como APK (sideload), sem Google Play</strong>. Para
              reduzir bloqueios, publique e instale um <strong>release assinado</strong> do seu
              próprio build e confira o SHA-256. Em Androids modernos o Play Protect ainda pode
              bloquear apps com Acessibilidade + captura de tela instalados fora da Play; siga o
              checklist abaixo.
            </p>
          </div>

          <div className="w-full max-w-xs rounded-xl border bg-background/60 p-5">
            <p className="text-xs font-medium text-foreground">Download direto (sideload APK)</p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              Alternativa para testes quando o aparelho permitir. Use um build{" "}
              <strong>release assinado</strong> do seu próprio projeto.
            </p>
            {missing ? (
              <Button variant="outline" className="mt-3 w-full" disabled>
                <Download /> APK ainda não publicado
              </Button>
            ) : (
              <Button asChild variant="glow" className="mt-3 w-full">
                <a
                  href={info.url}
                  download={!isAbsoluteUrl(info.url) ? "remotecontrol-agent.apk" : undefined}
                >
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
              {info.build && (
                <div className="flex justify-between gap-3">
                  <dt>Build</dt>
                  <dd className="font-mono">{info.build}</dd>
                </div>
              )}
            </dl>
            {info.build && /debug/i.test(info.build) ? (
              <div className="mt-3 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-[11px] leading-relaxed text-destructive">
                Este APK está marcado como <strong>debug</strong>. Em muitos aparelhos o Play
                Protect bloqueia a instalação (às vezes só com “Entendi”). Gere e publique um{" "}
                <strong>release assinado</strong> e atualize o arquivo/SHA-256.
              </div>
            ) : !info.build ? (
              <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
                <strong>Importante:</strong> confirme que o arquivo publicado é um{" "}
                <strong>release assinado</strong> do seu próprio build (não debug). APK
                debug/sideload costuma ser bloqueado pelo Play Protect. Verifique o SHA-256 antes de
                instalar.
              </p>
            ) : null}
            {info.sha256 && (
              <div className="mt-4 border-t pt-3">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  SHA-256
                </p>
                <p className="mt-1 break-all font-mono text-[11px] text-muted-foreground">
                  {info.sha256}
                </p>
                <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                  Compare com o hash do arquivo baixado (ou do artefato{" "}
                  <code className="font-mono">.sha256</code> do seu build).
                </p>
              </div>
            )}
            {missing && (
              <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
                O arquivo ainda não foi colocado em{" "}
                <code className="font-mono">public/downloads/</code>. Gere um APK de release
                assinado pelo workflow <code className="font-mono">Android APK</code> (com segredos
                de assinatura) ou compile localmente e copie para{" "}
                <code className="font-mono">public/downloads/remotecontrol-agent.apk</code>.
              </p>
            )}
          </div>
        </div>

        <div className="mt-6 rounded-xl border border-primary/30 bg-primary/5 p-5">
          <div className="flex items-center gap-2 text-sm font-medium text-primary">
            <CheckCircle2 className="size-4" /> Checklist: instalar como APK (sem Google Play)
          </div>
          <div className="mt-3 space-y-3 text-sm text-muted-foreground">
            <ol className="list-decimal space-y-2 pl-5">
              <li>
                <strong>Publique um APK de release assinado</strong> do seu próprio build (não
                debug). Gere o keystore, compile{" "}
                <code className="font-mono">./gradlew :app:assembleRelease</code>, substitua{" "}
                <code className="font-mono">public/downloads/remotecontrol-agent.apk</code> e
                atualize <code className="font-mono">.sha256</code> /{" "}
                <code className="font-mono">VITE_APK_*</code>. Se o arquivo for antigo ou debug, o
                bloqueio tende a continuar.
              </li>
              <li>
                <strong>Desinstale versões anteriores</strong> do app no aparelho antes de testar.
              </li>
              <li>
                <strong>Confira origem e SHA-256</strong> do arquivo baixado antes de instalar.
              </li>
              <li>
                <strong>Permita “Instalar apps desconhecidos”</strong> para a fonte usada (Chrome,
                Arquivos, etc.) quando o Android pedir (Configurações → Apps → Acesso especial →
                Instalar apps desconhecidos; o caminho pode variar).
              </li>
              <li>
                <strong>Instale o APK</strong>: baixe/abra o <code className="font-mono">.apk</code>{" "}
                pelo botão acima ou, para testar no seu próprio aparelho com PC, use ADB (depuração
                USB): <code className="font-mono">adb install -r remotecontrol-agent.apk</code>.
              </li>
              <li>
                <strong>Play Protect:</strong> se aparecer{" "}
                <strong>“Mais detalhes/Detalhes” → “Instalar assim mesmo”</strong>, prossiga apenas
                se origem e hash conferirem. Se o aparelho permitir, você pode desativar
                temporariamente a análise do Play Protect <em>apenas no seu dispositivo pessoal</em>{" "}
                para teste; em aparelhos gerenciados isso pode ser indisponível e pode não destravar
                o bloqueio.
              </li>
              <li>
                <strong>Android 13+ (após instalar):</strong> se a Acessibilidade ficar restrita, vá
                em Configurações → Apps → RemoteControl Agente → menu (⋮) →{" "}
                <strong>“Permitir configurações restritas”</strong> e depois ative o serviço em
                Configurações → Acessibilidade.
              </li>
            </ol>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-warning/30 bg-warning/5 p-5">
          <div className="flex items-center gap-2 text-sm font-medium text-warning">
            <AlertTriangle className="size-4" /> Se o Play Protect bloquear (só “Entendi”)
          </div>
          <div className="mt-3 space-y-3 text-sm text-muted-foreground">
            <p>
              Este app usa <strong>Acessibilidade</strong> e <strong>captura de tela</strong>{" "}
              (controle remoto em sessão autorizada). Ao instalar fora da Google Play, o Play
              Protect pode mostrar{" "}
              <strong>
                “app bloqueado para proteger o dispositivo / pode pedir acesso a dados sensíveis”
              </strong>
              . Em muitos aparelhos não há opção “Instalar assim mesmo”: ao tocar em{" "}
              <strong>“Entendi”</strong> o app não é instalado.
            </p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              <li>
                Não dá para contornar esse bloqueio por código; ele depende do aparelho/política.
              </li>
              <li>
                Confirme que está usando <strong>release assinado atualizado</strong> (não debug)
                com SHA-256 conferido.
              </li>
              <li>
                <strong>Fontes desconhecidas</strong> e <strong>Play Protect</strong> são controles
                diferentes (um ou ambos podem aparecer).
              </li>
              <li>
                Se o bloqueio for definitivo, teste em outro aparelho pessoal não gerenciado ou use
                distribuição gerenciada/MDM, se disponível. (Sem Google Play, a instalação pode não
                ser possível em todos os dispositivos.)
              </li>
            </ul>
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
          O Android não concede permissões sensíveis automaticamente. Sempre que o sistema
          perguntar, leia e toque em <strong>Permitir/Autorizar</strong> apenas se quiser continuar;
          você pode recusar ou revogar depois nas configurações.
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
            <li>
              Por ser instalado fora da Play Store e usar Acessibilidade e captura de tela, o Play
              Protect pode alertar ou bloquear a instalação (às vezes sem opção "Instalar assim
              mesmo"). Use um build de release assinado; em alguns aparelhos/políticas o sideload
              pode não ser possível sem um canal gerenciado.
            </li>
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
          publishable do Supabase injetadas em tempo de build. Para distribuir e reduzir bloqueios
          do Play Protect, gere um <strong>APK de release assinado</strong> (não debug) e copie o{" "}
          <code className="font-mono">.apk</code> para{" "}
          <code className="font-mono">public/downloads/remotecontrol-agent.apk</code> (ou aponte{" "}
          <code className="font-mono">VITE_APK_URL</code> para outro endereço).
        </p>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <code className="rounded bg-muted px-2 py-1 font-mono">./gradlew assembleRelease</code>
          <code className="rounded bg-muted px-2 py-1 font-mono">
            -PsupabaseUrl=... -PsupabaseKey=...
          </code>
          <code className="rounded bg-muted px-2 py-1 font-mono">
            -PRELEASE_STORE_FILE=... -PRELEASE_STORE_PASSWORD=... -PRELEASE_KEY_ALIAS=...
            -PRELEASE_KEY_PASSWORD=...
          </code>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Gerar keystore (uma vez, JDK):{" "}
          <code className="font-mono">
            keytool -genkeypair -v -keystore release.jks -alias remotecontrol -keyalg RSA -keysize
            2048 -validity 10000
          </code>
          . No CI, configure os segredos <code className="font-mono">RELEASE_KEYSTORE_BASE64</code>,{" "}
          <code className="font-mono">RELEASE_STORE_PASSWORD</code>,{" "}
          <code className="font-mono">RELEASE_KEY_ALIAS</code> e{" "}
          <code className="font-mono">RELEASE_KEY_PASSWORD</code> (além de{" "}
          <code className="font-mono">SUPABASE_URL</code> e{" "}
          <code className="font-mono">SUPABASE_PUBLISHABLE_KEY</code>) para publicar um release
          assinado. Não commite o keystore nem senhas.
        </p>
      </section>

      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <KeyRound className="size-3.5" /> Só instale o APK que você mesmo compilou ou que veio do
        seu próprio workflow (de preferência <strong>release assinado</strong>). Confira a origem e
        o SHA-256 antes de prosseguir, inclusive se o Play Protect exibir um aviso — o app tem
        acesso total à tela e à acessibilidade do aparelho.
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
