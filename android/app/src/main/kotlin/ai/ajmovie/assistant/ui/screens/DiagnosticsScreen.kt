package ai.ajmovie.assistant.ui.screens

import ai.ajmovie.assistant.app.CrashHandler
import ai.ajmovie.assistant.app.SessionController
import ai.ajmovie.assistant.core.ALog
import ai.ajmovie.assistant.core.AudioSource
import ai.ajmovie.assistant.core.Prefs
import ai.ajmovie.assistant.core.SecureStore
import ai.ajmovie.assistant.overlay.FloatingAssistantService
import ai.ajmovie.assistant.overlay.OverlayPermission
import ai.ajmovie.assistant.ui.MainActivity
import ai.ajmovie.assistant.ui.Parts
import ai.ajmovie.assistant.ui.Ui
import android.os.Build
import android.view.View
import android.widget.LinearLayout

/** Live log, crash reports and device/engine facts for troubleshooting. */
object DiagnosticsScreen {

    fun build(activity: MainActivity): View {
        val page = Parts.page(activity)
        page.addView(
            Parts.appBar(
                activity, "Diagnostics", "Everything the engine knows about this run",
                onBack = { activity.goBack() },
                trailing = Ui.ghostButton(activity, "Share log", Ui.BLUE) { share(activity) }
            )
        )
        page.addView(Ui.spacer(activity, 14f))

        val status = SessionController.currentStatus
        val state = Ui.card(activity)
        state.addView(Parts.cardTitle(activity, "Engine state"))
        state.addView(Parts.keyValue(activity, "Running", if (status.running) "yes" else "no", if (status.running) Ui.GREEN else Ui.TEXT_DIM))
        state.addView(Parts.keyValue(activity, "Audio source", if (Prefs.audioSource == AudioSource.MIC) "microphone" else "internal audio"))
        state.addView(Parts.keyValue(activity, "Engine", Prefs.engineMode.name))
        state.addView(Parts.keyValue(activity, "Detail", status.detail.ifBlank { "—" }))
        state.addView(Parts.keyValue(activity, "Level", "%.2f".format(status.level)))
        state.addView(Parts.keyValue(activity, "Captions", status.captionsThisSession.toString()))
        status.error?.let { state.addView(Ui.spacer(activity, 6f)); state.addView(Ui.caption(activity, "Last error: $it", Ui.AMBER)) }
        page.addView(state)
        page.addView(Ui.spacer(activity, 12f))

        val captionTest = Ui.card(activity)
        captionTest.addView(Parts.cardTitle(activity, "Caption overlay self-test"))
        captionTest.addView(
            Ui.caption(
                activity,
                "Draws four scripted captions through the real overlay renderer (same window, " +
                    "style and translator as live captions). Use it to prove captions appear before " +
                    "blaming the speech engine.",
                Ui.TEXT_DIM
            )
        )
        val testRow = LinearLayout(activity).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(0, Ui.dp(activity, 10f), 0, 0)
        }
        testRow.addView(Ui.ghostButton(activity, "Show test captions", Ui.GREEN) {
            if (!OverlayPermission.canDraw(activity)) {
                Ui.toast(activity, "Grant \"Display over other apps\" first")
                activity.ensureOverlay()
            } else {
                FloatingAssistantService.testCaptions(activity)
                Ui.toast(activity, "Watch your screen — 4 test captions")
            }
        })
        captionTest.addView(testRow)
        captionTest.addView(Ui.spacer(activity, 6f))
        captionTest.addView(
            Ui.caption(
                activity,
                "Nothing on screen? Check that \"Show subtitles\" is on, then run it again while " +
                    "another app is open (the overlay lives above other apps, not inside this one).",
                Ui.TEXT_FAINT
            )
        )
        page.addView(captionTest)
        page.addView(Ui.spacer(activity, 12f))

