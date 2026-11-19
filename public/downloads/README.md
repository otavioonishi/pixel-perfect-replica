# APK do agente Android

O arquivo distribuído pelo painel deve se chamar `remotecontrol-agent.apk` e ficar em
`public/downloads/` (o hash publicado fica em `remotecontrol-agent.apk.sha256`).

Por padrão o painel baixa pelo endpoint `/api/download/remotecontrol-agent.apk` (que força
`Content-Type: application/vnd.android.package-archive` e o download como `.apk`)
servindo `public/downloads/remotecontrol-agent.apk`. Você também pode apontar
`VITE_APK_URL` para uma URL externa (ex.: release) que entregue o APK com os
headers corretos. Enquanto o arquivo não existir, a página **Baixar app**
mostra "APK ainda não publicado" em vez de um link quebrado.

> **Play Protect:** este app usa Acessibilidade e captura de tela (controle remoto em sessões
> autorizadas). APKs de **debug/sideload** podem ser alertados ou bloqueados pelo Play Protect
> — em alguns aparelhos sem a opção "Instalar assim mesmo" (apenas "Entendi"). Para testes de
> instalação, prefira um **APK de release assinado** pelo seu próprio build/workflow e, se o
> bloqueio persistir, use um canal confiável como teste interno/fechado no Google Play Console
> ou distribuição gerenciada/MDM. Sempre confira a origem e o SHA-256.

## Como gerar (release assinado, recomendado)

1. **Gerar keystore de release (uma vez, fora do repositório)**  
   Requer JDK (`keytool`). Guarde o arquivo `.jks` e as senhas em local seguro (não commitar):
   ```sh
   keytool -genkeypair -v \
     -keystore release.jks \
     -alias remotecontrol \
     -keyalg RSA -keysize 2048 -validity 10000
   ```
   Anote: caminho do keystore, senha do keystore, alias (`remotecontrol` no exemplo) e senha da chave.

2. **Compilar o APK de release assinado** (em `android/`):
   ```sh
   cd android
   ./gradlew :app:assembleRelease \
     -PsupabaseUrl="https://SEU-PROJETO.supabase.co" \
     -PsupabaseKey="SUA_CHAVE_PUBLISHABLE" \
     -PRELEASE_STORE_FILE="/caminho/para/release.jks" \
     -PRELEASE_STORE_PASSWORD="SENHA_DO_KEYSTORE" \
     -PRELEASE_KEY_ALIAS="remotecontrol" \
     -PRELEASE_KEY_PASSWORD="SENHA_DA_CHAVE"
   ```
   (No Windows/PowerShell, ajuste as quebras de linha e caminhos conforme necessário.)

   **ABIs:** por padrão o build de release inclui só `arm64-v8a`, o que deixa o APK em ~15 MB
   (o WebRTC traz uma `.so` por ABI e as quatro juntas passam de 40 MB). Isso cobre praticamente
   todos os aparelhos Android de 2017 em diante. Para gerar o APK universal (emulador x86 ou
   aparelho antigo 32 bits), use `-PreleaseAbi=universal` — mas atenção: acima de 25 MiB o arquivo
   não passa no limite de assets do Cloudflare, então publique como GitHub Release e aponte
   `VITE_APK_URL` para ele.

3. **Publicar o artefato e o hash**:
   ```sh
   cp app/build/outputs/apk/release/app-release.apk ../public/downloads/remotecontrol-agent.apk
   sha256sum ../public/downloads/remotecontrol-agent.apk > ../public/downloads/remotecontrol-agent.apk.sha256
   ```
   No Windows (PowerShell): `Get-FileHash .\public\downloads\remotecontrol-agent.apk -Algorithm SHA256`

4. **Atualizar metadados do site** (build do painel): defina `VITE_APK_VERSION`, `VITE_APK_SHA256`, `VITE_APK_SIZE_MB`, `VITE_APK_MIN_ANDROID` e, opcionalmente, `VITE_APK_BUILD` (ex.: `release (assinado)`) para refletir o arquivo publicado.

Se a assinatura de release não estiver configurada, o build de release pode sair sem assinatura
(ou você pode usar debug apenas para desenvolvimento local). **Não publique/distribua APK sem
assinatura de release** — APK debug tem alta chance de ser bloqueado pelo Play Protect. Se o
bloqueio persistir mesmo com release assinado, prefira **teste interno/fechado no Google Play** ou **MDM**.

## Publicar pelo workflow

O workflow `.github/workflows/android.yml`:

- Usa `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` (secrets ou variables) e, opcionalmente,
  `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL`.
- Se os segredos de assinatura estiverem definidos (`RELEASE_KEYSTORE_BASE64`,
  `RELEASE_STORE_PASSWORD`, `RELEASE_KEY_ALIAS`, `RELEASE_KEY_PASSWORD`), gera um **release
  assinado**; caso contrário, gera um APK de debug e emite aviso (especialmente ao publicar).
- O release sai só com `arm64-v8a` (~15 MB). Use `-PreleaseAbi=universal` num build local se
  precisar das outras ABIs.
- Publica `remotecontrol-agent.apk` e `remotecontrol-agent.apk.sha256` como artifact.

O job `publish` só roda em `workflow_dispatch` com a opção **publish** marcada: baixa o
artifact, copia os arquivos para `public/downloads/` e commita como `github-actions[bot]`.

