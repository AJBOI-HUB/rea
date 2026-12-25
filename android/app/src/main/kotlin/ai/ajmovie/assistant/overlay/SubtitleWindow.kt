package ai.ajmovie.assistant.overlay

import ai.ajmovie.assistant.core.ALog
import ai.ajmovie.assistant.core.Prefs
import ai.ajmovie.assistant.core.SubtitleAnchor
import ai.ajmovie.assistant.core.SubtitleCue
import ai.ajmovie.assistant.core.SubtitleStyle
import ai.ajmovie.assistant.ui.Ui
import android.content.Context
import android.graphics.PixelFormat
import android.os.Build
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager

/**
 * The caption layer itself: one overlay window above every app, click-through by default so
 * the movie's own controls keep working, and temporarily draggable when the user repositions
 * it from the panel.
 */
class SubtitleWindow(private val context: Context) {

    private val windowManager = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    val view = SubtitleCanvas(context)

    private var style: SubtitleStyle = Prefs.style
    private var attached = false
    private var visible = true
    private var editable = false
    private var manualOffsetPx = 0

    var onTap: (() -> Unit)? = null

    private val params = WindowManager.LayoutParams(
        WindowManager.LayoutParams.MATCH_PARENT,
        WindowManager.LayoutParams.WRAP_CONTENT,
        overlayType(),
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
            WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
            WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
        PixelFormat.TRANSLUCENT
    ).apply {
        gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
        x = 0
        y = 0
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
        }
    }

    private fun overlayType(): Int =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        else
            @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_SYSTEM_ALERT

    init {
        view.applyStyle(style)
        view.onTap = { onTap?.invoke() }
        view.addOnLayoutChangeListener(object : View.OnLayoutChangeListener {
            override fun onLayoutChange(
                v: View, left: Int, top: Int, right: Int, bottom: Int,
                oldLeft: Int, oldTop: Int, oldRight: Int, oldBottom: Int
            ) {
                if (bottom - top != oldBottom - oldTop) requestReposition()
            }
        })
        view.setOnTouchListener { _, event -> handleDrag(event) }
    }

    fun attach() {
        if (attached) return
        runCatching {
            windowManager.addView(view, params)
            attached = true
            requestReposition()
            ALog.d("SubtitleWindow", "attached")
        }.onFailure { ALog.e("SubtitleWindow", "addView failed", it) }
    }

    fun detach() {
        if (!attached) return
        runCatching { windowManager.removeView(view) }
        attached = false
        ALog.d("SubtitleWindow", "detached")
    }

    fun setStyle(newStyle: SubtitleStyle) {
        style = newStyle
        view.applyStyle(newStyle)
        requestReposition()
    }

    fun showCue(cue: SubtitleCue?, partial: String? = null) {
        view.setCue(cue, partial)
        if (!visible) setVisible(true)
    }

    fun clear() {
        view.clear()
    }

    fun setVisible(value: Boolean) {
        visible = value
        if (value) attach() else detach()
    }

    fun isVisible(): Boolean = visible && attached

    /** Makes the caption layer touchable so the user can drag it into place. */
    fun setEditable(value: Boolean) {
        editable = value
        params.flags = if (value) {
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS
        } else {
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS
        }
        view.alpha = if (value) 1f else view.alpha
        if (attached) runCatching { windowManager.updateViewLayout(view, params) }
    }

    fun requestReposition() {
        if (!attached) return
        val metrics = context.resources.displayMetrics
        val screenH = metrics.heightPixels
        val viewH = view.height.takeIf { it > 0 } ?: Ui.dp(context, 60f)
        val edgeOffset = Ui.dp(context, 84f) + manualOffsetPx + Prefs.subtitleOffsetY
        val anchorFraction = (style.offsetPercent * screenH).toInt()
        params.y = when (style.anchor) {
            SubtitleAnchor.TOP -> maxOf(anchorFraction, Ui.dp(context, 40f)) + manualOffsetPx + Prefs.subtitleOffsetY
            SubtitleAnchor.MIDDLE -> ((screenH - viewH) / 2) + manualOffsetPx + Prefs.subtitleOffsetY
            SubtitleAnchor.BOTTOM -> maxOf(edgeOffset, screenH - viewH - anchorFraction)
        }
        runCatching { windowManager.updateViewLayout(view, params) }
    }

    private var dragStartY = 0f
    private var dragStartParamY = 0

    private fun handleDrag(event: MotionEvent): Boolean {
        if (!editable) return false
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                dragStartY = event.rawY
                dragStartParamY = params.y
                return true
            }
            MotionEvent.ACTION_MOVE -> {
                val dy = (event.rawY - dragStartY).toInt()
                params.y = dragStartParamY + dy
                runCatching { windowManager.updateViewLayout(view, params) }
                return true
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                manualOffsetPx = params.y - computedBaseY()
                Prefs.subtitleOffsetY = manualOffsetPx
                return true
            }
        }
        return false
    }

    private fun computedBaseY(): Int {
        val screenH = context.resources.displayMetrics.heightPixels
        val viewH = view.height.takeIf { it > 0 } ?: Ui.dp(context, 60f)
        val anchorFraction = (style.offsetPercent * screenH).toInt()
        return when (style.anchor) {
            SubtitleAnchor.TOP -> maxOf(anchorFraction, Ui.dp(context, 40f))
            SubtitleAnchor.MIDDLE -> (screenH - viewH) / 2
            SubtitleAnchor.BOTTOM -> maxOf(Ui.dp(context, 84f), screenH - viewH - anchorFraction)
        }
    }

    fun reloadOffset() {
        manualOffsetPx = Prefs.subtitleOffsetY
        requestReposition()
    }
}
