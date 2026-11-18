package dev.remotecontrol.agent

import android.app.Application
import android.util.Log
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions

/**
 * Initializes Firebase explicitly so the APK does not need google-services.json
 * (and therefore no Firebase secrets in the repository). The provider added by
 * firebase-messaging is removed from the manifest; when PushConfig is disabled
 * Firebase is never initialized and FCM messages simply never arrive.
 */
class AgentApp : Application() {
    override fun onCreate() {
        super.onCreate()
        Notifications.ensureChannels(this)
        if (!PushConfig.enabled) return
        try {
            if (FirebaseApp.getApps(this).isEmpty()) {
                val options = FirebaseOptions.Builder()
                    .setApplicationId(BuildConfig.FCM_APP_ID)
                    .setApiKey(BuildConfig.FCM_API_KEY)
                    .setProjectId(BuildConfig.FCM_PROJECT_ID)
                    .setGcmSenderId(BuildConfig.FCM_SENDER_ID)
                    .build()
                FirebaseApp.initializeApp(this, options)
            }
        } catch (error: Exception) {
            Log.w(TAG, "FCM initialization failed; continuing without push", error)
        }
    }

    companion object {
        private const val TAG = "AgentApp"
    }
}
