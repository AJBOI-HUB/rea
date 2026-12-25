package ai.ajmovie.assistant.ui.screens

import ai.ajmovie.assistant.ai.TranslatorFactory
import ai.ajmovie.assistant.core.LanguageCatalog
import ai.ajmovie.assistant.core.Prefs
import ai.ajmovie.assistant.core.SecureStore
import ai.ajmovie.assistant.ui.MainActivity
import ai.ajmovie.assistant.ui.Parts
import ai.ajmovie.assistant.ui.Ui
import android.text.InputType
import android.view.View
import android.widget.EditText
import android.widget.LinearLayout
import java.util.concurrent.Executors

/**
 * Provider configuration. Free options are the default; every paid/BYO option is labelled
 * so nothing is hidden, and keys go straight into Android Keystore.
 */
object ProvidersScreen {

    private val io = Executors.newSingleThreadExecutor { r -> Thread(r, "aj-provider-test").apply { isDaemon = true } }

    fun build(activity: MainActivity): View {
        val page = Parts.page(activity)
        page.addView(
            Parts.appBar(
                activity, "AI providers", "Translation + cloud transcription",
                onBack = { activity.goBack() }
            )
        )
        page.addView(Ui.spacer(activity, 16f))

        // ------------------------------------------------------- translation
        val translation = Ui.card(activity)
        translation.addView(Parts.cardTitle(activity, "Translation provider"))
        translation.addView(Ui.segmented(
            activity,
            listOf("MyMemory", "LibreTranslate", "OpenAI-compat", "Offline"),
            when (Prefs.translator) {
                "libretranslate" -> 1
                "openai" -> 2
                "offline" -> 3
                else -> 0
            }
        ) { index ->
            Prefs.translator = when (index) {
                1 -> "libretranslate"
                2 -> "openai"
                3 -> "offline"
                else -> "mymemory"
            }
            activity.refresh()
        })
        translation.addView(Ui.spacer(activity, 10f))
        translation.addView(
            Ui.caption(
                activity,
                when (Prefs.translator) {
                    "libretranslate" -> "Free & open source. Point it at any instance or your own server for fully offline translation on your network."
                    "openai" -> "Any OpenAI-compatible /chat/completions endpoint (OpenAI, Groq, OpenRouter, Ollama, LM Studio). Needs a key."
                    "offline" -> "Bundled glossary only — no network at all. Limited vocabulary, honest about it."
                    else -> "Free public API, no account. Rate limited per IP; adding an email raises the quota."
                }
            )
        )
        translation.addView(Ui.spacer(activity, 10f))

        if (Prefs.translator == "libretranslate") {
            val urlField = textField(activity, "LibreTranslate server URL", Prefs.libreUrl)
            translation.addView(label(activity, "Server URL"))
            translation.addView(urlField)
            val keyField = textField(activity, "API key (optional)", SecureStore.get(activity, SecureStore.KEY_LIBRE), password = true)
            translation.addView(Ui.spacer(activity, 8f))
            translation.addView(label(activity, "API key (optional — for key-protected instances)"))
            translation.addView(keyField)
            translation.addView(Ui.spacer(activity, 8f))
            translation.addView(Ui.ghostButton(activity, "Save & test", Ui.GREEN) {
                Prefs.libreUrl = urlField.text.toString().trim().trimEnd('/')
                SecureStore.put(activity, SecureStore.KEY_LIBRE, keyField.text.toString().trim())
                testTranslation(activity, Prefs.translator)
            })
        } else if (Prefs.translator == "openai") {
            val baseField = textField(activity, "https://api.openai.com/v1", Prefs.openAiBase)
            val keyField = textField(activity, "sk-…", SecureStore.get(activity, SecureStore.KEY_OPENAI), password = true)
            val modelField = textField(activity, "gpt-4o-mini", Prefs.chatModel)
            translation.addView(label(activity, "Base URL"))
            translation.addView(baseField)
            translation.addView(Ui.spacer(activity, 8f))
            translation.addView(label(activity, "API key"))
            translation.addView(keyField)
            translation.addView(Ui.spacer(activity, 8f))
            translation.addView(label(activity, "Chat model"))
            translation.addView(modelField)
            translation.addView(Ui.spacer(activity, 8f))
            translation.addView(Ui.ghostButton(activity, "Save & test", Ui.GREEN) {
                Prefs.openAiBase = baseField.text.toString().trim().trimEnd('/')
                Prefs.chatModel = modelField.text.toString().trim().ifBlank { "gpt-4o-mini" }
                SecureStore.put(activity, SecureStore.KEY_OPENAI, keyField.text.toString().trim())
                testTranslation(activity, Prefs.translator)
            })
        } else if (Prefs.translator == "mymemory") {
            val emailField = textField(activity, "you@example.com (optional)", Prefs.myMemoryEmail)
            translation.addView(label(activity, "Contact email (optional, raises quota)"))
            translation.addView(emailField)
            translation.addView(Ui.spacer(activity, 8f))
            translation.addView(Ui.ghostButton(activity, "Save & test", Ui.GREEN) {
                Prefs.myMemoryEmail = emailField.text.toString().trim()
                testTranslation(activity, Prefs.translator)
            })
        } else {
            translation.addView(Ui.ghostButton(activity, "Test offline glossary", Ui.GREEN) {
                testTranslation(activity, Prefs.translator)
            })
        }
        page.addView(translation)
        page.addView(Ui.spacer(activity, 12f))

        // ------------------------------------------------------ transcription
        val stt = Ui.card(activity)
        stt.addView(Parts.cardTitle(activity, "Cloud transcription (BYO key)"))
        stt.addView(
            Ui.caption(
                activity,
                "Required for internal-audio capture and optional for microphone mode. Any endpoint that " +
                    "implements POST /audio/transcriptions with a WAV file works: OpenAI, Groq, self-hosted " +
                    "whisper.cpp server, faster-whisper HTTP, LM Studio."
            )
        )
        stt.addView(Ui.spacer(activity, 10f))
        val sttBase = textField(activity, "https://api.openai.com/v1", Prefs.openAiBase)
        val sttKey = textField(activity, "sk-…", SecureStore.get(activity, SecureStore.KEY_OPENAI), password = true)
        val sttModel = textField(activity, "whisper-1", Prefs.sttModel)
        stt.addView(label(activity, "Base URL"))
        stt.addView(sttBase)
        stt.addView(Ui.spacer(activity, 8f))
        stt.addView(label(activity, "API key"))
        stt.addView(sttKey)
        stt.addView(Ui.spacer(activity, 8f))
        stt.addView(label(activity, "Transcription model"))
        stt.addView(sttModel)
        stt.addView(Ui.spacer(activity, 8f))
        stt.addView(Ui.caption(activity, "Audio segment length: ${Prefs.sttSegmentMs} ms (shorter = lower latency, more requests)"))
        stt.addView(Ui.slider(activity, Prefs.sttSegmentMs.toFloat(), 2000f, 10000f) {
            Prefs.sttSegmentMs = (it / 500).toInt() * 500
        })
        stt.addView(Ui.spacer(activity, 8f))
        stt.addView(Ui.ghostButton(activity, "Save transcription settings", Ui.GREEN) {
            Prefs.openAiBase = sttBase.text.toString().trim().trimEnd('/')
            Prefs.sttModel = sttModel.text.toString().trim().ifBlank { "whisper-1" }
            SecureStore.put(activity, SecureStore.KEY_OPENAI, sttKey.text.toString().trim())
            Ui.toast(activity, "Saved — key is encrypted in Android Keystore")
            activity.refresh()
        })
        page.addView(stt)
        page.addView(Ui.spacer(activity, 12f))

        val note = Ui.card(activity, color = 0xFF15121C.toInt())
        note.addView(Parts.cardTitle(activity, "Cost & privacy"))
        note.addView(Parts.bulletLine(activity, "MyMemory and LibreTranslate (self-hosted) cost nothing. OpenAI/Groq calls are billed by that provider to your account.", Ui.TEXT_DIM))
        note.addView(Parts.bulletLine(activity, "On-device recognition sends no audio anywhere. Cloud recognition uploads only the ${Prefs.sttSegmentMs / 1000.0}s audio segments while captions run.", Ui.TEXT_DIM))
        note.addView(Parts.bulletLine(activity, "Keys are stored with AES/GCM in Android Keystore, never in plain preferences and never logged.", Ui.GREEN))
        page.addView(note)
        return Parts.wrap(activity, page)
    }