## Metadados no site

Para exibir versão/hash na página, defina no ambiente de build do site:
`VITE_APK_VERSION`, `VITE_APK_SHA256`, `VITE_APK_SIZE_MB`, `VITE_APK_MIN_ANDROID` e (opcional)
`VITE_APK_BUILD` (ex.: `release (assinado)` ou `debug`). Mantenha `VITE_APK_SHA256` coerente com
o arquivo servido e use `VITE_APK_BUILD` para sinalizar claramente o tipo do artefato publicado.

## Assinatura e segredos

- Keystores, senhas e `android/local.properties` não devem ser commitados (já ignorados).
- Mantenha a mesma assinatura de release entre versões para preservar a identidade do app.
- Não coloque valores de segredos no repositório; use GitHub Secrets/variables ou variáveis de
  ambiente locais.

## Publicar no Google Play (teste interno) — caminho recomendado

Apps com perfil de controle remoto (Acessibilidade + captura de tela) podem ser **bloqueados de forma
definitiva** pelo Play Protect/Chrome quando instalados por sideload — sem botão “Instalar mesmo
assim”. Nesses casos, a única forma confiável de instalar com o Play Protect ativo é distribuir pela
própria Google Play, que assina/reconfia no app. Para testar sem publicar para o público:

1. **AAB assinado:** o Play Console exige Android App Bundle para apps novos. Gere com:
   ```sh
   cd android
   ./gradlew :app:bundleRelease \
     -PsupabaseUrl="..." -PsupabaseKey="..." \
     -PRELEASE_STORE_FILE="..." -PRELEASE_STORE_PASSWORD="..." \
     -PRELEASE_KEY_ALIAS="remotecontrol" -PRELEASE_KEY_PASSWORD="..."
   ```
   O arquivo sai em `android/app/build/outputs/bundle/release/app-release.aab` (~7,6 MB) e já está
   assinado com a chave de upload. O `targetSdk` precisa ser **36** (Android 16), exigência do Play
   para novos apps desde 31/08/2026.
2. **Play Console → Criar app** com o pacote `dev.remotecontrol.agent`.
3. **Teste interno → Novo release:** envie o `.aab`, preencha os dados do release (nome `1.0.0`,
   nota de versão) e publique.
4. **Testers internos:** adicione o e-mail Google cadastrado no Redmi Note 14 e aceite o convite
   (link em “Testadores internos” → copiar link).
5. **Instalar no aparelho:** abra o link do teste no Chrome do celular, instale pela Play Store e
   o Play Protect não bloqueia (a origem é a própria Google Play).
6. **Declarações obrigatórias:** em *Permissões do app* declare `BIND_ACCESSIBILITY_SERVICE`
   (finalidade: controle remoto somente em sessão autorizada) e `FOREGROUND_SERVICE_MEDIA_PROJECTION`
   (captura de tela consentida via MediaProjection). Em *Segurança de dados*, informe que os dados
   da sessão são transmitidos ao painel e que o token FCM é armazenado no metadata do usuário.

> A chave usada no AAB é a **chave de upload**. Ao ativar o *Play App Signing* (obrigatório para apps
> novos), a Google gera uma chave de assinatura própria; continue usando a mesma chave de upload nas
> próximas versões. Guarde `CREDENCIAIS.txt` da keystore em local seguro.

## Instalar o APK no aparelho (sem Google Play)

1. **Use release assinado** do seu próprio build (não debug). Substitua `public/downloads/remotecontrol-agent.apk` e atualize `remotecontrol-agent.apk.sha256` e os metadados (`VITE_APK_*`, incl. `VITE_APK_BUILD`).
2. **Desinstale versões anteriores** do app no aparelho.
3. **Confira o SHA-256** do arquivo baixado/transferido antes de instalar.
4. **Permita “Instalar apps desconhecidos”** para a fonte (Chrome, Arquivos etc.) quando solicitado.
5. **Instale** abrindo o `.apk` baixado ou, para teste local com depuração USB, via ADB:
   ```sh
   adb install -r public/downloads/remotecontrol-agent.apk
   ```
6. **Play Protect:** se houver “Mais detalhes/Detalhes → Instalar assim mesmo”, use apenas com origem/hash verificados. Se aparecer **só “Entendi”** e não instalar, o bloqueio pode ser definitivo naquele aparelho/política (não contornável por código). Em aparelho pessoal, desativar temporariamente a análise do Play Protect pode ajudar em alguns casos, mas nem sempre está disponível/efetivo.
7. **Android 13+ (após instalar):** se a Acessibilidade ficar restrita, use Configurações → Apps → RemoteControl Agente → menu (⋮) → **“Permitir configurações restritas”** e depois ative o serviço em Acessibilidade.

> Sem Google Play, a instalação pode não ser possível em todos os dispositivos devido ao perfil de permissões (Acessibilidade + captura de tela).

## Requisitos de rede

O app usa `android:usesCleartextTraffic="false"`, então o projeto Supabase precisa estar em
**HTTPS**. Para Supabase local em `http://`, use configuração apenas em debug/local — nunca
publique um APK assim.

## Verificação

Confira o hash do arquivo servido/publicado:

```sh
sha256sum public/downloads/remotecontrol-agent.apk
```