        val device = Ui.card(activity)
        device.addView(Parts.cardTitle(activity, "Device & permissions"))
        device.addView(Parts.keyValue(activity, "Android", "${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})"))
        device.addView(Parts.keyValue(activity, "Device", "${Build.MANUFACTURER} ${Build.MODEL}"))
        device.addView(Parts.keyValue(activity, "Overlay", if (OverlayPermission.canDraw(activity)) "granted" else "missing", if (OverlayPermission.canDraw(activity)) Ui.GREEN else Ui.RED))
        device.addView(Parts.keyValue(activity, "Microphone", if (activity.hasMicPermission()) "granted" else "missing", if (activity.hasMicPermission()) Ui.GREEN else Ui.RED))
        device.addView(Parts.keyValue(activity, "Notifications", if (activity.hasNotificationPermission()) "granted" else "missing"))
        device.addView(Parts.keyValue(activity, "Battery exempt", if (OverlayPermission.isIgnoringBatteryOptimizations(activity)) "yes" else "no"))
        device.addView(Parts.keyValue(activity, "Service alive", if (FloatingAssistantService.isRunningProcessWide) "yes" else "no"))
        device.addView(Parts.keyValue(activity, "Cloud key", if (SecureStore.has(activity, SecureStore.KEY_OPENAI)) "saved" else "none"))
        page.addView(device)
        page.addView(Ui.spacer(activity, 12f))

        val crashes = CrashHandler.crashes(activity)
        if (crashes.isNotEmpty()) {
            val crashCard = Ui.card(activity)
            crashCard.addView(Parts.cardTitle(activity, "Crash reports (${crashes.size})"))
            crashes.take(5).forEach { file ->
                crashCard.addView(Ui.settingRow(
                    activity, file.name, "${file.length() / 1024} KB", "View", Ui.RED
                ) {
                    android.app.AlertDialog.Builder(activity, android.R.style.Theme_Material_Dialog_Alert)
                        .setTitle(file.name)
                        .setMessage(file.readText().take(4000))
                        .setPositiveButton("Close", null)
                        .setNeutralButton("Delete") { _, _ ->
                            file.delete()
                            activity.refresh()
                        }
                        .show()
                })
            }
            page.addView(crashCard)
            page.addView(Ui.spacer(activity, 12f))
        }

        val logCard = Ui.card(activity)
        logCard.addView(Parts.cardTitle(activity, "Live log", Ui.ghostButton(activity, "Clear", Ui.TEXT_DIM) {
            Ui.toast(activity, "Log is a rolling buffer; new entries replace old ones")
        }))
        val lines = ALog.recent()
        if (lines.isEmpty()) {
            logCard.addView(Ui.caption(activity, "No entries yet. Start a caption session to populate the log."))
        } else {
            val box = Ui.column(activity)
            lines.takeLast(80).reversed().forEach { line ->
                box.addView(
                    Ui.text(
                        activity, line, 10f,
                        when {
                            line.startsWith("E/") -> Ui.RED
                            line.startsWith("W/") -> Ui.AMBER
                            else -> Ui.TEXT_DIM
                        },
                        Ui.FONT_MONO
                    )
                )
            }
            logCard.addView(box)
        }
        page.addView(logCard)
        page.addView(Ui.spacer(activity, 12f))

        val limits = Ui.card(activity, color = 0xFF15121C.toInt())
        limits.addView(Parts.cardTitle(activity, "Why something may not work"))
        limits.addView(Parts.bulletLine(activity, "No captions and level stays flat in internal-audio mode → the source app blocks capture (DRM). Switch to microphone.", Ui.AMBER))
        limits.addView(Parts.bulletLine(activity, "“Recogniser does not support this language” → install the language pack from Language models, or use the cloud engine.", Ui.AMBER))
        limits.addView(Parts.bulletLine(activity, "Captions stop after the screen locks → battery optimisation killed the service. Grant the exemption above.", Ui.AMBER))
        limits.addView(Parts.bulletLine(activity, "Translation errors → provider rate limit or missing key; open AI providers and run a test.", Ui.AMBER))
        page.addView(limits)
        return Parts.wrap(activity, page)
    }

    private fun share(activity: MainActivity) {
        val sb = StringBuilder("AJ Movie AI diagnostics\n")
        sb.append("device=${Build.MANUFACTURER} ${Build.MODEL} android=${Build.VERSION.SDK_INT}\n")
        sb.append("status=${SessionController.currentStatus}\n\n")
        ALog.recent().forEach { sb.append(it).append('\n') }
        ai.ajmovie.assistant.core.Exporter.shareSubtitles(
            activity, "ajmovie-diagnostics.txt", sb.toString(), "text/plain"
        )
    }
}
