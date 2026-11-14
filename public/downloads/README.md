# APK do agente Android

O build atual (versão 1.0.0, debug) já está aqui como
`remotecontrol-agent.apk`, com o hash em `remotecontrol-agent.apk.sha256`.
Para substituir, coloque o novo APK gerado pelo workflow **Android APK** (ou por
`./gradlew assembleDebug`) com o nome:

```
remotecontrol-agent.apk
```

O painel procura esse arquivo em `/downloads/remotecontrol-agent.apk`
(configurável por `VITE_APK_URL`). Enquanto ele não existir, a página
**Baixar app** mostra "APK ainda não publicado" em vez de um link quebrado.

## Como gerar

```sh
cd android
./gradlew assembleDebug -PsupabaseUrl="https://SEU-PROJETO.supabase.co" -PsupabaseKey="SUA_CHAVE_PUBLISHABLE"
cp app/build/outputs/apk/debug/app-debug.apk ../public/downloads/remotecontrol-agent.apk
```

No CI, o workflow usa os secrets `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY`
(ou as variables de mesmo nome) e publica o APK como artifact.

## Publicar pelo workflow

O job `publish` do `.github/workflows/android.yml` só roda em
`workflow_dispatch` com a opção **publish** marcada. Ele baixa o artifact,
copia `remotecontrol-agent.apk` e `remotecontrol-agent.sha256` para cá e
commita como `github-actions[bot]`. Nada é commitado automaticamente em pushes
normais, então o repositório não cresce a cada build.

Para o hash aparecer na página, defina `VITE_APK_SHA256` no ambiente de build
do site (o arquivo `.sha256` ao lado do APK serve para conferência manual).

## Assinatura

O APK de debug instala em qualquer aparelho, mas não serve para publicação na
Play Store. Para distribuir uma versão de release, configure um keystore e
assine o artefato antes de copiar para cá. Keystores e `android/local.properties`
estão no `.gitignore`.

## Requisitos de rede

O app usa `android:usesCleartextTraffic="false"`, então o projeto Supabase
precisa estar em **HTTPS** (o padrão do Supabase Cloud e do Lovable Cloud). Se
você roda um Supabase local em `http://`, compile com um manifest de debug que
libere cleartext apenas para esse host — nunca publique um APK assim.

## Verificação

Depois de copiar, gere o hash e confira com o publicado:

```sh
sha256sum public/downloads/remotecontrol-agent.apk
```
