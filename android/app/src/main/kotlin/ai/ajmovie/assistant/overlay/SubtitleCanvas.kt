package ai.ajmovie.assistant.overlay

import ai.ajmovie.assistant.core.SubtitleCue
import ai.ajmovie.assistant.core.SubtitleMode
import ai.ajmovie.assistant.core.SubtitleStyle
import ai.ajmovie.assistant.core.TextPolish
import ai.ajmovie.assistant.ui.Ui
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.text.Layout
import android.text.SpannableString
import android.text.Spanned
import android.text.StaticLayout
import android.text.TextDirectionHeuristics
import android.text.TextPaint
import android.text.style.ForegroundColorSpan
import android.text.style.RelativeSizeSpan
import android.text.style.StyleSpan
import android.view.View

/**
 * Renders captions the way a film subtitle should look: real outline + drop shadow so the
 * text survives both blown-out highlights and pitch-black scenes.
 *
 * Drawing two passes (stroke then fill) with [StaticLayout] gives us outline text with full
 * Unicode/bidi/wrapping support and zero bitmap assets.
 */
class SubtitleCanvas(context: Context) : View(context) {

    private var style: SubtitleStyle = SubtitleStyle()
    private var body: SpannableString = SpannableString("")
    private var lastKey: String = "\u0000"
    private var lastStyleKey: Int = 0
    private var fillLayout: StaticLayout? = null
    private var outlineLayout: StaticLayout? = null

