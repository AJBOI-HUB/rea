package ai.ajmovie.assistant.ui

import ai.ajmovie.assistant.ai.Dictionary
import ai.ajmovie.assistant.ai.TranslationService
import ai.ajmovie.assistant.core.LanguageCatalog
import ai.ajmovie.assistant.core.Prefs
import ai.ajmovie.assistant.core.SecureStore
import android.app.Activity
import android.graphics.Typeface
import android.text.SpannableString
import android.text.Spanned
import android.text.TextPaint
import android.text.method.LinkMovementMethod
import android.text.style.ClickableSpan
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import java.util.concurrent.Executors

/**
 * Tap-a-word: renders text with clickable words and shows a definition + translation sheet.
 *
 * Works offline too — the bundled glossary answers immediately, and the online dictionary +
 * translator enrich it when a network is reachable.
 */
object WordLookup {

    private val executor = Executors.newSingleThreadExecutor { r ->
        Thread(r, "aj-wordlookup").apply { isDaemon = true }
    }

    fun makeClickable(context: android.content.Context, text: String, onWord: (String) -> Unit): TextView {
        val span = SpannableString(text)
        val regex = Regex("[\\p{L}\\p{M}'’-]{2,}")
        regex.findAll(text).forEach { match ->
            span.setSpan(object : ClickableSpan() {
                override fun onClick(widget: View) = onWord(match.value)
                override fun updateDrawState(ds: TextPaint) {
                    ds.color = Ui.TEXT
                    ds.isUnderlineText = false
                }
            }, match.range.first, match.range.last + 1, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
        }
        return Ui.text(context, span, 13.5f, Ui.TEXT).apply {
            movementMethod = LinkMovementMethod.getInstance()
            highlightColor = 0x338B5CF6
        }
    }

    fun showDefinition(activity: Activity, word: String) {
        val clean = word.trim().trim('.', ',', '!', '?', ';', ':', '"', '\'')
        if (clean.length < 2) return
        val target = Prefs.targetLang
        val panel = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(Ui.dp(activity, 20f), Ui.dp(activity, 16f), Ui.dp(activity, 20f), Ui.dp(activity, 16f))
            setBackgroundColor(Ui.CHARCOAL)
        }
        panel.addView(Ui.text(activity, clean, 22f, Ui.TEXT, Ui.FONT_DISPLAY))
        panel.addView(Ui.spacer(activity, 6f))
        val body = Ui.text(activity, "Looking up…", 13f, Ui.TEXT_DIM)
        body.setTypeface(Ui.typeface(Ui.FONT_BODY), Typeface.NORMAL)
        panel.addView(body)
        panel.addView(Ui.spacer(activity, 10f))
        val translateLine = Ui.text(activity, "", 13.5f, Ui.BLUE, Ui.FONT_MEDIUM)
        panel.addView(translateLine)
        panel.addView(Ui.spacer(activity, 12f))

        val dialog = android.app.AlertDialog.Builder(activity, android.R.style.Theme_Material_Dialog_Alert)
            .setView(Ui.scroll(activity, panel))
            .setPositiveButton("Close", null)
            .create()
        dialog.show()

        executor.execute {
            val service = TranslationService.forSelection(
                Prefs.translator, Prefs.libreUrl, SecureStore.get(activity, SecureStore.KEY_LIBRE),
                Prefs.openAiBase, SecureStore.get(activity, SecureStore.KEY_OPENAI),
                Prefs.chatModel, Prefs.myMemoryEmail
            )
            val info = Dictionary(service).lookup(clean, target.ifBlank { null })
            service.shutdown()
            activity.runOnUiThread {
                if (!dialog.isShowing) return@runOnUiThread
                val sb = StringBuilder()
                if (info.definitions.isEmpty()) {
                    sb.append("No definition found. ")
                    sb.append(if (info.offlineOnly) "Offline glossary has no entry for this word." else "The online dictionary had no entry.")
                } else {
                    info.definitions.take(3).forEach { def ->
                        def.partOfSpeech?.let { sb.append(it).append(" · ") }
                        sb.append(def.text)
                        def.example?.let { sb.append("\n“").append(it).append("”") }
                        sb.append("\n\n")
                    }
                    sb.append("Source: ").append(info.definitions.first().source)
                }
                body.text = sb.toString().trim()
                translateLine.text = when {
                    info.translation != null ->
                        "${LanguageCatalog.label(target)}: ${info.translation}  (${info.translationProvider})"
                    target.isBlank() -> "Tip: pick a translation language to see this word translated."
                    else -> "Translation unavailable right now."
                }
            }
        }
    }

    fun showToastUnavailable(activity: Activity) {
        Toast.makeText(activity, "Select some text to look up a word", Toast.LENGTH_SHORT).show()
    }
}
