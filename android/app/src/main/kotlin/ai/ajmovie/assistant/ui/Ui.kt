package ai.ajmovie.assistant.ui

import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.content.res.ColorStateList
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.SeekBar
import android.widget.Switch
import android.widget.TextView
import android.widget.Toast
import kotlin.math.roundToInt

/**
 * Tiny hand-rolled design system.
 *
 * No AppCompat/Material dependency: every component is a styled framework view, so the APK
 * stays small and the whole look is defined in one file. Dark cinematic palette, purple →
 * electric-blue accents, rounded charcoal surfaces, generous letter spacing.
 */
object Ui {

    // ---------------------------------------------------------------- palette
    val BG = 0xFF06060A.toInt()
    val BG_ELEVATED = 0xFF101018.toInt()
    val CHARCOAL = 0xFF16161F.toInt()
    val SURFACE = 0xFF1C1C27.toInt()
    val SURFACE_HI = 0xFF242433.toInt()
    const val STROKE = 0x22FFFFFF
    val TEXT = 0xFFF2F3F8.toInt()
    val TEXT_DIM = 0xFF9BA0B4.toInt()
    val TEXT_FAINT = 0xFF6B7086.toInt()
    val PURPLE = 0xFF8B5CF6.toInt()
    val PURPLE_DEEP = 0xFF5B21B6.toInt()
    val BLUE = 0xFF22D3EE.toInt()
    val BLUE_DEEP = 0xFF0EA5E9.toInt()
    val GREEN = 0xFF34D399.toInt()
    val AMBER = 0xFFFBBF24.toInt()
    val RED = 0xFFF87171.toInt()

    const val FONT_DISPLAY = "sans-serif-light"
    const val FONT_BODY = "sans-serif"
    const val FONT_MEDIUM = "sans-serif-medium"
    const val FONT_MONO = "monospace"
    const val FONT_CONDENSED = "sans-serif-condensed"
    const val FONT_SERIF = "serif"

    fun dp(context: Context, value: Float): Int =
        (value * context.resources.displayMetrics.density).roundToInt()

    fun dpf(context: Context, value: Float): Float = value * context.resources.displayMetrics.density

    fun typeface(name: String): Typeface = runCatching { Typeface.create(name, Typeface.NORMAL) }
        .getOrDefault(Typeface.DEFAULT)

