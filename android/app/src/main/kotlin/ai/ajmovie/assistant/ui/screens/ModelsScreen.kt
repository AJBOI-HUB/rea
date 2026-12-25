package ai.ajmovie.assistant.ui.screens

import ai.ajmovie.assistant.core.EngineMode
import ai.ajmovie.assistant.core.LanguageCatalog
import ai.ajmovie.assistant.core.Prefs
import ai.ajmovie.assistant.core.SecureStore
import ai.ajmovie.assistant.ui.MainActivity
import ai.ajmovie.assistant.ui.Parts
import ai.ajmovie.assistant.ui.Ui
import android.content.Context
import android.content.Intent
import android.os.Build
import android.speech.ModelDownloadListener
import android.speech.RecognitionSupport
import android.speech.RecognitionSupportCallback
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView
import java.util.concurrent.Executor

/**
 * Offline / on-device language model manager.
 *
 * Instead of claiming "80 languages offline", this screen interrogates the speech service
 * actually installed on the device with `SpeechRecognizer.checkRecognitionSupport()` and can
 * trigger `triggerModelDownload()` for languages the service knows but has not installed yet.
 */
object ModelsScreen {

    fun build(activity: MainActivity): View {
        val page = Parts.page(activity)
        page.addView(
            Parts.appBar(
                activity, "Language models",
                "What your installed speech engine can really do",
                onBack = { activity.goBack() }
            )
        )
        page.addView(Ui.spacer(activity, 16f))

        val available = SpeechRecognizer.isRecognitionAvailable(activity)
        val onDeviceAvailable = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            runCatching { SpeechRecognizer.isOnDeviceRecognitionAvailable(activity) }.getOrDefault(false)

        val statusCard = Ui.card(activity)
        statusCard.addView(Parts.cardTitle(activity, "Speech engine"))
        statusCard.addView(Parts.keyValue(activity, "Recognition service", if (available) "installed" else "missing",
            if (available) Ui.GREEN else Ui.RED))
        statusCard.addView(Parts.keyValue(activity, "On-device recogniser", if (onDeviceAvailable) "available" else "not exposed",
            if (onDeviceAvailable) Ui.GREEN else Ui.AMBER))
        statusCard.addView(Parts.keyValue(activity, "Android API level", Build.VERSION.SDK_INT.toString(), Ui.TEXT_DIM))
        statusCard.addView(Parts.keyValue(activity, "Cloud engine", if (SecureStore.has(activity, SecureStore.KEY_OPENAI)) "key saved" else "no key",
            if (SecureStore.has(activity, SecureStore.KEY_OPENAI)) Ui.GREEN else Ui.TEXT_DIM))
        statusCard.addView(Parts.keyValue(activity, "Active engine", if (Prefs.engineMode == EngineMode.DEVICE) "on-device" else "cloud", Ui.PURPLE))
        page.addView(statusCard)
        page.addView(Ui.spacer(activity, 12f))

        val explain = Ui.card(activity, color = 0xFF15121C.toInt())
        explain.addView(Parts.cardTitle(activity, "How the checks work"))
        explain.addView(
            Parts.bulletLine(
                activity,
                "Each row asks the installed recognition service (usually Google Speech Services) for its " +
                    "support status for that language — installed, pending download, or unsupported.",
                Ui.TEXT_DIM
            )
        )
        explain.addView(
            Parts.bulletLine(
                activity,
                "Model downloads are performed by that service, not by AJ. AJ can only request the download " +
                    "(Android 13+); the model itself lives in the speech app.",
                Ui.TEXT_DIM
            )
        )
        explain.addView(
            Parts.bulletLine(
                activity,
                "Offline translation is different: AJ ships a small glossary and can talk to a self-hosted " +
                    "LibreTranslate/Argos server on your LAN for real offline MT.",
                Ui.TEXT_DIM
            )
        )
        page.addView(explain)
        page.addView(Ui.spacer(activity, 12f))

        val browser = Ui.card(activity)
        browser.addView(Parts.cardTitle(activity, "Language support on this device"))
        val listContainer = Ui.column(activity)
        val languages = LanguageCatalog.deviceSttLanguages().sortedBy { it.englishName }
        val rows = mutableListOf<Pair<String, (String, Int) -> Unit>>()
        languages.forEach { lang ->
            val row = LinearLayout(activity).apply {
                orientation = LinearLayout.HORIZONTAL
                android.view.Gravity.CENTER_VERTICAL.let { gravity = it }
                setPadding(0, Ui.dp(activity, 8f), 0, Ui.dp(activity, 8f))
            }
            val col = Ui.column(activity)
            col.addView(Ui.text(activity, lang.englishName, 13f, Ui.TEXT))
            val status = Ui.text(activity, "${lang.code} · not checked", 10.5f, Ui.TEXT_FAINT, Ui.FONT_MONO)
            col.addView(status)
            row.addView(col, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
            val action = Ui.ghostButton(activity, "Check", Ui.BLUE) { }.apply {
                setOnClickListener { checkLanguage(activity, lang.code, this, status) }
            }
            row.addView(action)
            listContainer.addView(row)
            rows.add(lang.code to { _: String, _: Int -> })
        }
        browser.addView(listContainer)
        page.addView(browser)
        return Parts.wrap(activity, page)
    }

    private fun checkLanguage(activity: MainActivity, code: String, button: TextView, status: TextView) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            status.text = "$code · needs Android 13+ to query"
            status.setTextColor(Ui.TEXT_FAINT)
            return
        }
        button.text = "…"
        button.isEnabled = false
        val recognizer = runCatching { SpeechRecognizer.createSpeechRecognizer(activity) }.getOrNull()
        if (recognizer == null) {
            status.text = "$code · no recogniser"
            status.setTextColor(Ui.RED)
            button.text = "Check"
            button.isEnabled = true
            return
        }
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, code)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        val executor: Executor = activity.mainExecutor
        var finished = false
        val timeout = android.os.Handler(activity.mainLooper).postDelayed({
            if (!finished) {
                finished = true
                status.text = "$code · no reply from service"
                status.setTextColor(Ui.AMBER)
                button.text = "Check"
                button.isEnabled = true
                runCatching { recognizer.destroy() }
            }
        }, 4000)

        runCatching {
            recognizer.checkRecognitionSupport(intent, executor, object : RecognitionSupportCallback {
                override fun onSupportResult(support: RecognitionSupport) {
                    if (finished) return
                    finished = true
                    android.os.Handler(activity.mainLooper).removeCallbacksAndMessages(null)
                    val installed = support.installedOnDeviceLanguages.any { matches(it, code) }
                    val pending = support.pendingOnDeviceLanguages.any { matches(it, code) }
                    val supported = support.supportedOnDeviceLanguages.any { matches(it, code) }
                    val online = support.onlineLanguages.any { matches(it, code) }
                    when {
                        installed -> {
                            status.text = "$code · installed on-device"
                            status.setTextColor(Ui.GREEN)
                            button.text = "Ready"
                            button.isEnabled = false
                        }
                        pending -> {
                            status.text = "$code · downloading…"
                            status.setTextColor(Ui.AMBER)
                            button.text = "Check"
                            button.isEnabled = true
                        }
                        supported -> {
                            status.text = "$code · on-device model available"
                            status.setTextColor(Ui.BLUE)
                            button.text = "Download"
                            button.isEnabled = true
                            button.setOnClickListener { triggerDownload(activity, code, button, status) }
                        }
                        online -> {
                            status.text = "$code · online only (needs data)"
                            status.setTextColor(Ui.AMBER)
                            button.text = "Check"
                            button.isEnabled = true
                        }
                        else -> {
                            status.text = "$code · not supported by this engine"
                            status.setTextColor(Ui.RED)
                            button.text = "Check"
                            button.isEnabled = true
                        }
                    }
                    runCatching { recognizer.destroy() }
                }

                override fun onError(error: Int) {
                    if (finished) return
                    finished = true
                    android.os.Handler(activity.mainLooper).removeCallbacksAndMessages(timeout)
                    status.text = "$code · query error $error"
                    status.setTextColor(Ui.RED)
                    button.text = "Check"
                    button.isEnabled = true
                    runCatching { recognizer.destroy() }
                }
            })
        }.onFailure {
            finished = true
            status.text = "$code · unsupported query"
            status.setTextColor(Ui.RED)
            button.text = "Check"
            button.isEnabled = true
            runCatching { recognizer.destroy() }
        }
    }

    private fun triggerDownload(activity: MainActivity, code: String, button: TextView, status: TextView) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
        val recognizer = runCatching { SpeechRecognizer.createSpeechRecognizer(activity) }.getOrNull() ?: return
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, code)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        button.isEnabled = false
        button.text = "0%"
        runCatching {
            recognizer.triggerModelDownload(intent, activity.mainExecutor, object : ModelDownloadListener {
                override fun onScheduled() {
                    status.text = "$code · download scheduled"
                    status.setTextColor(Ui.AMBER)
                }

                override fun onProgress(percent: Int) {
                    button.text = "$percent%"
                    status.text = "$code · downloading $percent%"
                    status.setTextColor(Ui.AMBER)
                }

                override fun onSuccess() {
                    status.text = "$code · installed on-device"
                    status.setTextColor(Ui.GREEN)
                    button.text = "Ready"
                    runCatching { recognizer.destroy() }
                }

                override fun onError(error: Int) {
                    status.text = "$code · download failed ($error)"
                    status.setTextColor(Ui.RED)
                    button.text = "Retry"
                    button.isEnabled = true
                    runCatching { recognizer.destroy() }
                }
            })
        }.onFailure {
            status.text = "$code · download not supported"
            status.setTextColor(Ui.RED)
            button.text = "Check"
            button.isEnabled = true
            runCatching { recognizer.destroy() }
        }
    }

    private fun matches(candidate: String, requested: String): Boolean {
        if (candidate.equals(requested, true)) return true
        val a = candidate.replace('_', '-').lowercase()
        val b = requested.replace('_', '-').lowercase()
        return a == b || a.substringBefore('-') == b.substringBefore('-') && a.contains('-') && b.contains('-')
    }

    fun openSystemSpeechSettings(context: Context) {
        val intent = Intent(android.provider.Settings.ACTION_VOICE_INPUT_SETTINGS)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        runCatching { context.startActivity(intent) }
    }
}
