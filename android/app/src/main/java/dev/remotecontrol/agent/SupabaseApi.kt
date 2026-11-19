package dev.remotecontrol.agent

import android.util.Log
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit

data class Device(
    val id: String,
    val name: String,
    val code: String,
    val revoked: Boolean,
)

data class RemoteSession(
    val id: String,
    val deviceId: String,
    val token: String,
    val status: String,
    val deviceName: String?,
    val requesterEmail: String?,
)

class ApiException(val status: Int, message: String) : IOException(message)

/**
 * Minimal Supabase client for the agent. It only needs auth, devices, sessions
 * and the `device_heartbeat` / `end_session` RPCs, so a few REST calls are
 * enough and we avoid pulling a large SDK into the APK.
 */
class SupabaseApi(private val prefs: Prefs) {
    private val client = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .build()
    private val jsonType = "application/json; charset=utf-8".toMediaType()

    val baseUrl: String = BuildConfig.SUPABASE_URL.trimEnd('/')
    val apiKey: String = BuildConfig.SUPABASE_KEY

    fun ensureSession(): String? {
        val token = prefs.accessToken ?: return null
        if (prefs.tokenExpiresAt - System.currentTimeMillis() > FIVE_MINUTES_MS) return token
        return try {
            refresh()
        } catch (error: Exception) {
            Log.w(TAG, "token refresh failed", error)
            null
        }
    }

    fun signIn(email: String, password: String): String {
        val body = JSONObject().put("email", email).put("password", password)
        return storeAuth(JSONObject(call("POST", "/auth/v1/token?grant_type=password", body, auth = false)))
    }

    fun refresh(): String {
        val refreshToken = prefs.refreshToken ?: throw IOException("Sessão expirada")
        val body = JSONObject().put("refresh_token", refreshToken)
        return storeAuth(JSONObject(call("POST", "/auth/v1/token?grant_type=refresh_token", body, auth = false)))
    }

    fun listDevices(): List<Device> {
        val array = callArray(
            "GET",
            "/rest/v1/devices?select=id,name,device_code,revoked_at&order=created_at.desc",
        )
        val devices = ArrayList<Device>(array.length())
        for (index in 0 until array.length()) {
            val item = array.optJSONObject(index) ?: continue
            devices.add(parseDevice(item))
        }
        return devices
    }

    fun findDeviceByCode(code: String): Device? {
        val digits = code.filter { it.isDigit() }
        if (digits.isEmpty()) return null
        val array = callArray(
            "GET",
            "/rest/v1/devices?select=id,name,device_code,revoked_at&device_code=eq.$digits&revoked_at=is.null",
        )
        val item = if (array.length() > 0) array.optJSONObject(0) else null
        return item?.let { parseDevice(it) }
    }

    fun createDevice(name: String, model: String): Device {
        val userId = prefs.userId ?: throw IOException("Sessão sem usuário")
        val body = JSONObject()
            .put("owner_id", userId)
            .put("name", name)
            .put("os", "android")
            .put("model", model)
        val array = callArray("POST", "/rest/v1/devices", body)
        val item = if (array.length() > 0) array.optJSONObject(0) else null
        return item?.let { parseDevice(it) } ?: throw IOException("Dispositivo não retornado")
    }

    fun heartbeat(deviceId: String) {
        call("POST", "/rest/v1/rpc/device_heartbeat", JSONObject().put("p_device_id", deviceId))
    }

    fun activeSessions(deviceId: String): List<RemoteSession> {
        val array = callArray(
            "GET",
            "/rest/v1/sessions?select=id,device_id,session_token,status,device_name,requester_email" +
                "&device_id=eq.$deviceId&status=eq.active&order=started_at.desc&limit=1",
        )
        val sessions = ArrayList<RemoteSession>(array.length())
        for (index in 0 until array.length()) {
            val item = array.optJSONObject(index) ?: continue
            sessions.add(parseSession(item))
        }
        return sessions
    }

    fun endSession(sessionId: String) {
        call("POST", "/rest/v1/rpc/end_session", JSONObject().put("p_session_id", sessionId))
    }

    /**
     * Stores one FCM token per linked device in the user's own metadata.
     * PUT /auth/v1/user shallow-merges `data`, so sending only `fcm_tokens`
     * preserves the user's other metadata.
     */
    fun savePushToken(token: String) {
        val deviceId = prefs.deviceId ?: return
        val tokens = userMetadata().optJSONObject(PUSH_METADATA_KEY) ?: JSONObject()
        tokens.put(deviceId, token)
        updatePushMetadata(tokens)
    }

