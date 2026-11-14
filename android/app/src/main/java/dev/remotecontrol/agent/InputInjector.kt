package dev.remotecontrol.agent

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.Context
import android.graphics.Path
import android.graphics.Point
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.WindowManager
import android.view.accessibility.AccessibilityNodeInfo
import org.json.JSONObject

/**
 * Translates the browser control protocol into Android input. Taps, long presses
 * and swipes use the accessibility gesture API; back/home/recents use global
 * actions; text and delete edit the focused field.
 */
object InputInjector {
    private const val TAG = "InputInjector"
    private val handler = Handler(Looper.getMainLooper())

    fun handle(raw: String) {
        val command = try {
            JSONObject(raw)
        } catch (_: Exception) {
            return
        }
        val service = ControlAccessibilityService.instance ?: run {
            Log.w(TAG, "accessibility service not enabled")
            return
        }
        handler.post { dispatch(service, command) }
    }

    private fun dispatch(service: AccessibilityService, command: JSONObject) {
        when (command.optString("t")) {
            "tap" -> gesture(service, command.optDouble("x", -1.0), command.optDouble("y", -1.0), 60)
            "long" -> gesture(service, command.optDouble("x", -1.0), command.optDouble("y", -1.0), 650)
            "swipe" -> swipe(service, command)
            "scroll" -> scroll(service, command)
            "key" -> key(service, command.optString("code"))
            "text" -> appendText(service, command.optString("value"))
        }
    }

    private fun gesture(service: AccessibilityService, x: Double, y: Double, durationMs: Long) {
        if (x < 0 || y < 0) return
        val point = toPixels(service, x, y)
        val path = Path().apply { moveTo(point.x.toFloat(), point.y.toFloat()) }
        val stroke = GestureDescription.StrokeDescription(path, 0, durationMs)
        val description = GestureDescription.Builder().addStroke(stroke).build()
        service.dispatchGesture(description, null, null)
    }

    private fun swipe(service: AccessibilityService, command: JSONObject) {
        val start = toPixels(service, command.optDouble("x1", -1.0), command.optDouble("y1", -1.0))
        val end = toPixels(service, command.optDouble("x2", -1.0), command.optDouble("y2", -1.0))
        if (start.x < 0 || end.x < 0) return
        val duration = command.optLong("ms", 250L).coerceIn(50L, 2000L)
        val path = Path().apply {
            moveTo(start.x.toFloat(), start.y.toFloat())
            lineTo(end.x.toFloat(), end.y.toFloat())
        }
        val stroke = GestureDescription.StrokeDescription(path, 0, duration)
        val description = GestureDescription.Builder().addStroke(stroke).build()
        service.dispatchGesture(description, null, null)
    }

    private fun scroll(service: AccessibilityService, command: JSONObject) {
        val point = toPixels(service, command.optDouble("x", -1.0), command.optDouble("y", -1.0))
        if (point.x < 0) return
        val size = screenSize(service)
        val dy = command.optDouble("dy", 0.0).coerceIn(-1.0, 1.0)
        if (dy == 0.0) return
        val distance = (size.y * 0.45 * dy).toFloat()
        val path = Path().apply {
            moveTo(point.x.toFloat(), point.y.toFloat())
            lineTo(point.x.toFloat(), point.y + distance)
        }
        val stroke = GestureDescription.StrokeDescription(path, 0, 220)
        val description = GestureDescription.Builder().addStroke(stroke).build()
        service.dispatchGesture(description, null, null)
    }

    private fun key(service: AccessibilityService, code: String) {
        when (code) {
            "back" -> service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK)
            "home" -> service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_HOME)
            "recents" -> service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_RECENTS)
            "enter" -> enter(service)
            "delete" -> deleteLastCharacter(service)
        }
    }

    private fun enter(service: AccessibilityService) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return
        val node = service.findFocus(AccessibilityNodeInfo.FOCUS_INPUT) ?: return
        node.performAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_IME_ENTER.id)
    }

    private fun appendText(service: AccessibilityService, value: String) {
        if (value.isEmpty()) return
        val node = service.findFocus(AccessibilityNodeInfo.FOCUS_INPUT) ?: return
        val existing = node.text?.toString().orEmpty()
        setText(node, existing + value)
    }

    private fun deleteLastCharacter(service: AccessibilityService) {
        val node = service.findFocus(AccessibilityNodeInfo.FOCUS_INPUT) ?: return
        val existing = node.text?.toString().orEmpty()
        if (existing.isEmpty()) return
        setText(node, existing.dropLast(1))
    }

    private fun setText(node: AccessibilityNodeInfo, value: String) {
        val arguments = Bundle().apply {
            putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, value)
            putInt(AccessibilityNodeInfo.ACTION_ARGUMENT_SELECTION_START_INT, value.length)
            putInt(AccessibilityNodeInfo.ACTION_ARGUMENT_SELECTION_END_INT, value.length)
        }
        node.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, arguments)
    }

    private fun toPixels(service: AccessibilityService, x: Double, y: Double): Point {
        if (x < 0 || y < 0) return Point(-1, -1)
        val size = screenSize(service)
        val px = (x.coerceIn(0.0, 1.0) * size.x).toInt()
        val py = (y.coerceIn(0.0, 1.0) * size.y).toInt()
        return Point(px, py)
    }

    @Suppress("DEPRECATION")
    private fun screenSize(service: AccessibilityService): Point {
        val manager = service.getSystemService(Context.WINDOW_SERVICE) as WindowManager
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val bounds = manager.currentWindowMetrics.bounds
            Point(bounds.width(), bounds.height())
        } else {
            val metrics = service.resources.displayMetrics
            Point(metrics.widthPixels, metrics.heightPixels)
        }
    }
}
