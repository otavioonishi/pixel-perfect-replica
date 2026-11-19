package dev.remotecontrol.agent

import android.util.Log
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

/**
 * Wakes the agent when the owner's panel sends a push. The payload is data-only
 * (no session token): after the service reconnects it rediscovers the session
 * through the existing Realtime/REST path and asks for screen capture as usual.
 */
class FcmService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        super.onNewToken(token)
        PushRegistrar.onNewToken(applicationContext, token)
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val data = message.data
        val kind = data["type"] ?: "session"
        val title = message.notification?.title ?: data["title"] ?: "RemoteControl"
        val body =
            message.notification?.body
                ?: data["body"]
                ?: "Há uma novidade em uma sessão autorizada neste aparelho."

        Notifications.ensureChannels(this)
        if (kind == "request") {
            // A new request must open the app, not the capture-consent screen.
            Notifications.show(
                this,
                Notifications.ID_REQUEST,
                Notifications.request(this, title, body),
            )
        } else {
            Notifications.show(
                this,
                Notifications.ID_SESSION,
                Notifications.session(this, title, body),
            )
        }

        val prefs = Prefs(this)
        if (prefs.accessToken.isNullOrEmpty() || prefs.deviceId.isNullOrEmpty()) {
            // The notification still opens CaptureActivity, which asks the user
            // to start the agent and sign in when the app was never configured.
            return
        }
        if (kind == "session" || kind == "request") {
            try {
                AgentService.start(this)
            } catch (error: Exception) {
                // Android 12+ restricts background FGS starts. Tapping the
                // notification opens CaptureActivity, which starts the service.
                Log.w(TAG, "could not start agent from push", error)
            }
        }
    }

    companion object {
        private const val TAG = "FcmService"
    }
}