    fun removePushToken(deviceId: String, accessToken: String? = null) {
        val tokens = userMetadata(accessToken).optJSONObject(PUSH_METADATA_KEY) ?: return
        tokens.remove(deviceId)
        // Auth only deletes a metadata key when its value is JSON null; simply
        // omitting the key leaves the old token registered.
        updatePushMetadata(
            if (tokens.length() == 0) JSONObject.NULL else tokens,
            accessToken,
        )
    }

    private fun updatePushMetadata(value: Any?, accessToken: String? = null) {
        call(
            "PUT",
            "/auth/v1/user",
            JSONObject().put("data", JSONObject().put(PUSH_METADATA_KEY, value)),
            tokenOverride = accessToken,
        )
    }

    private fun userMetadata(token: String? = null): JSONObject {
        val user = JSONObject(call("GET", "/auth/v1/user", tokenOverride = token))
        return user.optJSONObject("user_metadata") ?: JSONObject()
    }

    fun parseDevice(item: JSONObject): Device = Device(
        id = item.optString("id"),
        name = item.optString("name", "Android"),
        code = item.optString("device_code"),
        revoked = !item.isNull("revoked_at"),
    )

    fun parseSession(item: JSONObject): RemoteSession = RemoteSession(
        id = item.optString("id"),
        deviceId = item.optString("device_id"),
        token = item.optString("session_token"),
        status = item.optString("status", "active"),
        deviceName = item.optString("device_name").ifEmpty { null },
        requesterEmail = item.optString("requester_email").ifEmpty { null },
    )

    private fun storeAuth(json: JSONObject): String {
        val access = json.getString("access_token")
        val refresh = json.optString("refresh_token", prefs.refreshToken ?: "")
        val user = json.optJSONObject("user")
        prefs.accessToken = access
        if (refresh.isNotEmpty()) prefs.refreshToken = refresh
        user?.optString("id")?.takeIf { it.isNotEmpty() }?.let { prefs.userId = it }
        user?.optString("email")?.takeIf { it.isNotEmpty() }?.let { prefs.email = it }
        val expiresIn = json.optLong("expires_in", 3600L)
        prefs.tokenExpiresAt = System.currentTimeMillis() + expiresIn * 1000L
        return access
    }

    private fun callArray(
        method: String,
        path: String,
        body: JSONObject? = null,
        auth: Boolean = true,
        retry: Boolean = true,
    ): JSONArray {
        val text = call(method, path, body, auth, retry)
        return if (text.isBlank()) JSONArray() else JSONArray(text)
    }

    private fun call(
        method: String,
        path: String,
        body: JSONObject? = null,
        auth: Boolean = true,
        retry: Boolean = true,
        tokenOverride: String? = null,
    ): String {
        val builder = Request.Builder()
            .url(baseUrl + path)
            .header("apikey", apiKey)
            .header("Accept", "application/json")

        if (auth) {
            (tokenOverride ?: prefs.accessToken)?.takeIf { it.isNotEmpty() }?.let {
                builder.header("Authorization", "Bearer $it")
            }
        }

        val payload = (body ?: JSONObject()).toString().toRequestBody(jsonType)
        when (method) {
            "GET" -> builder.get()
            "DELETE" -> builder.delete()
            else -> builder.method(method, payload)
        }
        if (method != "GET") builder.header("Prefer", "return=representation")

        client.newCall(builder.build()).execute().use { response ->
            val text = response.body?.string() ?: ""
            if (response.code == 401 && auth && retry && tokenOverride == null) {
                refresh()
                return call(method, path, body, auth, retry = false)
            }
            if (!response.isSuccessful) {
                throw ApiException(response.code, describeError(text, response.code))
            }
            return text
        }
    }

    private fun describeError(text: String, status: Int): String {
        if (text.isBlank()) return "HTTP $status"
        return try {
            val json = JSONObject(text)
            json.optString("message").ifEmpty { json.optString("error_description") }
                .ifEmpty { "HTTP $status" }
        } catch (_: Exception) {
            "HTTP $status"
        }
    }

    companion object {
        private const val TAG = "SupabaseApi"
        private const val FIVE_MINUTES_MS = 5 * 60 * 1000L
        const val PUSH_METADATA_KEY = "fcm_tokens"
    }
}
