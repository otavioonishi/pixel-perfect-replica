package dev.remotecontrol.agent

import android.util.Log
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject
import java.util.Collections
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicLong

/**
 * Tiny Phoenix Channels client used to talk to Supabase Realtime. The official
 * SDK drags a full stack into the APK; the protocol we need is small: join a
 * topic, send heartbeats and exchange broadcast/presence/postgres events.
 */
class PhoenixSocket(
    private val url: String,
    private val listener: Listener,
) {
    interface Listener {
        fun onOpen()
        fun onEvent(topic: String, event: String, payload: JSONObject)
        fun onClosed(reason: String)
    }

    private val client = OkHttpClient.Builder()
        .pingInterval(20, TimeUnit.SECONDS)
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(0, TimeUnit.MILLISECONDS)
        .build()

    private val refs = AtomicLong(0)
    private val joined: MutableSet<String> = Collections.synchronizedSet(HashSet<String>())
    private val joinRefs = ConcurrentHashMap<String, String>()
    private val pendingJoins = ConcurrentHashMap<String, (Boolean) -> Unit>()
    private val scheduler: ScheduledExecutorService = Executors.newSingleThreadScheduledExecutor()
    private var heartbeat: ScheduledFuture<*>? = null

    @Volatile
    private var socket: WebSocket? = null

    @Volatile
    var isOpen: Boolean = false
        private set

    @Volatile
    private var manualClose = false

    fun connect() {
        if (socket != null) return
        manualClose = false
        val request = Request.Builder().url(url).build()
        socket = client.newWebSocket(
            request,
            object : WebSocketListener() {
                override fun onOpen(webSocket: WebSocket, response: Response) {
                    // Assign here as well: the callback can race with connect()'s
                    // return, and joins are dropped while `socket` is null.
                    socket = webSocket
                    isOpen = true
                    startHeartbeat()
                    listener.onOpen()
                }

                override fun onMessage(webSocket: WebSocket, text: String) {
                    handle(text)
                }

                override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                    isOpen = false
                    socket = null
                    joined.clear()
                    joinRefs.clear()
                    if (manualClose) return
                    listener.onClosed(t.message ?: "falha de rede")
                }

                override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                    isOpen = false
                    socket = null
                    joined.clear()
                    joinRefs.clear()
                    if (manualClose) return
                    listener.onClosed(reason)
                }
            },
        )
    }

    fun disconnect() {
        manualClose = true
        heartbeat?.cancel(false)
        heartbeat = null
        isOpen = false
        joined.clear()
        joinRefs.clear()
        pendingJoins.clear()
        val current = socket
        socket = null
        current?.close(1000, "bye")
        scheduler.shutdownNow()
    }

    fun join(topic: String, payload: JSONObject, callback: (Boolean) -> Unit) {
        if (!isOpen) {
            callback(false)
            return
        }
        val ref = nextRef()
        pendingJoins[ref] = callback
        send(
            JSONObject()
                .put("topic", topic)
                .put("event", "phx_join")
                .put("payload", payload)
                .put("ref", ref),
        )
    }

    fun leave(topic: String) {
        if (!joined.remove(topic)) return
        val ref = nextRef()
        val message = JSONObject()
            .put("topic", topic)
            .put("event", "phx_leave")
            .put("payload", JSONObject())
            .put("ref", ref)
        joinRefs.remove(topic)?.let { message.put("join_ref", it) }
        send(message)
    }

    fun push(topic: String, event: String, payload: JSONObject) {
        if (!isOpen) return
        val message = JSONObject()
            .put("topic", topic)
            .put("event", event)
            .put("payload", payload)
            .put("ref", nextRef())
        joinRefs[topic]?.let { message.put("join_ref", it) }
        send(message)
    }

    private fun handle(text: String) {
        val message = try {
            JSONObject(text)
        } catch (_: Exception) {
            return
        }
        val topic = message.optString("topic")
        val event = message.optString("event")
        val payload = message.optJSONObject("payload") ?: JSONObject()

        when (event) {
            "phx_reply" -> {
                val ref = message.optString("ref")
                val ok = payload.optString("status") == "ok"
                val callback = pendingJoins.remove(ref)
                if (callback != null) {
                    if (ok) {
                        joined.add(topic)
                        joinRefs[topic] = ref
                    }
                    callback(ok)
                } else if (!ok) {
                    joined.remove(topic)
                    joinRefs.remove(topic)
                }
            }
            "phx_error", "phx_close" -> {
                joined.remove(topic)
                joinRefs.remove(topic)
                listener.onEvent(topic, event, payload)
            }
            else -> listener.onEvent(topic, event, payload)
        }
    }

    private fun startHeartbeat() {
        if (heartbeat != null) return
        heartbeat = scheduler.scheduleAtFixedRate(
            {
                try {
                    send(
                        JSONObject()
                            .put("topic", "phoenix")
                            .put("event", "heartbeat")
                            .put("payload", JSONObject())
                            .put("ref", nextRef()),
                    )
                } catch (error: Exception) {
                    Log.w(TAG, "heartbeat failed", error)
                }
            },
            20,
            25,
            TimeUnit.SECONDS,
        )
    }

    private fun send(message: JSONObject) {
        val current = socket ?: return
        current.send(message.toString())
    }

    private fun nextRef(): String = refs.incrementAndGet().toString()

    companion object {
        private const val TAG = "PhoenixSocket"
    }
}
