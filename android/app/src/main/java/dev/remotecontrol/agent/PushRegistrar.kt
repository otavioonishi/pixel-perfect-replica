package dev.remotecontrol.agent

import android.content.Context
import android.util.Log
import com.google.firebase.messaging.FirebaseMessaging
import java.util.concurrent.Executors

/**
 * Keeps the current FCM registration token in the signed-in user's
 * `user_metadata` (key `fcm_tokens`, indexed by device id). No database schema
 * change is needed and only the owner can read or write their own metadata.
 */
object PushRegistrar {
    private val io = Executors.newSingleThreadExecutor { runnable ->
        Thread(runnable, "remotecontrol-fcm")
    }

    fun onNewToken(context: Context, token: String) = register(context, token)

    /** Call after sign-in and after linking a device. Safe no-op when FCM is off. */
    fun register(context: Context, knownToken: String? = null) {
        if (!PushConfig.enabled) return
        val app = context.applicationContext
        val prefs = Prefs(app)
        if (prefs.accessToken.isNullOrEmpty() || prefs.deviceId.isNullOrEmpty()) return

        val api = SupabaseApi(prefs)
        fun store(token: String) {
            io.execute {
                try {
                    api.savePushToken(token)
                    prefs.fcmToken = token
                } catch (error: Exception) {
                    Log.w(TAG, "could not register push token", error)
                }
            }
        }

        if (!knownToken.isNullOrEmpty()) {
            store(knownToken)
            return
        }
        try {
            FirebaseMessaging.getInstance().token.addOnCompleteListener { task ->
                if (task.isSuccessful) {
                    task.result?.let { token -> store(token) }
                } else {
                    Log.w(TAG, "FCM token unavailable", task.exception)
                }
            }
        } catch (error: Exception) {
            Log.w(TAG, "FCM token request failed", error)
        }
    }

    /** Call on logout/unlink so a stolen phone does not receive old pushes. */
    fun unregister(context: Context) {
        if (!PushConfig.enabled) return
        val prefs = Prefs(context.applicationContext)
        val deviceId = prefs.deviceId
        val accessToken = prefs.accessToken
        if (accessToken.isNullOrEmpty() || deviceId.isNullOrEmpty()) return
        io.execute {
            try {
                SupabaseApi(prefs).removePushToken(deviceId, accessToken)
                prefs.fcmToken = null
            } catch (error: Exception) {
                Log.w(TAG, "could not remove push token", error)
            }
        }
    }

    private const val TAG = "PushRegistrar"
}
