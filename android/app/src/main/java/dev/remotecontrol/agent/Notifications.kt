package dev.remotecontrol.agent

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.drawable.Icon
import android.os.Build

/**
 * Two channels: `agent` is the quiet ongoing notification that keeps the
 * foreground service alive, `session` is the high priority prompt that asks the
 * user to authorize screen capture when someone opens a session.
 */
object Notifications {
    const val CHANNEL_AGENT = "agent"
    const val CHANNEL_SESSION = "session"
    const val ID_AGENT = 41
    const val ID_SESSION = 42
    const val ID_REQUEST = 43

    fun ensureChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = context.getSystemService(NotificationManager::class.java) ?: return

        val agent = NotificationChannel(
            CHANNEL_AGENT,
            "Agente em execução",
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = "Mantém o agente conectado ao painel RemoteControl."
            setShowBadge(false)
        }

        val session = NotificationChannel(
            CHANNEL_SESSION,
            "Sessões autorizadas",
            NotificationManager.IMPORTANCE_HIGH,
        ).apply {
            description = "Avisa quando alguém autoriza uma sessão neste aparelho."
        }

        manager.createNotificationChannel(agent)
        manager.createNotificationChannel(session)
    }

    fun agent(
        context: Context,
        deviceName: String?,
        capturing: Boolean,
        detail: String,
    ): Notification {
        val open = PendingIntent.getActivity(
            context,
            0,
            Intent(context, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            pendingFlags(),
        )
        val stop = PendingIntent.getService(
            context,
            1,
            Intent(context, AgentService::class.java).setAction(AgentService.ACTION_STOP),
            pendingFlags(),
        )

        val title = if (capturing) "Transmitindo a tela" else "Agente conectado"
        val subtitle = deviceName?.takeIf { it.isNotBlank() }?.let { " · $it" } ?: ""

        return builder(context, CHANNEL_AGENT)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle("RemoteControl — $title")
            .setContentText(detail + subtitle)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setContentIntent(open)
            .addAction(
                Notification.Action.Builder(
                    Icon.createWithResource(context, R.drawable.ic_notification),
                    "Parar",
                    stop,
                ).build(),
            )
            .build()
    }

    fun request(context: Context, title: String, text: String): Notification {
        val open = PendingIntent.getActivity(
            context,
            3,
            Intent(context, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            pendingFlags(),
        )
        return builder(context, CHANNEL_SESSION)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(Notification.BigTextStyle().bigText(text))
            .setAutoCancel(true)
            .setContentIntent(open)
            .build()
    }

    fun session(context: Context, title: String, text: String): Notification {
        val capture = PendingIntent.getActivity(
            context,
            2,
            Intent(context, CaptureActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            pendingFlags(),
        )
        return builder(context, CHANNEL_SESSION)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(Notification.BigTextStyle().bigText(text))
            .setAutoCancel(true)
            .setContentIntent(capture)
            .build()
    }

    fun show(context: Context, id: Int, notification: Notification) {
        context.getSystemService(NotificationManager::class.java)?.notify(id, notification)
    }

    fun cancel(context: Context, id: Int) {
        context.getSystemService(NotificationManager::class.java)?.cancel(id)
    }

    private fun builder(context: Context, channel: String): Notification.Builder =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(context, channel)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(context)
        }

    private fun pendingFlags(): Int =
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
}
