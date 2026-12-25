package ai.ajmovie.assistant.ui

import android.content.Context
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

/**
 * Screen scaffolding shared by every page: background, app bar, cards and small widgets.
 */
object Parts {

    fun background(context: Context): GradientDrawable = GradientDrawable(
        GradientDrawable.Orientation.TOP_BOTTOM,
        intArrayOf(0xFF0B0B14.toInt(), 0xFF06060A.toInt(), 0xFF06060A.toInt())
    )

    /** Standard scrollable page with consistent gutters. */
    fun page(context: Context): LinearLayout = LinearLayout(context).apply {
        orientation = LinearLayout.VERTICAL
        setBackground(background(context))
        setPadding(Ui.dp(context, 18f), Ui.dp(context, 18f), Ui.dp(context, 18f), Ui.dp(context, 32f))
    }

    fun wrap(context: Context, content: View): ScrollView = ScrollView(context).apply {
        isFillViewport = true
        overScrollMode = View.OVER_SCROLL_NEVER
        setBackground(background(context))
        addView(content, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT))
    }

    fun appBar(
        context: Context,
        title: String,
        subtitle: String? = null,
        onBack: (() -> Unit)? = null,
        trailing: View? = null
    ): LinearLayout {
        val bar = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        if (onBack != null) {
            bar.addView(Ui.iconButton(context, "←", 38f) { onBack() })
            bar.addView(Ui.horizontalSpacer(context, 10f))
        }
        val texts = Ui.column(context)
        texts.addView(Ui.title(context, title, 23f))
        if (subtitle != null) {
            texts.addView(Ui.caption(context, subtitle))
        }
        bar.addView(texts, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        if (trailing != null) bar.addView(trailing)
        return bar
    }

    fun hero(context: Context, eyebrow: String, headline: String, body: String): LinearLayout {
        val card = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            background = Ui.gradient(0xFF241A3D.toInt(), 0xFF0E1220.toInt(), Ui.dp(context, 22f)).apply {
                setStroke(Ui.dp(context, 1f), 0x33A78BFA)
            }
            setPadding(Ui.dp(context, 18f), Ui.dp(context, 16f), Ui.dp(context, 18f), Ui.dp(context, 16f))
        }
        card.addView(Ui.text(context, eyebrow.uppercase(), 10f, Ui.BLUE, Ui.FONT_MEDIUM).apply { letterSpacing = 0.18f })
        card.addView(Ui.spacer(context, 6f))
        card.addView(Ui.title(context, headline, 24f))
        card.addView(Ui.spacer(context, 6f))
        card.addView(Ui.caption(context, body, Ui.TEXT_DIM))
        return card
    }

    fun cardTitle(context: Context, text: String, action: View? = null): LinearLayout {
        val row = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        row.addView(Ui.sectionLabel(context, text), LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        if (action != null) row.addView(action)
        return row
    }

    fun badge(context: Context, text: String, color: Int): TextView =
        Ui.text(context, text.uppercase(), 9.5f, color, Ui.FONT_MEDIUM, Gravity.CENTER).apply {
            letterSpacing = 0.1f
            setPadding(Ui.dp(context, 8f), Ui.dp(context, 4f), Ui.dp(context, 8f), Ui.dp(context, 4f))
            background = Ui.ring((color and 0x00FFFFFF) or 0x22000000, Ui.dp(context, 20f), (color and 0x66FFFFFF), Ui.dp(context, 1f))
        }

    fun bulletLine(context: Context, text: String, color: Int = Ui.TEXT_DIM): LinearLayout {
        val row = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.TOP
            setPadding(0, Ui.dp(context, 4f), 0, Ui.dp(context, 4f))
        }
        val dot = View(context).apply {
            background = Ui.rounded(Ui.PURPLE, Ui.dp(context, 3f))
            layoutParams = LinearLayout.LayoutParams(Ui.dp(context, 6f), Ui.dp(context, 6f)).apply {
                topMargin = Ui.dp(context, 6f)
            }
        }
        row.addView(dot)
        row.addView(Ui.horizontalSpacer(context, 10f))
        row.addView(Ui.caption(context, text, color), LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        return row
    }

    fun permissionRow(
        context: Context,
        title: String,
        subtitle: String,
        granted: Boolean,
        onFix: () -> Unit
    ): LinearLayout {
        val row = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, Ui.dp(context, 10f), 0, Ui.dp(context, 10f))
        }
        val dot = View(context).apply {
            background = Ui.rounded(if (granted) Ui.GREEN else Ui.AMBER, Ui.dp(context, 5f))
            layoutParams = LinearLayout.LayoutParams(Ui.dp(context, 10f), Ui.dp(context, 10f))
        }
        row.addView(dot)
        row.addView(Ui.horizontalSpacer(context, 12f))
        val texts = Ui.column(context)
        texts.addView(Ui.text(context, title, 14f, Ui.TEXT, Ui.FONT_MEDIUM))
        texts.addView(Ui.caption(context, subtitle))
        row.addView(texts, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        if (granted) {
            row.addView(Parts.badge(context, "granted", Ui.GREEN))
        } else {
            row.addView(Ui.ghostButton(context, "Grant", Ui.AMBER) { onFix() })
        }
        return row
    }

    fun keyValue(context: Context, key: String, value: String, accent: Int = Ui.BLUE): LinearLayout {
        val row = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, Ui.dp(context, 7f), 0, Ui.dp(context, 7f))
        }
        row.addView(Ui.text(context, key, 13f, Ui.TEXT_DIM), LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        row.addView(Ui.text(context, value, 13f, accent, Ui.FONT_MEDIUM, Gravity.END))
        return row
    }

    fun emptyState(context: Context, glyph: String, title: String, body: String): LinearLayout {
        val box = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(0, Ui.dp(context, 26f), 0, Ui.dp(context, 26f))
        }
        box.addView(Ui.text(context, glyph, 34f, Ui.TEXT_FAINT, Ui.FONT_BODY, Gravity.CENTER))
        box.addView(Ui.spacer(context, 10f))
        box.addView(Ui.text(context, title, 15f, Ui.TEXT, Ui.FONT_MEDIUM, Gravity.CENTER))
        box.addView(Ui.spacer(context, 4f))
        box.addView(Ui.text(context, body, 12f, Ui.TEXT_DIM, Ui.FONT_BODY, Gravity.CENTER), LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        ))
        return box
    }

    fun dividerRow(context: Context, title: String): LinearLayout {
        val row = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, Ui.dp(context, 22f), 0, Ui.dp(context, 10f))
        }
        row.addView(Ui.sectionLabel(context, title))
        return row
    }

    fun gridGap(context: Context): View = Ui.spacer(context, 10f)

    fun matteTile(context: Context, label: String, glyph: String, accent: Int, onClick: () -> Unit): LinearLayout {
        val tile = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            background = Ui.ring(0xFF12121B.toInt(), Ui.dp(context, 18f), 0x1FFFFFFF, Ui.dp(context, 1f))
            setPadding(Ui.dp(context, 14f), Ui.dp(context, 14f), Ui.dp(context, 14f), Ui.dp(context, 14f))
            isClickable = true
            setOnClickListener { onClick() }
        }
        tile.addView(Ui.text(context, glyph, 18f, accent))
        tile.addView(Ui.spacer(context, 8f))
        tile.addView(Ui.text(context, label, 13f, Ui.TEXT, Ui.FONT_MEDIUM))
        return tile
    }
}
