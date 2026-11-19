# RemoteControl

Plataforma de acesso remoto **com consentimento explícito**: o proprietário do
dispositivo autoriza cada sessão, que é temporária, auditada e pode ser
encerrada por qualquer uma das partes a qualquer momento.

O painel web é uma aplicação [TanStack Start](https://tanstack.com/start) com
React 19, Tailwind v4 e [Supabase](https://supabase.com) (autenticação, banco com
RLS e Realtime).

## O que funciona hoje

- Cadastro/login, recuperação de senha, perfil e troca de senha.
- Cadastro de dispositivos com ID exclusivo de 9 dígitos.
- Solicitação de acesso por ID, com aprovação/rejeição em tempo real e
  expiração automática (2 minutos para responder).
- Sessões de até 1 hora, encerráveis por qualquer participante.
- **Compartilhamento de tela navegador→navegador via WebRTC**, com sinalização
  cifrada por cima do Supabase Realtime e métricas de qualidade (latência,
  resolução, fps e banda).
- **Agente Android** que transmite a tela direto do aparelho e aceita controle
  remoto (toques, gestos, botões e texto). Veja [App Android](#app-android-agente).
- Registro de atividades (auditoria) de tudo que acontece na conta.

## Limitações conhecidas

- **Controle remoto só existe no Android**, pelo agente nativo. No modo
  navegador→navegador o compartilhamento é somente visualização, porque injetar
  input exige `MediaProjection` + `AccessibilityService` (Android) ou hooks de
  input no sistema operacional (Windows).
- No Android, o controle remoto exige que o usuário ative o serviço de
  acessibilidade e autorize a captura de tela — o sistema não permite conceder
  isso automaticamente.
- Sem FCM configurado, o agente precisa estar em execução (serviço em primeiro
  plano) para receber sessões. Com as credenciais Firebase configuradas (veja
  [Notificações push](#notificações-push-fcm)), um push acorda o app e abre a
  notificação de autorização; o force-stop pelo usuário ainda bloqueia o push.
- Redes muito restritivas (NAT simétrico/corporativo) podem exigir um servidor
  TURN — configure `VITE_TURN_*` (veja abaixo).
- Sem TURN, a conexão pode falhar entre redes diferentes. A interface avisa e
  oferece "Tentar novamente".

## Stack

| Camada       | Tecnologia                                           |
| ------------ | ---------------------------------------------------- |
| UI           | React 19, Tailwind CSS v4, shadcn/ui (Radix), lucide |
| Roteamento   | TanStack Router (file-based) + TanStack Start        |
| Dados        | TanStack Query                                       |
| Backend      | Supabase (Postgres + RLS + Auth + Realtime)          |
| Mídia        | WebRTC (`getDisplayMedia`, `RTCPeerConnection`)      |
| Android      | Kotlin, WebRTC SDK (`io.github.webrtc-sdk`), OkHttp  |
| Build/testes | Vite, TypeScript, Vitest, ESLint, Prettier           |

## Rodando localmente

Requisitos: Node.js 20+ e uma instância Supabase (Lovable Cloud ou própria).

```sh
npm install
cp .env.example .env   # preencha com as chaves do seu projeto Supabase
npm run dev
```

> O Vite injeta no browser apenas as variáveis `VITE_*`. Para os server
> functions (Supabase Auth, `SUPABASE_SERVICE_ROLE_KEY` e credenciais FCM), as
> variáveis sem `VITE_` precisam existir no ambiente do processo. No Lovable elas
> já são injetadas; localmente, exporte-as no shell antes de `npm run dev`.

O app sobe em `http://localhost:8080` (porta definida pelo preset do Lovable; o
Vite imprime a URL exata no terminal). `getDisplayMedia` funciona em
`localhost`; em qualquer outro host é preciso HTTPS.

### Testando o compartilhamento de tela

1. Abra duas contas em janelas diferentes (normal + anônima, ou dois navegadores).
2. Na conta **A**, cadastre um dispositivo e copie o ID de 9 dígitos.
3. Na conta **B**, abra **Conexão Remota**, informe o ID e solicite acesso.
4. Na conta **A**, abra **Solicitações** e clique em **Aceitar**.
5. Ainda na conta A, clique em **Abrir sessão** e depois em **Compartilhar tela**.
6. Na conta **B**, abra a sessão (aba **Conexão Remota** → **Abrir sessão**) e a
   tela transmitida aparece no player, com as métricas de qualidade.
7. Encerre a sessão por qualquer um dos lados para testar o encerramento.

Se a conexão ficar presa em "Conectando", o par provavelmente está em redes
diferentes sem TURN configurado.

### Variáveis de ambiente

| Variável                        | Obrigatória | Descrição                                                   |
| ------------------------------- | ----------- | ----------------------------------------------------------- |
| `SUPABASE_URL`                  | sim         | URL do projeto Supabase (SSR).                              |
| `SUPABASE_PUBLISHABLE_KEY`      | sim         | Chave pública (SSR).                                        |
| `VITE_SUPABASE_URL`             | sim         | URL exposta ao browser.                                     |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | sim         | Chave pública exposta ao browser.                           |
| `SUPABASE_PROJECT_ID`           | não         | ID do projeto, usado por ferramentas.                       |
| `SUPABASE_SERVICE_ROLE_KEY`     | sim (push)  | Apenas server-side; necessária para o envio de push.        |
| `VITE_TURN_URL`                 | não         | Relay TURN para WebRTC (ex.: `turn:host:3478`).             |
| `VITE_TURN_USERNAME`            | não         | Usuário do TURN.                                            |
| `VITE_TURN_CREDENTIAL`          | não         | Credencial do TURN.                                         |
| `TURN_URL`                      | não         | TURN injetado no APK do agente em tempo de build.           |
| `TURN_USERNAME`                 | não         | Usuário do TURN para o agente.                              |
| `TURN_CREDENTIAL`               | não         | Credencial do TURN para o agente.                           |
| `VITE_APK_URL`                  | não         | URL do APK; vazio usa `/downloads/remotecontrol-agent.apk`. |
| `VITE_APK_VERSION`              | não         | Versão exibida na página de download.                       |
| `VITE_APK_SHA256`               | não         | Hash exibido na página de download.                         |
| `VITE_APK_MIN_ANDROID`          | não         | Versão mínima do Android exibida.                           |
| `VITE_APK_SIZE_MB`              | não         | Tamanho do APK exibido (em MB).                             |

> **Nunca** comite o `.env`. Ele já está no `.gitignore`; use o `.env.example`
> como referência.

## Banco de dados

O schema vive em `drizzle/migrations/0000_migration.sql` e inclui tabelas,
políticas de RLS e as funções `request_connection`, `respond_request`,
`cancel_request`, `end_session`, `revoke_device`, `expire_stale` e
`device_heartbeat`, além da publicação Realtime de `devices`, `session_requests`
e `sessions`.

> ⚠️ Este projeto está conectado ao Lovable. **Não edite** `drizzle/` nem
> `supabase/migrations/` à mão: mudanças de schema devem ser feitas pelo
> editor do Lovable. Veja `AGENTS.md`.

### Fluxo de consentimento

1. O proprietário cadastra um dispositivo e recebe um ID de 9 dígitos.
2. Outra conta pede acesso informando esse ID (`request_connection`).
3. O proprietário vê o pedido em tempo real e aceita ou rejeita em até 2 min.
4. Aceito, é criada uma sessão de 1 hora com token próprio.
5. O proprietário abre a sessão e clica em **Compartilhar tela**; o solicitante
   recebe o vídeo via WebRTC.
6. Qualquer lado encerra a sessão; tudo fica registrado em `activity_logs`.

## Como o WebRTC funciona aqui

- A sinalização (SDP/ICE) usa um canal de **Supabase Realtime broadcast**
  (`session:<id>`), sem precisar de servidor próprio nem de novas tabelas.
- As mensagens são cifradas com **AES-GCM**, usando uma chave derivada de
  `sessions.session_token` (que só os dois participantes conseguem ler por causa
  da RLS). Sem Web Crypto o app cai para texto puro para não travar a sessão.
- O proprietário é sempre quem envia a oferta; o solicitante responde. Candidatos
  ICE que chegam antes da descrição remota ficam em fila.
- STUN público do Google/Twilio por padrão; TURN configurável por env.
- As métricas vêm de `RTCPeerConnection.getStats()` (bitrate, RTT, resolução,
  fps).

Arquivos principais:

```
src/lib/signaling.ts          canal, presença e fila de mensagens
src/lib/signal-cipher.ts      cifra das mensagens de sinalização
src/hooks/use-session-media.ts  máquina de estados do WebRTC
src/components/session-stage.tsx  player + estados vazios
src/components/connection-quality.tsx  métricas
src/routes/_app/session.$id.tsx  página da sessão
```

## App Android (agente)

O painel também transmite direto do aparelho e permite controle remoto real por
meio de um agente Android nativo em Kotlin (UI programática, sem Compose e sem
AndroidX; só OkHttp + WebRTC).

- O **agente é o offerer** do WebRTC e cria o data channel `control`; o navegador
  responde. Sem agente conectado, o modo navegador→navegador continua valendo
  (somente visualização).
- Descoberta da sessão: `postgres_changes` em `sessions` filtrado por
  `device_id`, com polling REST a cada 20 s como reserva.
- Sinalização: o mesmo canal cifrado `session:<id>` (AES-GCM derivado do
  `session_token`), implementado também no Kotlin.
- Controle: toques, toque longo, gestos, rolagem, voltar/home/recentes e texto
  via `AccessibilityService` (`dispatchGesture` + `ACTION_SET_TEXT`).
  Coordenadas normalizadas (0–1), então zoom/janela não deslocam o toque.
- Presença: `device:<id>` (agente online) e `session:<id>` com
  `{ role: "agent", ready, version }`.
- Nenhuma mudança de schema: usa `devices`, `sessions`, `device_heartbeat` e as
  RLS existentes.

### Gerar o APK

```sh
cd android
./gradlew assembleDebug \
  -PsupabaseUrl="https://SEU-PROJETO.supabase.co" \
  -PsupabaseKey="SUA_CHAVE_PUBLISHABLE" \
  -PturnUrl="turn:..." -PturnUsername="..." -PturnCredential="..."
cp app/build/outputs/apk/debug/app-debug.apk ../public/downloads/remotecontrol-agent.apk
```

Também dá para usar as variáveis de ambiente `SUPABASE_URL`,
`SUPABASE_PUBLISHABLE_KEY`, `TURN_URL`, `TURN_USERNAME` e `TURN_CREDENTIAL`.
O workflow `.github/workflows/android.yml` compila em cada mudança em `android/`
e publica o APK como artifact; rodando manualmente com **publish** marcado, ele
copia o APK para `public/downloads/` e commita. O APK de debug já é assinado com
a chave de debug e instala em qualquer aparelho.

### No aparelho

1. Instale o APK (`/get-app`) e entre com a mesma conta do painel.
2. Crie um dispositivo ou vincule pelo código de 9 dígitos.
3. Ative o serviço de acessibilidade (necessário para o controle remoto).
4. Toque em **Iniciar agente**: ele vira serviço em primeiro plano e aparece
   online no painel.
5. Quando alguém abrir uma sessão, autorize a captura de tela na notificação.

## Notificações push (FCM)

O suporte a FCM é **opcional** e foi implementado de ponta a ponta, mas precisa
de um projeto Firebase seu. Sem as credenciais, o agente continua funcionando
exatamente como antes (Realtime + polling) e o envio de push é ignorado.

1. Crie/selecione um projeto no [Firebase Console](https://console.firebase.google.com/),
   ative o Cloud Messaging e cadastre um app Android com o pacote
   `dev.remotecontrol.agent` (o mesmo `applicationId` do build).
2. No app Android, o plugin `google-services` **não é usado**: os valores são
   injetados no build e o Firebase é inicializado em `AgentApp.kt`. Passe
   `FCM_PROJECT_ID`, `FCM_API_KEY`, `FCM_APP_ID` e `FCM_SENDER_ID` (o *project
   number* do app Firebase) como variáveis de ambiente ou `-P` no Gradle. O
   workflow `Android APK` já repassa esses valores de secrets/variables.
3. No painel (servidor), defina a credencial de envio como segredo do ambiente:
   `FCM_SERVICE_ACCOUNT_JSON` (JSON completo da service account) ou
   `FCM_PROJECT_ID` + `FCM_CLIENT_EMAIL` + `FCM_PRIVATE_KEY`. Nunca use `VITE_*`
   nem comite esses valores — o envio acontece no server function
   `src/lib/push-notifications.ts`, que chama a API HTTP v1 do FCM.
4. Ao entrar e vincular o dispositivo, o agente registra o token FCM no
   `user_metadata` da própria conta do Supabase Auth (chave `fcm_tokens`,
   indexada pelo `device_id`). Não foi necessário alterar o schema do banco.
   O logout/desvinculação remove o token.
5. Quando uma solicitação é criada ou aceita, o painel chama o server function,
   que valida o chamador, lê o token do dono e envia um push de dados. O app
   mostra a notificação existente do canal `session` e tenta iniciar o agente;
   tocar na notificação abre a tela de captura, que religa o serviço e
   redescobre a sessão. Nenhum `session_token` trafega no push.

> O APK release já publicado foi compilado sem esses valores. Depois de
> configurar o Firebase, recompile e republique o APK com as variáveis `FCM_*`
> para que o agente receba as notificações.

## Scripts

| Comando             | Descrição                    |
| ------------------- | ---------------------------- |
| `npm run dev`       | Servidor de desenvolvimento. |
| `npm run build`     | Build de produção.           |
| `npm run preview`   | Pré-visualiza o build.       |
| `npm run lint`      | ESLint em todo o projeto.    |
| `npm run typecheck` | `tsc --noEmit`.              |
| `npm test`          | Testes com Vitest.           |
| `npm run check`     | lint + typecheck + testes.   |
| `npm run format`    | Prettier.                    |

## Estrutura

```
src/
  routes/            rotas file-based (TanStack Router)
    _app/            área autenticada (dashboard, devices, session, settings…)
    auth.tsx         login/cadastro
    reset-password.tsx / update-password.tsx
  components/        UI da aplicação + componentes shadcn/ui
  hooks/             use-session-media (WebRTC), presença do agente
  lib/               queries, sinalização, cifra, protocolo de input
  integrations/      clientes Supabase (gerados)
android/             agente Android (Kotlin + Gradle)
  app/src/main/java/dev/remotecontrol/agent/
    AgentService.kt          serviço em primeiro plano, sessões e sinalização
    ScreenSharePeer.kt       captura + WebRTC + data channel
    PhoenixSocket.kt         cliente Realtime cru
    SessionChannel.kt        presença, cifra e broadcast
    InputInjector.kt         toques/gestos/texto via acessibilidade
public/downloads/    APK publicado pelo workflow Android
```

## Segurança

- Toda leitura passa por RLS: um usuário só vê seus dispositivos, pedidos e
  sessões das quais participa.
- Ações sensíveis são RPCs `SECURITY DEFINER` com validação de dono.
- `session_token` nunca é exposto a terceiros.
- Sinalização WebRTC é cifrada de ponta a ponta com o token da sessão.
- Nunca coloque `SUPABASE_SERVICE_ROLE_KEY` ou qualquer segredo em código que
  chega ao navegador.
