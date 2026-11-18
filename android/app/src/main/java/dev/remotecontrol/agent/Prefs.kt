package dev.remotecontrol.agent

import android.content.Context

/**
 * Small wrapper around SharedPreferences. Everything the agent needs to resume
 * after a restart lives here: Supabase tokens, the linked device and the
 * session that is currently authorized.
 */
class Prefs(context: Context) {
    private val sp = context.applicationContext.getSharedPreferences("agent", Context.MODE_PRIVATE)

    var email: String?
        get() = sp.getString("email", null)
        set(value) = sp.edit().putString("email", value).apply()

    var accessToken: String?
        get() = sp.getString("access_token", null)
        set(value) = sp.edit().putString("access_token", value).apply()

    var refreshToken: String?
        get() = sp.getString("refresh_token", null)
        set(value) = sp.edit().putString("refresh_token", value).apply()

    var userId: String?
        get() = sp.getString("user_id", null)
        set(value) = sp.edit().putString("user_id", value).apply()

    var tokenExpiresAt: Long
        get() = sp.getLong("token_expires_at", 0L)
        set(value) = sp.edit().putLong("token_expires_at", value).apply()

    var deviceId: String?
        get() = sp.getString("device_id", null)
        set(value) = sp.edit().putString("device_id", value).apply()

    var deviceCode: String?
        get() = sp.getString("device_code", null)
        set(value) = sp.edit().putString("device_code", value).apply()

    var deviceName: String?
        get() = sp.getString("device_name", null)
        set(value) = sp.edit().putString("device_name", value).apply()

    var activeSessionId: String?
        get() = sp.getString("active_session_id", null)
        set(value) = sp.edit().putString("active_session_id", value).apply()

    var activeSessionToken: String?
        get() = sp.getString("active_session_token", null)
        set(value) = sp.edit().putString("active_session_token", value).apply()

    var agentRunning: Boolean
        get() = sp.getBoolean("agent_running", false)
        set(value) = sp.edit().putBoolean("agent_running", value).apply()

    var fcmToken: String?
        get() = sp.getString("fcm_token", null)
        set(value) = sp.edit().putString("fcm_token", value).apply()

    fun clearAuth() {
        sp.edit()
            .remove("access_token")
            .remove("refresh_token")
            .remove("user_id")
            .remove("token_expires_at")
            .remove("device_id")
            .remove("device_code")
            .remove("device_name")
            .remove("active_session_id")
            .remove("active_session_token")
            .remove("agent_running")
            .remove("fcm_token")
            .apply()
    }

    fun clearSession() {
        sp.edit().remove("active_session_id").remove("active_session_token").apply()
    }
}
