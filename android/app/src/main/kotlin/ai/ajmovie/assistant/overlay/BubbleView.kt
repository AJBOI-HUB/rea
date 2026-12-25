package ai.ajmovie.assistant.overlay

import ai.ajmovie.assistant.ui.Ui
import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.Shader
import android.view.View
import android.view.animation.LinearInterpolator

/**
 * The floating bubble: a glowing purple→blue orb that pulses while captions run and shows a
 * live audio ring reacting to the microphone / playback level.
 */
class BubbleView(context: Context) : View(context) {

    private val corePaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val glowPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val ringPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = Ui.dpf(context, 2f)
    }
    private val glyphPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        textSize = Ui.dpf(context, 15f)
        typeface = Ui.typeface(Ui.FONT_MEDIUM)
        textAlign = Paint.Align.CENTER
    }
    private val levelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = Ui.dpf(context, 3f)
        strokeCap = Paint.Cap.ROUND
    }

    private var pulse = 0f
    private var active = false
    private var level = 0f
    private var animator: ValueAnimator? = null

    init {
        isClickable = true
        setLayerType(LAYER_TYPE_HARDWARE, null)
    }

    fun setActive(value: Boolean) {
        if (active == value) return
        active = value
        if (value) startPulse() else stopPulse()
        invalidate()
    }

    fun setLevel(value: Float) {
        level = value.coerceIn(0f, 1f)
        if (active) invalidate()
    }

    private fun startPulse() {
        stopPulse()
        animator = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = 2200
            repeatCount = ValueAnimator.INFINITE
            interpolator = LinearInterpolator()
            addUpdateListener {
                pulse = it.animatedValue as Float
                invalidate()
            }
            start()
        }
    }

    private fun stopPulse() {
        animator?.cancel()
        animator = null
        pulse = 0f
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val cx = width / 2f
        val cy = height / 2f
        val radius = minOf(cx, cy) * 0.66f

        // outer glow
        glowPaint.shader = RadialGradient(
            cx, cy, radius * 1.75f,
            intArrayOf(Color.argb(120, 139, 92, 246), Color.argb(40, 34, 211, 238), Color.TRANSPARENT),
            floatArrayOf(0.25f, 0.62f, 1f),
            Shader.TileMode.CLAMP
        )
        canvas.drawCircle(cx, cy, radius * 1.75f, glowPaint)

        // pulsing rings while running
        if (active) {
            for (i in 0..1) {
                val phase = (pulse + i * 0.5f) % 1f
                ringPaint.color = Color.argb((110 * (1f - phase)).toInt(), 34, 211, 238)
                canvas.drawCircle(cx, cy, radius * (1f + phase * 0.55f), ringPaint)
            }
        }

        // core orb
        corePaint.shader = LinearGradient(
            cx - radius, cy - radius, cx + radius, cy + radius,
            intArrayOf(0xFF9F6BFF.toInt(), 0xFF6D3BF5.toInt(), 0xFF22D3EE.toInt()),
            null, Shader.TileMode.CLAMP
        )
        canvas.drawCircle(cx, cy, radius, corePaint)
        corePaint.shader = null

        // audio level arc
        if (active) {
            levelPaint.color = Color.argb(230, 255, 255, 255)
            val sweep = 60f + level * 260f
            canvas.drawArc(
                cx - radius * 0.82f, cy - radius * 0.82f,
                cx + radius * 0.82f, cy + radius * 0.82f,
                -90f, sweep, false, levelPaint
            )
        }

        // glyph: play when idle, pause bars when capturing
        if (active) {
            val barW = radius * 0.18f
            val barH = radius * 0.62f
            canvas.drawRoundRect(cx - radius * 0.30f, cy - barH / 2, cx - radius * 0.30f + barW, cy + barH / 2, barW / 2, barW / 2, glyphPaint.apply { style = Paint.Style.FILL; color = Color.WHITE })
            canvas.drawRoundRect(cx + radius * 0.12f, cy - barH / 2, cx + radius * 0.12f + barW, cy + barH / 2, barW / 2, barW / 2, glyphPaint)
        } else {
            val path = android.graphics.Path()
            path.moveTo(cx - radius * 0.22f, cy - radius * 0.34f)
            path.lineTo(cx + radius * 0.36f, cy)
            path.lineTo(cx - radius * 0.22f, cy + radius * 0.34f)
            path.close()
            glyphPaint.style = Paint.Style.FILL
            glyphPaint.color = Color.WHITE
            canvas.drawPath(path, glyphPaint)
        }
    }

    override fun onDetachedFromWindow() {
        stopPulse()
        super.onDetachedFromWindow()
    }
}