    private fun label(activity: MainActivity, text: String) = Ui.caption(activity, text)

    private fun textField(activity: MainActivity, hint: String, value: String, password: Boolean = false): EditText =
        Ui.input(activity, hint, value, password = password).apply {
            if (password) inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
        }

    private fun testTranslation(activity: MainActivity, providerId: String) {
        val target = Prefs.targetLang.ifBlank { "es-ES" }
        Ui.toast(activity, "Testing ${LanguageCatalog.label(target)} translation…")
        io.execute {
            val translator = TranslatorFactory.create(
                providerId, Prefs.libreUrl, SecureStore.get(activity, SecureStore.KEY_LIBRE),
                Prefs.openAiBase, SecureStore.get(activity, SecureStore.KEY_OPENAI),
                Prefs.chatModel, Prefs.myMemoryEmail
            )
            val result = runCatching {
                translator.translate("We have to leave before sunrise.", "en", target)
            }.getOrElse { ai.ajmovie.assistant.ai.TranslationResult("", translator.displayName, error = it.message) }
            activity.runOnUiThread {
                if (result.error == null) {
                    Ui.toast(activity, "OK → “${result.text}”")
                } else {
                    android.app.AlertDialog.Builder(activity, android.R.style.Theme_Material_Dialog_Alert)
                        .setTitle("Provider test failed")
                        .setMessage("${translator.displayName}\n\n${result.error}")
                        .setPositiveButton("OK", null)
                        .show()
                }
            }
        }
    }
}
