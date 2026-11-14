package dev.remotecontrol.agent

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Point
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.util.Log
import android.view.WindowManager
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit

/**
 * Foreground service that keeps the device linked to the panel, listens for
 * authorized sessions, captures the screen and relays control commands.
 *
 * The agent is the WebRTC offerer: the browser answers and receives the video
 * track plus the `control` data channel. Signaling travels over the same
 * encrypted Supabase Realtime channel the web client uses, so no schema change
 * is needed.
 */
class AgentService :
    Service(),
    PhoenixSocket.Listener,
    SessionChannel.Listener,
    ScreenSharePeer.Listener {

    private lateinit var prefs: Prefs
    private lateinit var api: SupabaseApi
    private lateinit var peer: ScreenSharePeer
    private val main = Handler(Looper.getMainLooper())
    private val io: ScheduledExecutorService = Executors.newSingleThreadScheduledExecutor()

    @Volatile
    private var socket: PhoenixSocket? = null

    @Volatile
    private var sessionChannel: SessionChannel? = null

    @Volatile
    private var sessionSocket: PhoenixSocket? = null

    @Volatile
    private var started = false

    @Volatile
    private var stopping = false

    @Volatile
    private var capturing = false

    @Volatile
    private var viewerPresent = false

    @Volatile
    private var reconnectDelayMs = 3_000L

    @Volatile
    private var lastReadyAt = 0L

    @Volatile
    private var lastToken: String? = null

    @Volatile
    private var notifiedSessionId: String? = null

    private var wakeLock: PowerManager.WakeLock? = null
    private var heartbeatTask: ScheduledFuture<*>? = null
    private var pollTask: ScheduledFuture<*>? = null

    private val reconnectRunnable = Runnable { io.execute { connect() } }

    override fun onCreate() {
        super.onCreate()
        prefs = Prefs(this)
        api = SupabaseApi(prefs)
        peer = ScreenSharePeer(applicationContext, this)
        Notifications.ensureChannels(this)
        running = true
        startAsForeground()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val action = intent?.action
        if (action == ACTION_STOP) {
            stopAgent()
            return START_NOT_STICKY
        }

        ensureStarted()

        if (action == ACTION_CAPTURE && intent != null) {
            val resultCode = intent.getIntExtra(EXTRA_RESULT_CODE, 0)
            val data = permissionData(intent)
            if (resultCode != 0 && data != null) {
                beginCapture(resultCode, data)
            } else {
                Log.w(TAG, "capture intent without permission data")
            }
        }
        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        stopping = true
        running = false
        started = false
        prefs.agentRunning = false
        heartbeatTask?.cancel(false)
        heartbeatTask = null
        pollTask?.cancel(false)
        pollTask = null
        main.removeCallbacksAndMessages(null)
        sessionChannel?.leave()
        sessionChannel = null
        sessionSocket = null
        peer.stop()
        capturing = false
        captureActive = false
        socket?.disconnect()
        socket = null
        releaseWakeLock()
        io.shutdownNow()
        super.onDestroy()
    }

    // ---------------------------------------------------------------- startup

    private fun ensureStarted() {
        if (started) return
        started = true
        stopping = false
        prefs.agentRunning = true
        acquireWakeLock()
        io.execute { connect() }
        startLoops()
        refreshNotification()
    }

    private fun startLoops() {
        if (heartbeatTask == null) {
            heartbeatTask = io.scheduleAtFixedRate(
                { heartbeat() },
                6,
                45,
                TimeUnit.SECONDS,
            )
        }
        if (pollTask == null) {
            pollTask = io.scheduleAtFixedRate(
                { refreshActiveSession() },
                10,
                20,
                TimeUnit.SECONDS,
            )
        }
    }

    private fun heartbeat() {
        val deviceId = prefs.deviceId ?: return
        if (stopping) return
        try {
            val token = api.ensureSession()
            api.heartbeat(deviceId)
            // A refreshed JWT invalidates Realtime RLS, so re-open the socket.
            if (token != null && token != lastToken) connect()
        } catch (error: Exception) {
            Log.w(TAG, "heartbeat failed", error)
        }
    }

    private fun connect() {
        if (stopping) return
        val token = api.ensureSession()
        if (token == null) {
            scheduleReconnect()
            return
        }
        lastToken = token
        val base = api.baseUrl
            .replaceFirst("https://", "wss://")
            .replaceFirst("http://", "ws://")
        val url = "$base/realtime/v1/websocket?apikey=${api.apiKey}&vsn=1.0.0&access_token=$token"
        val previous = socket
        socket = null
        previous?.disconnect()
        try {
            val created = PhoenixSocket(url, this)
            socket = created
            created.connect()
        } catch (error: Exception) {
            // A malformed URL or a broken OkHttp client must not kill the
            // reconnect loop; the next attempt happens after the backoff.
            Log.e(TAG, "realtime connect failed", error)
            socket = null
            scheduleReconnect()
        }
    }

    private fun scheduleReconnect() {
        if (stopping) return
        val delay = reconnectDelayMs
        reconnectDelayMs = (reconnectDelayMs * 2).coerceAtMost(30_000L)
        main.removeCallbacks(reconnectRunnable)
        main.postDelayed(reconnectRunnable, delay)
    }

    private fun stopAgent() {
        stopping = true
        started = false
        prefs.agentRunning = false
        main.removeCallbacksAndMessages(null)
        heartbeatTask?.cancel(false)
        heartbeatTask = null
        pollTask?.cancel(false)
        pollTask = null
        if (capturing) endCapture("Agente parado")
        sessionChannel?.leave()
        sessionChannel = null
        sessionSocket = null
        prefs.clearSession()
        val previous = socket
        socket = null
        previous?.disconnect()
        Notifications.cancel(this, Notifications.ID_SESSION)
        releaseWakeLock()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } else {
            @Suppress("DEPRECATION")
            stopForeground(true)
        }
        stopSelf()
    }

    // ------------------------------------------------------------- realtime

    override fun onOpen() {
        reconnectDelayMs = 3_000L
        joinDevice()
        joinDiscovery()
        io.execute { refreshActiveSession() }
        main.post { refreshNotification() }
    }

    override fun onClosed(reason: String) {
        if (stopping) return
        sessionChannel = null
        sessionSocket = null
        Log.w(TAG, "realtime closed: $reason")
        scheduleReconnect()
    }

    override fun onEvent(topic: String, event: String, payload: JSONObject) {
        val channel = sessionChannel
        if (channel != null && topic == channel.topic) {
            if (event == "phx_close" || event == "phx_error") {
                // The server dropped the channel (token rotation, rejoin needed);
                // forget it so the next poll opens a fresh one.
                sessionChannel = null
                sessionSocket = null
            } else {
                channel.handle(event, payload)
            }
            return
        }
        if (topic.startsWith("realtime:agent:")) handleDbEvent(event, payload)
    }

    private fun joinDevice() {
        val deviceId = prefs.deviceId ?: return
        val current = socket ?: return
        current.join(
            "device:$deviceId",
            JSONObject().put(
                "config",
                JSONObject().put("presence", JSONObject().put("key", presenceKey())),
            ),
        ) { ok ->
            if (ok) trackDevice(capturing)
        }
    }

    private fun joinDiscovery() {
        val deviceId = prefs.deviceId ?: return
        val current = socket ?: return
        val changes = JSONArray().put(
            JSONObject()
                .put("event", "*")
                .put("schema", "public")
                .put("table", "sessions")
                .put("filter", "device_id=eq.$deviceId"),
        )
        val payload = JSONObject()
            .put("config", JSONObject().put("postgres_changes", changes))
            .put("access_token", lastToken ?: prefs.accessToken ?: "")
        current.join("realtime:agent:$deviceId", payload) { ok ->
            if (!ok) Log.w(TAG, "discovery channel refused; falling back to polling")
        }
    }

    private fun handleDbEvent(event: String, payload: JSONObject) {
        if (event != "postgres_changes") return
        val data = payload.optJSONObject("data") ?: return
        val record = data.optJSONObject("record") ?: return
        val id = record.optString("id")
        val status = record.optString("status")
        if (status == "active") {
            val session = api.parseSession(record)
            if (session.id.isNotEmpty() && session.token.isNotEmpty()) onSessionActive(session)
        } else if (id.isNotEmpty()) {
            onSessionEnded(id)
        }
    }

    // --------------------------------------------------------------- sessions

    private fun refreshActiveSession() {
        if (stopping) return
        val deviceId = prefs.deviceId ?: return
        try {
            val active = api.activeSessions(deviceId).firstOrNull()
            if (active != null) {
                onSessionActive(active)
            } else {
                prefs.activeSessionId?.let { onSessionEnded(it) }
            }
        } catch (error: Exception) {
            Log.w(TAG, "session poll failed", error)
        }
    }

    @Synchronized
    private fun onSessionActive(session: RemoteSession) {
        val liveSocket = socket ?: return
        prefs.activeSessionId = session.id
        prefs.activeSessionToken = session.token

        val existing = sessionChannel
        if (existing != null &&
            existing.sessionId == session.id &&
            sessionSocket === liveSocket &&
            existing.isJoined()
        ) {
            return
        }

        existing?.leave()
        val channel = SessionChannel(
            liveSocket,
            session.id,
            session.token,
            presenceKey(),
            this,
        )
        sessionChannel = channel
        sessionSocket = liveSocket
        channel.join()
        notifySession(session)
        main.post { refreshNotification() }
    }

    @Synchronized
    private fun onSessionEnded(sessionId: String) {
        if (prefs.activeSessionId != sessionId) return
        Log.i(TAG, "session $sessionId ended")
        sessionChannel?.leave()
        sessionChannel = null
        sessionSocket = null
        prefs.clearSession()
        notifiedSessionId = null
        Notifications.cancel(this, Notifications.ID_SESSION)
        if (capturing) endCapture("Sessão encerrada")
        main.post { refreshNotification() }
    }

    private fun notifySession(session: RemoteSession) {
        if (capturing || notifiedSessionId == session.id) return
        notifiedSessionId = session.id
        val who = session.requesterEmail ?: "Alguém"
        val name = session.deviceName ?: prefs.deviceName ?: "este aparelho"
        Notifications.show(
            this,
            Notifications.ID_SESSION,
            Notifications.session(
                this,
                "Sessão autorizada em $name",
                "$who abriu uma sessão e pode ver esta tela. Toque para autorizar a transmissão.",
            ),
        )
        promptCapture()
    }

    private fun promptCapture() {
        if (capturing || stopping) return
        // Background activity starts are restricted since Android 10, so only
        // open the consent screen when the app is already visible. Otherwise the
        // high priority notification is the entry point.
        if (!foregroundActivity) return
        main.post {
            if (capturing || stopping || !foregroundActivity) return@post
            try {
                startActivity(
                    Intent(this, CaptureActivity::class.java)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
                )
            } catch (error: Exception) {
                Log.w(TAG, "could not open capture prompt", error)
            }
        }
    }

    // ---------------------------------------------------------------- capture

    @Synchronized
    private fun beginCapture(resultCode: Int, data: Intent) {
        if (capturing) return
        capturing = true
        captureActive = true
        Notifications.cancel(this, Notifications.ID_SESSION)
        // Android 14 requires the mediaProjection foreground type to be active
        // before MediaProjection#getMediaProjection is called.
        startAsForeground()

        val size = captureSize()
        try {
            peer.start(data, size.x, size.y, 30)
        } catch (error: Exception) {
            Log.e(TAG, "capture failed to start", error)
            capturing = false
            captureActive = false
            peer.stop()
            startAsForeground()
            Notifications.show(
                this,
                Notifications.ID_SESSION,
                Notifications.session(
                    this,
                    "Não foi possível transmitir",
                    error.message ?: "Falha ao iniciar a captura de tela.",
                ),
            )
            return
        }

        sessionChannel?.track(true)
        trackDevice(true)
        refreshNotification()

        if (sessionChannel == null) {
            io.execute { refreshActiveSession() }
        } else if (viewerPresent) {
            peer.negotiate()
        }
    }

    @Synchronized
    private fun endCapture(reason: String) {
        if (!capturing) return
        capturing = false
        captureActive = false
        Log.i(TAG, "capture stopped: $reason")
        peer.stop()
        sessionChannel?.track(false)
        trackDevice(false)
        startAsForeground()
        main.post { refreshNotification() }
    }

    private fun captureSize(): Point {
        val manager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        val width: Int
        val height: Int
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val bounds = manager.currentWindowMetrics.bounds
            width = bounds.width()
            height = bounds.height()
        } else {
            @Suppress("DEPRECATION")
            val metrics = resources.displayMetrics
            width = metrics.widthPixels
            height = metrics.heightPixels
        }
        if (width <= 0 || height <= 0) return Point(720, 1280)
        // 1080px wide keeps text readable and the encoder cheap; the aspect ratio
        // is preserved so the panel sees the device exactly as it is.
        val target = if (width > 1080) 1080 else width
        val captureWidth = target - (target % 2)
        var captureHeight = (target.toFloat() * height / width).toInt()
        captureHeight -= captureHeight % 2
        if (captureWidth < 2 || captureHeight < 2) return Point(720, 1280)
        return Point(captureWidth, captureHeight)
    }

    private fun permissionData(intent: Intent): Intent? =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent.getParcelableExtra(EXTRA_RESULT_DATA, Intent::class.java)
        } else {
            @Suppress("DEPRECATION")
            intent.getParcelableExtra(EXTRA_RESULT_DATA)
        }

    // -------------------------------------------------------- session channel

    override fun onSignal(signal: JSONObject) {
        when (signal.optString("kind")) {
            "ready" -> handleReady()
            "answer" -> peer.handleAnswer(signal.optString("sdp"))
            "ice" -> signal.optJSONObject("candidate")?.let { peer.handleIce(it) }
            "stop" -> {
                peer.reset()
                main.post { refreshNotification() }
            }

            else -> Unit
        }
    }

    private fun handleReady() {
        if (!capturing) {
            promptCapture()
            return
        }
        val now = SystemClock.elapsedRealtime()
        if (now - lastReadyAt < 1_200L) return
        lastReadyAt = now
        // A viewer that reloads starts a brand new PeerConnection, so the stale
        // one has to be dropped before offering again. Never drop a healthy
        // connection though: two panels open at once would reset each other.
        main.post {
            if (!capturing || peer.isConnected()) return@post
            peer.reset()
            peer.negotiate()
        }
    }

    override fun onViewerPresence(present: Boolean) {
        viewerPresent = present
        if (present && capturing && !peer.isConnected()) {
            main.postDelayed({
                if (capturing && !peer.isConnected()) peer.negotiate()
            }, 1_500)
        }
    }

    override fun onJoined() {
        val channel = sessionChannel ?: return
        channel.track(capturing)
        if (capturing && viewerPresent) {
            main.postDelayed({
                if (capturing && !peer.isConnected()) {
                    peer.reset()
                    peer.negotiate()
                }
            }, 600)
        }
    }

    // ------------------------------------------------------------ peer events

    override fun onLocalSdp(sdp: String) {
        sessionChannel?.sendSignal(JSONObject().put("kind", "offer").put("sdp", sdp))
    }

    override fun onIce(candidate: JSONObject) {
        sessionChannel?.sendSignal(JSONObject().put("kind", "ice").put("candidate", candidate))
    }

    override fun onConnected() {
        Log.i(TAG, "viewer connected")
        viewerPresent = true
        sessionChannel?.track(true)
        trackDevice(true)
        main.post { refreshNotification() }
    }

    override fun onDisconnected(reason: String) {
        Log.w(TAG, "peer disconnected: $reason")
        main.postDelayed({
            if (!capturing) return@postDelayed
            peer.reset()
            if (viewerPresent) peer.negotiate()
        }, 1_200)
    }

    override fun onCaptureStopped() {
        main.post { endCapture("Captura encerrada pelo sistema") }
    }

    override fun onControl(raw: String) {
        InputInjector.handle(raw)
    }

    override fun onError(message: String) {
        Log.e(TAG, "peer error: $message")
    }

    // ----------------------------------------------------------- notification

    @Synchronized
    private fun startAsForeground() {
        val notification = Notifications.agent(this, prefs.deviceName, capturing, statusLine())
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val type = if (capturing) {
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION or
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
            } else {
                ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
            }
            startForeground(Notifications.ID_AGENT, notification, type)
        } else {
            startForeground(Notifications.ID_AGENT, notification)
        }
    }

    private fun refreshNotification() {
        if (!started && !capturing) return
        Notifications.show(
            this,
            Notifications.ID_AGENT,
            Notifications.agent(this, prefs.deviceName, capturing, statusLine()),
        )
    }

    private fun statusLine(): String = when {
        capturing && viewerPresent -> "Transmitindo a tela"
        capturing -> "Capturando — aguardando o painel"
        sessionChannel != null -> "Sessão ativa — aguardando autorização de captura"
        else -> "Aguardando sessão"
    }

    private fun presenceKey(): String = "agent-${prefs.deviceId ?: "local"}"

    private fun trackDevice(ready: Boolean) {
        val deviceId = prefs.deviceId ?: return
        val current = socket ?: return
        current.push(
            "device:$deviceId",
            "presence",
            JSONObject()
                .put("type", "presence")
                .put("event", "track")
                .put("payload", JSONObject()
                    .put("role", "agent")
                    .put("ready", ready)
                    .put("version", BuildConfig.VERSION_NAME)),
        )
    }

    private fun acquireWakeLock() {
        if (wakeLock != null) return
        val manager = getSystemService(Context.POWER_SERVICE) as PowerManager
        wakeLock = manager
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "RemoteControl:agent")
            .apply { setReferenceCounted(false) }
        try {
            wakeLock?.acquire()
        } catch (error: Exception) {
            Log.w(TAG, "wake lock", error)
        }
    }

    private fun releaseWakeLock() {
        try {
            wakeLock?.release()
        } catch (_: Exception) {
            // already released
        }
        wakeLock = null
    }

    companion object {
        private const val TAG = "AgentService"

        const val ACTION_START = "dev.remotecontrol.agent.START"
        const val ACTION_STOP = "dev.remotecontrol.agent.STOP"
        const val ACTION_CAPTURE = "dev.remotecontrol.agent.CAPTURE"
        const val EXTRA_RESULT_CODE = "result_code"
        const val EXTRA_RESULT_DATA = "result_data"

        /** Whether the foreground service is alive, read by [MainActivity]. */
        @Volatile
        var running: Boolean = false

        /** Whether the agent is capturing the screen right now. */
        @Volatile
        var captureActive: Boolean = false

        /** True while [MainActivity] is resumed. */
        @Volatile
        var foregroundActivity: Boolean = false

        fun start(context: Context) {
            val intent = Intent(context, AgentService::class.java).setAction(ACTION_START)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun stop(context: Context) {
            context.startService(Intent(context, AgentService::class.java).setAction(ACTION_STOP))
        }
    }
}
