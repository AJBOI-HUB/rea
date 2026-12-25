package ai.ajmovie.assistant.ui.screens

import ai.ajmovie.assistant.app.SessionController
import ai.ajmovie.assistant.core.AudioSource
import ai.ajmovie.assistant.core.EngineMode
import ai.ajmovie.assistant.core.LanguageCatalog
import ai.ajmovie.assistant.core.Prefs
import ai.ajmovie.assistant.core.SecureStore
import ai.ajmovie.assistant.core.SubtitleLibraryStore
import ai.ajmovie.assistant.overlay.FloatingAssistantService
import ai.ajmovie.assistant.overlay.OverlayPermission
import ai.ajmovie.assistant.ui.MainActivity
import ai.ajmovie.assistant.ui.Parts
import ai.ajmovie.assistant.ui.Ui
import android.net.Uri
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Dashboard: the assistant's state, the one big start button, and shortcuts. */
object HomeScreen {

    fun build(activity: MainActivity): View {
        val page = Parts.page(activity)
        val status = SessionController.currentStatus

        val header = LinearLayout(activity).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val titles = Ui.column(activity)
        titles.addView(
            Ui.text(activity, "AJ MOVIE AI", 24f, Ui.TEXT, Ui.FONT_DISPLAY).apply { letterSpacing = 0.06f }
        )
        titles.addView(Ui.caption(activity, "Universal floating subtitle companion"))
        header.addView(titles, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        header.addView(
            Parts.badge(
                activity,
                if (FloatingAssistantService.isRunningProcessWide) "live" else "idle",
                if (FloatingAssistantService.isRunningProcessWide) Ui.GREEN else Ui.TEXT_FAINT
            )
        )
        page.addView(header)
        page.addView(Ui.spacer(activity, 16f))

        // ---------------------------------------------------------------- hero
        val hero = Parts.hero(
            activity,
            if (status.running) "Captions running" else "Ready",
            if (status.running) "${status.captionsThisSession} captions this session" else "Your cinema companion is standing by",
            if (status.running)
                "Engine: ${if (status.engineMode == EngineMode.DEVICE) "on-device" else "cloud"} · " +
                    "${if (status.audioSource == AudioSource.MIC) "microphone" else "internal audio"} · " +
                    activity.languageSummary()
            else
                "Start the floating assistant, switch to any movie app, and tap the bubble for live captions, translation and styling."
        )
        page.addView(hero)
        page.addView(Ui.spacer(activity, 12f))

        val activate = Ui.pill(
            activity,
            if (FloatingAssistantService.isRunningProcessWide) "OPEN FLOATING PANEL" else "ACTIVATE FLOATING ASSISTANT",
            primary = true
        ) {
            if (FloatingAssistantService.isRunningProcessWide) {
                FloatingAssistantService.send(activity, FloatingAssistantService.ACTION_SHOW_PANEL)
                activity.moveTaskToBack(true)
            } else {
                activity.startFloatingAssistant()
            }
        }
        activate.textSize = 14.5f
        activate.setPadding(Ui.dp(activity, 18f), Ui.dp(activity, 18f), Ui.dp(activity, 18f), Ui.dp(activity, 18f))
        page.addView(activate, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
        page.addView(Ui.spacer(activity, 8f))
        val row = LinearLayout(activity).apply { orientation = LinearLayout.HORIZONTAL }
        row.addView(
            Ui.ghostButton(activity, if (SessionController.isRunning) "Stop captions" else "Start captions now", Ui.BLUE) {
                activity.toggleCaptions()
            }
        )
        row.addView(Ui.horizontalSpacer(activity, 8f))
        row.addView(Ui.ghostButton(activity, "Setup & gestures", Ui.PURPLE) { activity.navigate("floating") })
        page.addView(Ui.hScroll(activity, row))
        page.addView(Ui.spacer(activity, 8f))

        // One-tap proof that captions can be drawn at all: four scripted lines through the real
        // overlay renderer, so a problem is either "the overlay works, the engine needs fixing"
        // or "the overlay itself is not showing".
        val testRow = LinearLayout(activity).apply { orientation = LinearLayout.HORIZONTAL }
        testRow.addView(Ui.ghostButton(activity, "Test captions on screen", Ui.GREEN) {
            if (OverlayPermission.canDraw(activity)) {
                FloatingAssistantService.testCaptions(activity)
                Ui.toast(activity, "Watch the screen — 4 test captions")
            } else {
                Ui.toast(activity, "Grant \"Display over other apps\" first")
                activity.ensureOverlay { FloatingAssistantService.testCaptions(activity) }
            }
        })
        page.addView(testRow)
        page.addView(Ui.caption(activity, "Draws sample captions over whatever app you open next — no microphone needed.", Ui.TEXT_FAINT))
        page.addView(Ui.spacer(activity, 16f))

        // -------------------------------------------------------------- status
        val readiness = Ui.card(activity)
        readiness.addView(Parts.cardTitle(activity, "Readiness"))
        readiness.addView(
            Parts.permissionRow(
                activity,
                "Overlay permission",
                "Required for the floating bubble",
                OverlayPermission.canDraw(activity)
            ) { activity.ensureOverlay { activity.refresh() } }
        )
        readiness.addView(
            Parts.permissionRow(
                activity,
                "Microphone",
                "Used for microphone-mode recognition",
                activity.hasMicPermission()
            ) { activity.ensureMic { activity.refresh() } }
        )
        readiness.addView(
            Parts.permissionRow(
                activity,
                "Notifications",
                "Keeps the caption service alive and controllable",
                activity.hasNotificationPermission()
            ) { activity.ensureNotifications { activity.refresh() } }
        )
        readiness.addView(
            Parts.permissionRow(
                activity,
                "Transcription key",
                if (Prefs.audioSource == AudioSource.INTERNAL)
                    "Required for internal audio capture"
                else "Optional — only for cloud mode",
                SecureStore.has(activity, SecureStore.KEY_OPENAI) || Prefs.audioSource == AudioSource.MIC
            ) { activity.navigate("providers") }
        )
        page.addView(readiness)
        page.addView(Ui.spacer(activity, 12f))

        // ------------------------------------------------------------- language
        val langCard = Ui.card(activity)
        langCard.addView(Parts.cardTitle(activity, "Quick language", Ui.ghostButton(activity, "Change", Ui.BLUE) { activity.navigate("languages") }))
        val langRow = LinearLayout(activity).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, Ui.dp(activity, 8f), 0, 0)
        }
        langRow.addView(
            Ui.chip(
                activity,
                if (Prefs.autoDetect) "Auto-detect" else LanguageCatalog.label(Prefs.sourceLang),
                true, Ui.PURPLE
            ) { activity.navigate("languages") }
        )
        langRow.addView(Ui.horizontalSpacer(activity, 8f))
        langRow.addView(Ui.text(activity, "→", 15f, Ui.TEXT_FAINT))
        langRow.addView(Ui.horizontalSpacer(activity, 8f))
        langRow.addView(
            Ui.chip(
                activity,
                if (Prefs.targetLang.isBlank()) "No translation" else LanguageCatalog.label(Prefs.targetLang),
                Prefs.targetLang.isNotBlank(), Ui.BLUE
            ) { activity.navigate("languages") }
        )
        langCard.addView(langRow)
        langCard.addView(Ui.spacer(activity, 8f))
        langCard.addView(
            Ui.caption(
                activity,
                "Engine: ${if (Prefs.engineMode == EngineMode.DEVICE) "on-device (free, offline-capable)" else "cloud · ${Prefs.sttModel}"} · " +
                    "Source: ${if (Prefs.audioSource == AudioSource.MIC) "microphone" else "internal audio"}"
            )
        )
        page.addView(langCard)
        page.addView(Ui.spacer(activity, 12f))

        // -------------------------------------------------------------- recents
        val recents = Prefs.recentVideos()
        val recentCard = Ui.card(activity)
        recentCard.addView(Parts.cardTitle(activity, "Continue watching"))
        if (recents.isEmpty()) {
            recentCard.addView(
                Parts.emptyState(
                    activity, "🎞", "No local videos yet",
                    "Open a downloaded movie to play it with imported SRT/VTT subtitles and full styling control."
                )
            )
        } else {
            recents.take(3).forEach { video ->
                val row = LinearLayout(activity).apply {
                    orientation = LinearLayout.HORIZONTAL
                    gravity = Gravity.CENTER_VERTICAL
                    setPadding(0, Ui.dp(activity, 9f), 0, Ui.dp(activity, 9f))
                    isClickable = true
                    setOnClickListener { activity.openPlayer(Uri.parse(video.uri), video.displayName) }
                }
                val textCol = Ui.column(activity)
                textCol.addView(Ui.text(activity, video.displayName, 13.5f, Ui.TEXT, Ui.FONT_MEDIUM))
                textCol.addView(
                    Ui.caption(
                        activity,
                        if (video.durationMs > 0)
                            "Resume at ${formatTime(video.lastPositionMs)} · ${formatTime(video.durationMs)}"
                        else "Opened ${relative(video.lastOpenedAt)}"
                    )
                )
                row.addView(textCol, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
                row.addView(Ui.text(activity, "▶", 16f, Ui.PURPLE))
                recentCard.addView(row)
            }
        }
        recentCard.addView(Ui.spacer(activity, 8f))
        val mediaRow = LinearLayout(activity).apply { orientation = LinearLayout.HORIZONTAL }
        mediaRow.addView(Ui.ghostButton(activity, "Open local video", Ui.BLUE) { activity.pickVideo() })
        mediaRow.addView(Ui.horizontalSpacer(activity, 8f))
        mediaRow.addView(Ui.ghostButton(activity, "Import subtitles", Ui.GREEN) { activity.pickSubtitleFile() })
        recentCard.addView(mediaRow)
        page.addView(recentCard)
        page.addView(Ui.spacer(activity, 12f))

        // ---------------------------------------------------------------- tiles
        val tiles = LinearLayout(activity).apply { orientation = LinearLayout.HORIZONTAL }
        val lib = SubtitleLibraryStore.list(activity)
        val transcriptCount = SessionController.sessionTranscript().size
        tiles.addView(
            Parts.matteTile(activity, "Library (${lib.size})", "▤", Ui.GREEN) { activity.navigate("library") },
            LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        )
        tiles.addView(Ui.horizontalSpacer(activity, 10f))
        tiles.addView(
            Parts.matteTile(activity, "Transcript ($transcriptCount)", "≡", Ui.BLUE) { activity.navigate("transcript") },
            LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        )
        page.addView(tiles)
        page.addView(Ui.spacer(activity, 10f))
        val tiles2 = LinearLayout(activity).apply { orientation = LinearLayout.HORIZONTAL }
        tiles2.addView(
            Parts.matteTile(activity, "Language models", "⇩", Ui.PURPLE) { activity.navigate("models") },
            LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        )
        tiles2.addView(Ui.horizontalSpacer(activity, 10f))
        tiles2.addView(
            Parts.matteTile(activity, "Diagnostics", "⚕", Ui.AMBER) { activity.navigate("diagnostics") },
            LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        )
        page.addView(tiles2)
        page.addView(Ui.spacer(activity, 18f))
        page.addView(
            Ui.caption(
                activity,
                "AJ Movie AI never records video, never uploads your screen, and stores everything locally. " +
                    "Network calls happen only for the AI providers you choose.",
                Ui.TEXT_FAINT
            )
        )
        return Parts.wrap(activity, page)
    }

    private fun formatTime(ms: Long): String {
        val totalSeconds = ms / 1000
        val h = totalSeconds / 3600
        val m = (totalSeconds % 3600) / 60
        val s = totalSeconds % 60
        return if (h > 0) "%d:%02d:%02d".format(h, m, s) else "%d:%02d".format(m, s)
    }

    private fun relative(at: Long): String {
        if (at <= 0) return "previously"
        val fmt = SimpleDateFormat("d MMM, HH:mm", Locale.getDefault())
        return fmt.format(Date(at))
    }
}