    // ----------------------------------------------------------------- shapes
    fun rounded(color: Int, radiusPx: Int, strokeColor: Int? = null, strokeWidthPx: Int = 0): GradientDrawable =
        GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            setColor(color)
            cornerRadius = radiusPx.toFloat()
            if (strokeColor != null && strokeWidthPx > 0) setStroke(strokeWidthPx, strokeColor)
        }

    fun gradient(
        startColor: Int,
        endColor: Int,
        radiusPx: Int,
        angle: GradientDrawable.Orientation = GradientDrawable.Orientation.TL_BR
    ): GradientDrawable = GradientDrawable(angle, intArrayOf(startColor, endColor)).apply {
        shape = GradientDrawable.RECTANGLE
        cornerRadius = radiusPx.toFloat()
    }

    fun ring(color: Int, radiusPx: Int, strokeColor: Int, strokeWidthPx: Int): GradientDrawable =
        GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            setColor(color)
            cornerRadius = radiusPx.toFloat()
            setStroke(strokeWidthPx, strokeColor)
        }

    fun ripple(content: android.graphics.drawable.Drawable, color: Int): RippleDrawable =
        RippleDrawable(ColorStateList.valueOf(color), content, null)

    // ------------------------------------------------------------------ text
    fun text(
        context: Context,
        value: CharSequence,
        sizeSp: Float = 14f,
        color: Int = TEXT,
        font: String = FONT_BODY,
        gravity: Int = Gravity.START
    ): TextView = TextView(context).apply {
        text = value
        textSize = sizeSp
        setTextColor(color)
        typeface = typeface(font)
        this.gravity = gravity
        setLineSpacing(0f, 1.12f)
        includeFontPadding = false
    }

    fun title(context: Context, value: CharSequence, size: Float = 22f): TextView =
        text(context, value, size, TEXT, FONT_DISPLAY).apply { letterSpacing = 0.01f }

    fun sectionLabel(context: Context, value: CharSequence): TextView =
        text(context, value.toString().uppercase(), 10.5f, TEXT_FAINT, FONT_MEDIUM).apply {
            letterSpacing = 0.16f
        }

    fun caption(context: Context, value: CharSequence, color: Int = TEXT_DIM): TextView =
        text(context, value, 12f, color, FONT_BODY)

    // -------------------------------------------------------------- containers
    fun column(context: Context, paddingDp: Float = 0f): LinearLayout =
        LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            if (paddingDp > 0f) setPadding(dp(context, paddingDp), dp(context, paddingDp), dp(context, paddingDp), dp(context, paddingDp))
        }

    fun row(context: Context, gapDp: Float = 8f): LinearLayout =
        LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            if (gapDp > 0f) {
                val g = dp(context, gapDp)
                setPadding(0, 0, 0, 0)
                this.layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
                setShowDividers(LinearLayout.SHOW_DIVIDER_MIDDLE)
                dividerDrawable = object : android.graphics.drawable.ColorDrawable(Color.TRANSPARENT) {}
                dividerPadding = g / 2
            }
        }

    fun card(context: Context, radiusDp: Float = 18f, color: Int = CHARCOAL): LinearLayout =
        LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            background = rounded(color, dp(context, radiusDp), STROKE, dp(context, 1f))
            setPadding(dp(context, 16f), dp(context, 14f), dp(context, 16f), dp(context, 14f))
        }

    fun spacer(context: Context, dp: Float): View = View(context).apply {
        layoutParams = LinearLayout.LayoutParams(1, this@Ui.dp(context, dp))
    }

    fun horizontalSpacer(context: Context, dp: Float): View = View(context).apply {
        layoutParams = LinearLayout.LayoutParams(this@Ui.dp(context, dp), 1)
    }

    fun divider(context: Context, alpha: Int = 0x1A): View = View(context).apply {
        setBackgroundColor(Color.argb(alpha, 255, 255, 255))
        layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 1).apply {
            topMargin = this@Ui.dp(context, 10f)
            bottomMargin = this@Ui.dp(context, 10f)
        }
    }

    fun scroll(context: Context, content: View): ScrollView = ScrollView(context).apply {
        isFillViewport = false
        overScrollMode = View.OVER_SCROLL_NEVER
        addView(content, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT))
    }

    fun hScroll(context: Context, content: View): HorizontalScrollView = HorizontalScrollView(context).apply {
        isHorizontalScrollBarEnabled = false
        overScrollMode = View.OVER_SCROLL_NEVER
        addView(content, ViewGroup.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT))
    }

    // ---------------------------------------------------------------- buttons
    fun pill(
        context: Context,
        label: CharSequence,
        primary: Boolean = true,
        accentStart: Int = PURPLE,
        accentEnd: Int = BLUE,
        onClick: () -> Unit
    ): TextView {
        val tv = text(
            context, label, 14f,
            if (primary) Color.WHITE else TEXT,
            FONT_MEDIUM, Gravity.CENTER
        )
        tv.setPadding(dp(context, 20f), dp(context, 13f), dp(context, 20f), dp(context, 13f))
        val bg = if (primary) gradient(accentStart, accentEnd, dp(context, 30f))
        else rounded(SURFACE_HI, dp(context, 30f), STROKE, dp(context, 1f))
        tv.background = ripple(bg, if (primary) 0x55FFFFFF else 0x33FFFFFF)
        tv.isClickable = true
        tv.isFocusable = true
        tv.setOnClickListener { onClick() }
        return tv
    }

    fun ghostButton(context: Context, label: CharSequence, accent: Int = PURPLE, onClick: () -> Unit): TextView {
        val tv = text(context, label, 13f, accent, FONT_MEDIUM, Gravity.CENTER)
        tv.setPadding(dp(context, 14f), dp(context, 9f), dp(context, 14f), dp(context, 9f))
        tv.background = ripple(ring(0x14FFFFFF, dp(context, 22f), accent and 0x66FFFFFF, dp(context, 1f)), accent and 0x33FFFFFF)
        tv.isClickable = true
        tv.setOnClickListener { onClick() }
        return tv
    }

    fun iconButton(context: Context, glyph: String, sizeDp: Float = 38f, onClick: () -> Unit): TextView {
        val tv = text(context, glyph, 16f, TEXT, FONT_BODY, Gravity.CENTER)
        tv.background = ripple(rounded(0x1AFFFFFF, dp(context, sizeDp / 2f), STROKE, dp(context, 1f)), 0x33FFFFFF)
        tv.isClickable = true
        tv.setOnClickListener { onClick() }
        tv.layoutParams = LinearLayout.LayoutParams(dp(context, sizeDp), dp(context, sizeDp))
        return tv
    }

    // ------------------------------------------------------------------- rows
    fun settingRow(
        context: Context,
        title: CharSequence,
        subtitle: CharSequence? = null,
        valueText: CharSequence? = null,
        accent: Int = PURPLE,
        onClick: (() -> Unit)? = null
    ): LinearLayout {
        val row = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, dp(context, 11f), 0, dp(context, 11f))
        }
        val left = column(context)
        left.addView(text(context, title, 14f, TEXT, FONT_MEDIUM))
        if (subtitle != null) left.addView(caption(context, subtitle))
        row.addView(left, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        if (valueText != null) {
            row.addView(text(context, valueText, 13f, accent, FONT_MEDIUM, Gravity.END))
        }
        if (onClick != null) {
            row.isClickable = true
            row.background = ripple(rounded(0x00000000, dp(context, 12f)), 0x1AFFFFFF)
            row.setOnClickListener { onClick() }
        }
        return row
    }

    fun switchRow(
        context: Context,
        title: CharSequence,
        subtitle: CharSequence? = null,
        checked: Boolean,
        onChange: (Boolean) -> Unit
    ): LinearLayout {
        val row = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, dp(context, 8f), 0, dp(context, 8f))
        }
        val left = column(context)
        left.addView(text(context, title, 14f, TEXT, FONT_MEDIUM))
        if (subtitle != null) left.addView(caption(context, subtitle))
        row.addView(left, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        val sw = Switch(context).apply {
            tag = "switch"
            isChecked = checked
            thumbTintList = ColorStateList(
                arrayOf(intArrayOf(android.R.attr.state_checked), intArrayOf()),
                intArrayOf(PURPLE, 0xFFB9BECD.toInt())
            )
            trackTintList = ColorStateList(
                arrayOf(intArrayOf(android.R.attr.state_checked), intArrayOf()),
                intArrayOf(PURPLE_DEEP, 0xFF3A3A48.toInt())
            )
            setOnCheckedChangeListener { _, value -> onChange(value) }
        }
        row.addView(sw)
        return row
    }

    fun segmented(
        context: Context,
        options: List<String>,
        selectedIndex: Int,
        onSelect: (Int) -> Unit
    ): LinearLayout {
        val holder = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            background = rounded(0xFF111119.toInt(), dp(context, 14f), STROKE, dp(context, 1f))
            setPadding(dp(context, 4f), dp(context, 4f), dp(context, 4f), dp(context, 4f))
        }
        options.forEachIndexed { index, label ->
            val selected = index == selectedIndex
            val cell = text(
                context, label, 12.5f,
                if (selected) Color.WHITE else TEXT_DIM,
                if (selected) FONT_MEDIUM else FONT_BODY,
                Gravity.CENTER
            )
            cell.setPadding(dp(context, 10f), dp(context, 9f), dp(context, 10f), dp(context, 9f))
            cell.background = if (selected)
                ripple(gradient(PURPLE_DEEP, BLUE_DEEP, dp(context, 11f)), 0x44FFFFFF)
            else ripple(rounded(0x00000000, dp(context, 11f)), 0x22FFFFFF)
            cell.isClickable = true
            cell.setOnClickListener { onSelect(index) }
            val lp = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            if (index > 0) lp.leftMargin = dp(context, 4f)
            holder.addView(cell, lp)
        }
        return holder
    }

    fun chip(
        context: Context,
        label: CharSequence,
        active: Boolean = false,
        accent: Int = PURPLE,
        onClick: () -> Unit
    ): TextView {
        val tv = text(
            context, label, 12f,
            if (active) Color.WHITE else TEXT_DIM,
            if (active) FONT_MEDIUM else FONT_BODY, Gravity.CENTER
        )
        tv.setPadding(dp(context, 13f), dp(context, 8f), dp(context, 13f), dp(context, 8f))
        tv.background = if (active) ripple(gradient(accent, BLUE_DEEP, dp(context, 20f)), 0x44FFFFFF)
        else ripple(ring(0x14FFFFFF, dp(context, 20f), STROKE, dp(context, 1f)), 0x22FFFFFF)
        tv.isClickable = true
        tv.setOnClickListener { onClick() }
        return tv
    }

    fun slider(
        context: Context,
        value: Float,
        min: Float,
        max: Float,
        onChanged: (Float) -> Unit
    ): SeekBar {
        val bar = SeekBar(context)
        bar.max = 1000
        bar.progress = (((value - min) / (max - min)) * 1000).roundToInt().coerceIn(0, 1000)
        bar.progressTintList = ColorStateList.valueOf(PURPLE)
        bar.progressBackgroundTintList = ColorStateList.valueOf(0xFF2A2A38.toInt())
        bar.thumbTintList = ColorStateList.valueOf(BLUE)
        bar.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
            override fun onProgressChanged(seekBar: SeekBar?, progress: Int, fromUser: Boolean) {
                if (fromUser) onChanged(min + (max - min) * progress / 1000f)
            }
            override fun onStartTrackingTouch(seekBar: SeekBar?) {}
            override fun onStopTrackingTouch(seekBar: SeekBar?) {}
        })
        return bar
    }

    fun input(
        context: Context,
        hint: CharSequence,
        value: String = "",
        multiline: Boolean = false,
        password: Boolean = false
    ): EditText = EditText(context).apply {
        this.hint = hint
        setText(value)
        textSize = 14f
        setTextColor(TEXT)
        setHintTextColor(TEXT_FAINT)
        background = rounded(0xFF111119.toInt(), dp(context, 12f), STROKE, dp(context, 1f))
        setPadding(dp(context, 14f), dp(context, 12f), dp(context, 14f), dp(context, 12f))
        if (multiline) {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE
            minLines = 2
        } else {
            inputType = InputType.TYPE_CLASS_TEXT
            maxLines = 1
        }
        if (password) inputType = inputType or InputType.TYPE_TEXT_VARIATION_PASSWORD
    }

    fun toast(context: Context, message: CharSequence) {
        Toast.makeText(context, message, Toast.LENGTH_SHORT).show()
    }

    fun statusDot(color: Int, sizeDp: Float = 8f, context: Context): View = View(context).apply {
        background = rounded(color, dp(context, sizeDp))
        layoutParams = LinearLayout.LayoutParams(dp(context, sizeDp), dp(context, sizeDp))
    }

    fun bullet(context: Context, color: Int = PURPLE, sizeDp: Float = 6f): View = View(context).apply {
        background = rounded(color, dp(context, sizeDp / 2f))
        layoutParams = LinearLayout.LayoutParams(dp(context, sizeDp), dp(context, sizeDp))
    }


    /** Wrapping container used for chip lists (no RecyclerView dependency). */
    class FlowLayout(context: Context) : ViewGroup(context) {
        var horizontalGap = dp(context, 8f)
        var verticalGap = dp(context, 8f)

        override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
            val width = MeasureSpec.getSize(widthMeasureSpec)
            var rowWidth = 0
            var rowHeight = 0
            var totalHeight = 0
            for (i in 0 until childCount) {
                val child = getChildAt(i)
                if (child.visibility == View.GONE) continue
                measureChild(child, MeasureSpec.makeMeasureSpec(width, MeasureSpec.AT_MOST), heightMeasureSpec)
                val childWidth = child.measuredWidth
                val childHeight = child.measuredHeight
                if (rowWidth + childWidth + (if (rowWidth > 0) horizontalGap else 0) > width) {
                    totalHeight += rowHeight + verticalGap
                    rowWidth = childWidth
                    rowHeight = childHeight
                } else {
                    rowWidth += childWidth + (if (rowWidth > 0) horizontalGap else 0)
                    rowHeight = maxOf(rowHeight, childHeight)
                }
            }
            totalHeight += rowHeight
            setMeasuredDimension(width, totalHeight)
        }

        override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
            val width = r - l
            var x = 0
            var y = 0
            var rowHeight = 0
            for (i in 0 until childCount) {
                val child = getChildAt(i)
                if (child.visibility == View.GONE) continue
                val cw = child.measuredWidth
                val ch = child.measuredHeight
                if (x + cw > width && x > 0) {
                    x = 0
                    y += rowHeight + verticalGap
                    rowHeight = 0
                }
                child.layout(x, y, x + cw, y + ch)
                x += cw + horizontalGap
                rowHeight = maxOf(rowHeight, ch)
            }
        }
    }

    /** Simple animated level meter (thin bars). */
    class LevelMeter(context: Context) : View(context) {
        private var level = 0f
        private val bars = 18
        private val paint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG)
        fun setLevel(value: Float) {
            level = value.coerceIn(0f, 1f)
            invalidate()
        }

        override fun onDraw(canvas: android.graphics.Canvas) {
            super.onDraw(canvas)
            val w = width.toFloat()
            val h = height.toFloat()
            if (w <= 0 || h <= 0) return
            val gap = w / bars * 0.35f
            val barW = (w / bars) - gap
            val active = (level * bars).roundToInt()
            for (i in 0 until bars) {
                val x = i * (barW + gap)
                val fraction = i.toFloat() / bars
                val barH = h * (0.32f + 0.68f * fraction)
                paint.color = if (i <= active) lerpColor(PURPLE, BLUE, fraction) else 0xFF262634.toInt()
                val top = h - barH
                canvas.drawRoundRect(x, top, x + barW, h, barW / 2f, barW / 2f, paint)
            }
        }

        private fun lerpColor(a: Int, b: Int, t: Float): Int {
            val ar = (a shr 16) and 0xFF; val ag = (a shr 8) and 0xFF; val ab = a and 0xFF
            val br = (b shr 16) and 0xFF; val bg = (b shr 8) and 0xFF; val bb = b and 0xFF
            val r = (ar + (br - ar) * t).toInt()
            val g = (ag + (bg - ag) * t).toInt()
            val bl = (ab + (bb - ab) * t).toInt()
            return Color.rgb(r, g, bl)
        }
    }
}
