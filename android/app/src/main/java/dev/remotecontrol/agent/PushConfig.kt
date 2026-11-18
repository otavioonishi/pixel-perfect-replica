package dev.remotecontrol.agent

/**
 * FCM is opt-in at build time. When the Firebase values are not injected, the
 * agent keeps discovering sessions through Supabase Realtime + REST polling.
 */
object PushConfig {
    val enabled: Boolean =
        BuildConfig.FCM_PROJECT_ID.isNotBlank() &&
            BuildConfig.FCM_API_KEY.isNotBlank() &&
            BuildConfig.FCM_APP_ID.isNotBlank() &&
            BuildConfig.FCM_SENDER_ID.isNotBlank()
}