    private val fillPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { isSubpixelText = true }
    private val outlinePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
        isSubpixelText = true
        style = Paint.Style.STROKE
    }
    private val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val bgRect = RectF()

    var onTap: (() -> Unit)? = null

    init {
        setLayerType(LAYER_TYPE_HARDWARE, null)
        isClickable = true
    }

    fun applyStyle(newStyle: SubtitleStyle) {
        val key = newStyle.hashCode()
        if (key == lastStyleKey && body.isNotEmpty()) {
            style = newStyle
            return
        }
        lastStyleKey = key
        style = newStyle
        rebuild()
    }

    fun setCue(cue: SubtitleCue?, partial: String? = null) {
        val key = (cue?.id ?: 0L).toString() + "|" + (cue?.text ?: "") + "|" + (cue?.translation ?: "") +
            "|" + (partial ?: "")
        if (key == lastKey) return
        lastKey = key
        val text = buildText(cue, partial)
        body = text
        rebuild()
    }

    fun clear() {
        if (body.isEmpty()) return
        lastKey = "\u0000"
        body = SpannableString("")
        rebuild()
    }

    private fun buildText(cue: SubtitleCue?, partial: String?): SpannableString {
        val original = cue?.text ?: partial ?: ""
        val translation = cue?.translation
        val showOriginal = style.mode != SubtitleMode.TRANSLATED || translation.isNullOrBlank()
        val showTranslation = style.mode != SubtitleMode.ORIGINAL && !translation.isNullOrBlank()

        val sb = StringBuilder()
        if (showOriginal && original.isNotBlank()) sb.append(original.trim())
        // Uppercasing is only meaningful for scripts that have letter case; Arabic, Hebrew and
        // CJK captions keep their original casing (see TextPolish.hasLetterCase).
        val upperCase = style.uppercaseTranslation && TextPolish.hasLetterCase(translation ?: "")
        val rendered = if (upperCase) translation!!.uppercase() else translation
        if (showTranslation && rendered != null) {
            if (sb.isNotEmpty()) sb.append('\n')
            sb.append(rendered)
        }
        val span = SpannableString(sb.toString())
        if (showTranslation && rendered != null) {
            val start = span.length - rendered.length
            span.setSpan(ForegroundColorSpan(style.translationColor), start, span.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            span.setSpan(RelativeSizeSpan(0.86f), start, span.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            span.setSpan(StyleSpan(Typeface.ITALIC), start, span.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
        }
        return span
    }

    private fun rebuild() {
        val density = resources.displayMetrics.scaledDensity
        val textSizePx = style.fontSizeSp * density
        val typeface = Ui.typeface(style.fontFamily)

        fillPaint.typeface = typeface
        fillPaint.textSize = textSizePx
        fillPaint.color = style.textColor
        fillPaint.style = Paint.Style.FILL
        fillPaint.isAntiAlias = true
        if (style.shadowEnabled) {
            fillPaint.setShadowLayer(textSizePx * 0.22f, 0f, textSizePx * 0.09f, 0xCC000000.toInt())
        } else {
            fillPaint.clearShadowLayer()
        }

        outlinePaint.typeface = typeface
        outlinePaint.textSize = textSizePx
        outlinePaint.color = style.outlineColor
        outlinePaint.strokeWidth = style.outlineWidth * density
        outlinePaint.strokeJoin = Paint.Join.ROUND
        outlinePaint.strokeCap = Paint.Cap.ROUND

        val width = if (width > 0) width - paddingLeft - paddingRight else resources.displayMetrics.widthPixels - Ui.dp(context, 32f)
        val alignment = when (style.textAlign) {
            0 -> Layout.Alignment.ALIGN_NORMAL
            2 -> Layout.Alignment.ALIGN_OPPOSITE
            else -> Layout.Alignment.ALIGN_CENTER
        }
        val maxLines = style.maxLines.coerceIn(1, 6)
        val layoutWidth = maxOf(width, 1)

        fillLayout = if (body.isEmpty()) null else buildLayout(body, fillPaint, layoutWidth, alignment, maxLines)
        outlineLayout = if (body.isEmpty() || !style.outlineEnabled) null
        else buildLayout(body, outlinePaint, layoutWidth, alignment, maxLines)

        requestLayout()
        invalidate()
    }

    private fun buildLayout(
        text: CharSequence,
        paint: TextPaint,
        width: Int,
        alignment: Layout.Alignment,
        maxLines: Int
    ): StaticLayout = StaticLayout.Builder.obtain(text, 0, text.length, paint, width)
        .setAlignment(alignment)
        // FIRST_STRONG lets Arabic/Hebrew paragraphs lay out right-to-left automatically while
        // Latin ones stay left-to-right (real bidi, no manual direction switching).
        .setTextDirection(TextDirectionHeuristics.FIRSTSTRONG_LTR)
        .setIncludePad(false)
        .setLineSpacing(0f, 1.06f)
        .setMaxLines(maxLines)
        .setEllipsize(null)
        .build()

    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        val width = MeasureSpec.getSize(widthMeasureSpec)
        val innerWidth = width - paddingLeft - paddingRight
        if (innerWidth > 0 && body.isNotEmpty()) {
            val alignment = when (style.textAlign) {
                0 -> Layout.Alignment.ALIGN_NORMAL
                2 -> Layout.Alignment.ALIGN_OPPOSITE
                else -> Layout.Alignment.ALIGN_CENTER
            }
            fillLayout = buildLayout(body, fillPaint, innerWidth, alignment, style.maxLines.coerceIn(1, 6))
            outlineLayout = if (!style.outlineEnabled) null
            else buildLayout(body, outlinePaint, innerWidth, alignment, style.maxLines.coerceIn(1, 6))
        }
        val textHeight = fillLayout?.height ?: 0
        val verticalPadding = Ui.dp(context, if (textHeight > 0) style.paddingDp else 0f)
        val total = textHeight + verticalPadding * 2
        setMeasuredDimension(width, total.coerceAtLeast(0))
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val fill = fillLayout ?: return
        val padV = Ui.dp(context, style.paddingDp)
        val radius = Ui.dpf(context, style.cornerRadiusDp)

        if (style.backgroundAlpha > 0 && body.isNotEmpty()) {
            val alpha = (style.backgroundAlpha * Color.alpha(style.backgroundColor) / 255f).toInt()
            bgPaint.color = Color.argb(
                alpha.coerceIn(0, 255),
                Color.red(style.backgroundColor),
                Color.green(style.backgroundColor),
                Color.blue(style.backgroundColor)
            )
            bgRect.set(
                paddingLeft.toFloat(),
                (padV * 0.35f),
                (width - paddingRight).toFloat(),
                (padV * 1.65f + fill.height)
            )
            canvas.drawRoundRect(bgRect, radius, radius, bgPaint)
        }

        canvas.save()
        canvas.translate(paddingLeft.toFloat(), padV.toFloat())
        outlineLayout?.draw(canvas)
        fill.draw(canvas)
        canvas.restore()
    }

    override fun onTouchEvent(event: android.view.MotionEvent): Boolean {
        if (event.action == android.view.MotionEvent.ACTION_UP) {
            onTap?.invoke()
            return true
        }
        return true
    }
}
