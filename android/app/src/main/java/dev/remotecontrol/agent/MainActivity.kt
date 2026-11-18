package dev.remotecontrol.agent

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.text.InputType
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import java.util.concurrent.Executors

/**
 * Setup screen: sign in with the panel account, link (or create) a device and
 * start the agent. All UI is built in code on purpose — the APK stays small and
 * has no AndroidX or Compose dependency.
 */
class MainActivity : Activity() {
    private lateinit var prefs: Prefs
    private lateinit var api: SupabaseApi
    private lateinit var content: LinearLayout
    private lateinit var handler: Handler
    private val io = Executors.newSingleThreadExecutor()

    private var statusView: TextView? = null
    private var devices: List<Device> = emptyList()
    private var signingIn = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = Prefs(this)
        api = SupabaseApi(prefs)
        Notifications.ensureChannels(this)
        handler = Handler(Looper.getMainLooper())

        content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(28), dp(20), dp(40))
        }

        setContentView(
            ScrollView(this).apply {
                setBackgroundColor(0xFF0B1120.toInt())
                addView(
                    content,
                    ViewGroup.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT,
                    ),
                )
            },
        )

        requestNotificationPermission()
        render()
        if (!prefs.accessToken.isNullOrEmpty()) {
            loadDevices()
            PushRegistrar.register(this)
        }
    }

    override fun onResume() {
        super.onResume()
        AgentService.foregroundActivity = true
        handler.post(ticker)
    }

    override fun onPause() {
        AgentService.foregroundActivity = false
        handler.removeCallbacks(ticker)
        super.onPause()
    }

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        io.shutdownNow()
        super.onDestroy()
    }

    // -------------------------------------------------------------- rendering

    private fun render() {
        content.removeAllViews()
        statusView = null

        content.addView(heading("RemoteControl"))
        content.addView(caption("Agente de transmissão e controle remoto"))
        content.addView(spacer(20))

        if (prefs.accessToken.isNullOrEmpty()) {
            renderLogin()
        } else {
            renderPanel()
        }
    }

    private fun renderLogin() {
        content.addView(section("Entrar"))
        content.addView(
            caption(
                "Use a mesma conta do painel. O agente precisa estar conectado para " +
                    "receber sessões autorizadas.",
            ),
        )

        val email = field("E-mail", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS)
        val password = field(
            "Senha",
            InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD,
        )
        content.addView(email)
        content.addView(password)

        val login = button("Entrar") { signIn(email, password) }
        content.addView(login)
        content.addView(spacer(12))
        content.addView(
            caption(
                "Esqueceu a senha? Redefina no painel em Configurações → Segurança " +
                    "e volte aqui com a senha nova.",
            ),
        )
    }

    private fun renderPanel() {
        content.addView(section("Conta"))
        content.addView(caption(prefs.email ?: "Conta conectada"))
        content.addView(
            button("Sair desta conta") {
                if (AgentService.running) AgentService.stop(this)
                PushRegistrar.unregister(this)
                prefs.clearAuth()
                devices = emptyList()
                render()
            },
        )

        content.addView(section("Dispositivo"))
        val deviceId = prefs.deviceId
        if (deviceId.isNullOrEmpty()) {
            renderLink()
        } else {
            renderLinked()
        }

        content.addView(section("Permissões do Android"))
        content.addView(
            caption(
                "A acessibilidade injeta toques, gestos e texto. A captura de tela usa o " +
                    "diálogo do sistema e é pedida a cada nova transmissão.",
            ),
        )
        content.addView(button("Abrir acessibilidade") { openAccessibility() })
        content.addView(button("Autorizar captura de tela agora") { requestCapture() })
        content.addView(spacer(16))
        content.addView(
            caption(
                "Versão ${BuildConfig.VERSION_NAME} · servidor ${api.baseUrl}",
            ),
        )
    }

    private fun renderLinked() {
        val status = caption(agentStatus()).also {
            statusView = it
            content.addView(it)
        }
        status.text = agentStatus()

        val name = prefs.deviceName ?: "Android"
        val code = prefs.deviceCode ?: "—"
        content.addView(caption("$name · código $code"))

        if (AgentService.running && !AgentService.captureActive && !prefs.activeSessionId.isNullOrEmpty()) {
            content.addView(
                caption(
                    "Há uma sessão autorizada neste aparelho. Toque na notificação ou em " +
                        "\"Autorizar captura de tela agora\" para iniciar a transmissão. " +
                        "Nada é transmitido sem sua confirmação.",
                ),
            )
        }

        if (AgentService.running) {
            content.addView(
                button("Parar agente") {
                    AgentService.stop(this)
                    handler.postDelayed({ render() }, 800)
                },
            )
        } else {
            content.addView(
                button("Iniciar agente") {
                    AgentService.start(this)
                    handler.postDelayed({ render() }, 800)
                },
            )
        }
        content.addView(button("Desvincular este aparelho") { unlink() })
    }

    private fun renderLink() {
        content.addView(
            caption(
                "Vincule este aparelho a um dispositivo da conta. O código de 9 dígitos " +
                    "aparece no painel, em Dispositivos.",
            ),
        )

        val name = field(
            "Nome do aparelho",
            InputType.TYPE_CLASS_TEXT,
            Build.MODEL ?: "Android",
        )
        content.addView(name)
        content.addView(button("Criar dispositivo e vincular") { createDevice(name) })

        val code = field("Código de 9 dígitos", InputType.TYPE_CLASS_NUMBER)
        content.addView(code)
        content.addView(button("Vincular pelo código") { linkByCode(code) })

        if (devices.isNotEmpty()) {
            content.addView(section("Dispositivos da conta"))
            for (device in devices) {
                content.addView(button("${device.name} · ${device.code}") { link(device) })
            }
        }
        content.addView(button("Recarregar lista") { loadDevices() })
    }

    private fun agentStatus(): String = when {
        !AgentService.running -> "Agente parado"
        AgentService.captureActive -> "Transmitindo a tela (sessão autorizada)"
        !prefs.activeSessionId.isNullOrEmpty() ->
            "Sessão autorizada — aguardando sua autorização de captura"
        else -> "Agente ativo — aguardando sessão"
    }

    private val ticker = object : Runnable {
        override fun run() {
            statusView?.text = agentStatus()
            handler.postDelayed(this, 1_500)
        }
    }

    // ----------------------------------------------------------------- actions

    private fun signIn(email: EditText, password: EditText) {
        if (signingIn) return
        val address = email.text.toString().trim()
        val secret = password.text.toString()
        if (address.isEmpty() || secret.isEmpty()) {
            toast("Informe e-mail e senha")
            return
        }
        signingIn = true
        io.execute {
            try {
                api.signIn(address, secret)
                handler.post {
                    signingIn = false
                    render()
                    loadDevices()
                    PushRegistrar.register(this@MainActivity)
                }
            } catch (error: Exception) {
                handler.post {
                    signingIn = false
                    toast(error.message ?: "Falha ao entrar")
                }
            }
        }
    }

    private fun loadDevices() {
        if (prefs.accessToken.isNullOrEmpty()) return
        io.execute {
            try {
                val list = api.listDevices()
                handler.post {
                    devices = list
                    if (prefs.deviceId.isNullOrEmpty()) render()
                }
            } catch (error: Exception) {
                handler.post { toast(error.message ?: "Falha ao carregar dispositivos") }
            }
        }
    }

    private fun createDevice(nameField: EditText) {
        val name = nameField.text.toString().trim().ifEmpty { Build.MODEL ?: "Android" }
        io.execute {
            try {
                val device = api.createDevice(name, Build.MODEL ?: "Android")
                handler.post { link(device) }
            } catch (error: Exception) {
                handler.post { toast(error.message ?: "Falha ao criar dispositivo") }
            }
        }
    }

    private fun linkByCode(codeField: EditText) {
        val digits = codeField.text.toString().filter { it.isDigit() }
        if (digits.length != 9) {
            toast("O código tem 9 dígitos")
            return
        }
        io.execute {
            try {
                val device = api.findDeviceByCode(digits)
                handler.post {
                    if (device == null) {
                        toast("Nenhum dispositivo com esse código nesta conta")
                    } else {
                        link(device)
                    }
                }
            } catch (error: Exception) {
                handler.post { toast(error.message ?: "Falha ao vincular") }
            }
        }
    }

    private fun link(device: Device) {
        val wasRunning = AgentService.running
        if (wasRunning) AgentService.stop(this)
        prefs.deviceId = device.id
        prefs.deviceCode = device.code
        prefs.deviceName = device.name
        toast("Vinculado a ${device.name}")
        PushRegistrar.register(this)
        render()
        if (wasRunning) handler.postDelayed({ AgentService.start(this) }, 900)
    }

    private fun unlink() {
        if (AgentService.running) AgentService.stop(this)
        PushRegistrar.unregister(this)
        prefs.deviceId = null
        prefs.deviceCode = null
        prefs.deviceName = null
        prefs.clearSession()
        render()
    }

    private fun requestCapture() {
        if (prefs.deviceId.isNullOrEmpty()) {
            toast("Vincule um dispositivo primeiro")
            return
        }
        if (!AgentService.running) AgentService.start(this)
        startActivity(Intent(this, CaptureActivity::class.java))
    }

    private fun openAccessibility() {
        try {
            startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
        } catch (error: Exception) {
            toast(error.message ?: "Não foi possível abrir as configurações")
        }
    }

    private fun requestNotificationPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
        if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) ==
            PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 7)
    }

    // ------------------------------------------------------------------ helpers

    private fun heading(text: String): TextView = TextView(this).apply {
        this.text = text
        textSize = 24f
        setTextColor(0xFFF8FAFC.toInt())
        setTypeface(typeface, android.graphics.Typeface.BOLD)
    }

    private fun section(text: String): TextView = TextView(this).apply {
        this.text = text.uppercase()
        textSize = 11f
        letterSpacing = 0.12f
        setTextColor(0xFF22D3EE.toInt())
        setPadding(0, dp(22), 0, dp(6))
    }

    private fun caption(text: String): TextView = TextView(this).apply {
        this.text = text
        textSize = 14f
        setTextColor(0xFF94A3B8.toInt())
        setPadding(0, dp(4), 0, dp(4))
    }

    private fun field(hint: String, inputType: Int, value: String = ""): EditText =
        EditText(this).apply {
            this.hint = hint
            this.inputType = inputType
            setText(value)
            setSingleLine(true)
            setTextColor(0xFFF8FAFC.toInt())
            setHintTextColor(0xFF64748B.toInt())
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
            ).apply { topMargin = dp(10) }
        }

    private fun button(label: String, onClick: () -> Unit): Button = Button(this).apply {
        text = label
        isAllCaps = false
        setOnClickListener { onClick() }
        layoutParams = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT,
        ).apply { topMargin = dp(8) }
    }

    private fun spacer(height: Int): View = View(this).apply {
        layoutParams = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            dp(height),
        )
    }

    private fun toast(message: String) {
        Toast.makeText(this, message, Toast.LENGTH_LONG).show()
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()
}
