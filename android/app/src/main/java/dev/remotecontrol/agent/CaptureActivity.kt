package dev.remotecontrol.agent

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Bundle
import android.widget.Toast

/**
 * Tiny transparent activity whose only job is to show the system screen capture
 * consent dialog. The permission Intent is handed to [AgentService], which owns
 * the MediaProjection for the rest of the session.
 */
class CaptureActivity : Activity() {
    private var requested = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        if (AgentService.captureActive) {
            finish()
            return
        }
        if (!AgentService.running) {
            // The notification can outlive the process; bring the agent back up.
            AgentService.start(this)
        }
        if (requested) return
        requested = true

        val manager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as? MediaProjectionManager
        if (manager == null) {
            Toast.makeText(this, "Captura de tela indisponível", Toast.LENGTH_LONG).show()
            finish()
            return
        }
        try {
            startActivityForResult(manager.createScreenCaptureIntent(), REQUEST_CODE)
        } catch (error: Exception) {
            Toast.makeText(this, error.message ?: "Falha ao pedir permissão", Toast.LENGTH_LONG)
                .show()
            finish()
        }
    }

    @Deprecated("startActivityForResult still works without AndroidX")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != REQUEST_CODE) return

        if (resultCode == RESULT_OK && data != null) {
            val intent = Intent(this, AgentService::class.java)
                .setAction(AgentService.ACTION_CAPTURE)
                .putExtra(AgentService.EXTRA_RESULT_CODE, resultCode)
                .putExtra(AgentService.EXTRA_RESULT_DATA, data)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(intent)
            } else {
                startService(intent)
            }
        } else {
            Toast.makeText(this, "Transmissão não autorizada", Toast.LENGTH_SHORT).show()
        }
        finish()
    }

    private companion object {
        const val REQUEST_CODE = 1001
    }
}
