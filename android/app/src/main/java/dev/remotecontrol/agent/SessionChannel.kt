package dev.remotecontrol.agent

import org.json.JSONObject
import java.util.Collections

/**
 * The agent side of `session:<id>`. It joins the Realtime topic, tracks presence
 * (so the panel knows the device is online and whether capture is running),
 * exchanges encrypted WebRTC signals and exposes the decrypted payloads.
 */
class SessionChannel(
    private val socket: PhoenixSocket,
    val sessionId: String,
    private val token: String,
    private val presenceKey: String,
    private val listener: Listener,
) {
    interface Listener {
        fun onSignal(signal: JSONObject)
        fun onViewerPresence(present: Boolean)
        fun onJoined()
    }

    val topic: String = "session:$sessionId"

    @Volatile
    private var joined: Boolean = false
    private val viewers: MutableSet<String> = Collections.synchronizedSet(HashSet<String>())

    fun isJoined(): Boolean = joined

    fun join() {
        socket.join(topic, joinPayload()) { ok ->
            joined = ok
            if (ok) {
                track(false)
                listener.onJoined()
            }
        }
    }

    fun handle(event: String, payload: JSONObject) {
        when (event) {
            "broadcast" -> {
                if (payload.optString("event") != "signal") return
                val envelope = payload.optJSONObject("payload") ?: return
                val signal = SignalCipher.open(token, envelope) ?: return
                listener.onSignal(signal)
            }

            "presence_state" -> {
                viewers.clear()
                val keys = payload.keys()
                while (keys.hasNext()) {
                    val key = keys.next()
                    if (key == presenceKey) continue
                    if (hasViewerRole(payload.optJSONObject(key))) viewers.add(key)
                }
                listener.onViewerPresence(viewers.isNotEmpty())
            }

            "presence_diff" -> {
                payload.optJSONObject("joins")?.let { joins ->
                    val keys = joins.keys()
                    while (keys.hasNext()) {
                        val key = keys.next()
                        if (key == presenceKey) continue
                        if (hasViewerRole(joins.optJSONObject(key))) viewers.add(key)
                    }
                }
                payload.optJSONObject("leaves")?.let { leaves ->
                    val keys = leaves.keys()
                    while (keys.hasNext()) viewers.remove(keys.next())
                }
                listener.onViewerPresence(viewers.isNotEmpty())
            }
        }
    }

    fun sendSignal(signal: JSONObject) {
        if (!joined) return
        val envelope = SignalCipher.seal(token, signal)
        socket.push(
            topic,
            "broadcast",
            JSONObject()
                .put("type", "broadcast")
                .put("event", "signal")
                .put("payload", envelope),
        )
    }

    fun track(ready: Boolean) {
        if (!joined) return
        socket.push(
            topic,
            "presence",
            JSONObject()
                .put("type", "presence")
                .put("event", "track")
                .put("payload", presencePayload(ready)),
        )
    }

    fun leave() {
        if (joined) socket.leave(topic)
        joined = false
        viewers.clear()
    }

    private fun hasViewerRole(entry: JSONObject?): Boolean {
        val metas = entry?.optJSONArray("metas") ?: return false
        for (index in 0 until metas.length()) {
            val role = metas.optJSONObject(index)?.optString("role") ?: continue
            if (role.isNotEmpty() && role != "agent") return true
        }
        return false
    }

    private fun presencePayload(ready: Boolean): JSONObject = JSONObject()
        .put("role", "agent")
        .put("ready", ready)
        .put("version", BuildConfig.VERSION_NAME)

    private fun joinPayload(): JSONObject = JSONObject()
        .put(
            "config",
            JSONObject()
                .put("broadcast", JSONObject().put("self", false))
                .put("presence", JSONObject().put("key", presenceKey)),
        )
}
