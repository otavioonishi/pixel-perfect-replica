package dev.remotecontrol.agent

import android.accessibilityservice.AccessibilityService
import android.view.accessibility.AccessibilityEvent

/**
 * Keeps a static reference so [InputInjector] can dispatch gestures. The user
 * has to enable this service manually in Settings → Accessibility; Android does
 * not allow an APK to grant it by itself.
 */
class ControlAccessibilityService : AccessibilityService() {
    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) = Unit

    override fun onInterrupt() = Unit

    override fun onDestroy() {
        if (instance === this) instance = null
        super.onDestroy()
    }

    companion object {
        @Volatile
        var instance: ControlAccessibilityService? = null
            private set
    }
}
