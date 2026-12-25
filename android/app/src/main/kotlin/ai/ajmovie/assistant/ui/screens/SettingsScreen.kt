package ai.ajmovie.assistant.ui.screens

import ai.ajmovie.assistant.core.AudioSource
import ai.ajmovie.assistant.core.EngineMode
import ai.ajmovie.assistant.core.Glossary
import ai.ajmovie.assistant.core.Prefs
import ai.ajmovie.assistant.core.SecureStore
import ai.ajmovie.assistant.overlay.FloatingAssistantService
import ai.ajmovie.assistant.overlay.OverlayPermission
import ai.ajmovie.assistant.ui.MainActivity
import ai.ajmovie.assistant.ui.Parts
import ai.ajmovie.assistant.ui.Ui
import android.app.AlertDialog
import android.view.View
import android.widget.LinearLayout

/** Settings hub: permissions, engine behaviour, providers, diagnostics, about. */
object SettingsScreen {

    fun build(activity: MainActivity): View {
        val page = Parts.page(activity)
        page.addView(
            Parts.appBar(
                activity, "Settings", "Engine, providers, permissions & privacy",
                onBack = { activity.goBack() }
            )
        )
        page.addView(Ui.spacer(activity, 16f))

        // ---------------------------------------------------------- engine mode
        val engine = Ui.card(activity)
        engine.addView(Parts.cardTitle(activity, "Caption engine"))
        engine.addView(Ui.caption(activity, "Audio source"))
        engine.addView(Ui.segmented(
            activity, listOf("Microphone", "Internal audio"),
            if (Prefs.audioSource == AudioSource.MIC) 0 else 1
        ) { index ->
            val target = if (index == 0) AudioSource.MIC else AudioSource.INTERNAL
            if (target == AudioSource.INTERNAL) {
                Prefs.audioSource = AudioSource.INTERNAL
                alert(
                    activity, "Internal audio capture",
                    "Android 10+ only, and the source app must allow capture. DRM-protected streams " +
                        "(Netflix, Disney+, Prime Video) block it at the OS level. AJ will ask for screen-capture " +
                        "consent — no screen content is recorded or uploaded, only the audio stream Android exposes."
                ) { activity.requestInternalAudioConsent() }
            } else {
                Prefs.audioSource = AudioSource.MIC
                activity.refresh()
            }
        })
        engine.addView(Ui.spacer(activity, 10f))
        engine.addView(Ui.caption(activity, "Recognition engine"))
        engine.addView(Ui.segmented(
            activity, listOf("On-device (free)", "Cloud (BYO key)"),
            if (Prefs.engineMode == EngineMode.DEVICE) 0 else 1
        ) { index ->
            Prefs.engineMode = if (index == 0) EngineMode.DEVICE else EngineMode.CLOUD
            activity.refresh()
        })
        engine.addView(Ui.spacer(activity, 8f))
        engine.addView(Ui.switchRow(
            activity, "Battery saver", "Longer audio segments and fewer network round-trips", Prefs.batterySaver
        ) {
            Prefs.batterySaver = it
            Prefs.sttSegmentMs = if (it) 6500 else 4200
            activity.refresh()
        })
        engine.addView(Ui.switchRow(
            activity, "Pause when screen turns off", "Stops recognition while the phone is asleep", Prefs.pauseOnScreenOff
        ) { Prefs.pauseOnScreenOff = it })
        page.addView(engine)
        page.addView(Ui.spacer(activity, 12f))

        // ------------------------------------------------------------ providers
        val providers = Ui.card(activity)
        providers.addView(
            Parts.cardTitle(
                activity, "AI providers",
                Ui.ghostButton(activity, "Configure", Ui.BLUE) { activity.navigate("providers") }
            )
        )
        providers.addView(Parts.keyValue(activity, "Translation", providerLabel(Prefs.translator)))
        providers.addView(
            Parts.keyValue(
                activity, "Transcription",
                if (SecureStore.has(activity, SecureStore.KEY_OPENAI)) "cloud key saved · ${Prefs.sttModel}" else "on-device only",
                if (SecureStore.has(activity, SecureStore.KEY_OPENAI)) Ui.GREEN else Ui.TEXT_DIM
            )
        )
        providers.addView(Parts.keyValue(activity, "Segment length", "${Prefs.sttSegmentMs} ms"))
        page.addView(providers)
        page.addView(Ui.spacer(activity, 12f))

        // ---------------------------------------------------------- permissions
        val perms = Ui.card(activity)
        perms.addView(Parts.cardTitle(activity, "Permissions", Ui.ghostButton(activity, "All", Ui.BLUE) {
            activity.navigate("floating")
        }))
        perms.addView(Parts.permissionRow(activity, "Overlay", "Floating bubble + caption layer", OverlayPermission.canDraw(activity)) {
            activity.ensureOverlay { activity.refresh() }
        })
        perms.addView(Parts.permissionRow(activity, "Microphone", "Microphone recognition", activity.hasMicPermission()) {
            activity.ensureMic { activity.refresh() }
        })
        perms.addView(Parts.permissionRow(activity, "Notifications", "Foreground service + quick actions", activity.hasNotificationPermission()) {
            activity.ensureNotifications { activity.refresh() }
        })
        perms.addView(Parts.permissionRow(activity, "Battery exemption", "Prevents OEM task killers", OverlayPermission.isIgnoringBatteryOptimizations(activity)) {
            OverlayPermission.requestBatteryOptimizationExemption(activity)
        })
        page.addView(perms)
        page.addView(Ui.spacer(activity, 12f))

        // ----------------------------------------------------------- utilities
        val tools = Ui.card(activity)
        tools.addView(Parts.cardTitle(activity, "Tools"))
        tools.addView(Ui.settingRow(activity, "Language models", "Check what your device really supports", "Open", Ui.BLUE) {
            activity.navigate("models")
        })
        tools.addView(Ui.settingRow(activity, "Diagnostics", "Engine log, crashes, device info", "Open", Ui.AMBER) {
            activity.navigate("diagnostics")
        })
        tools.addView(Ui.settingRow(activity, "Subtitle style editor", "Fonts, colours, outline, position", "Open", Ui.PURPLE) {
            activity.navigate("style")
        })
        tools.addView(Ui.settingRow(
            activity, "Floating assistant",
            if (FloatingAssistantService.isRunningProcessWide) "Running" else "Stopped",
            if (FloatingAssistantService.isRunningProcessWide) "Manage" else "Activate", Ui.GREEN
        ) { activity.navigate("floating") })
        page.addView(tools)
        page.addView(Ui.spacer(activity, 12f))

        // --------------------------------------------------------------- about
        val about = Ui.card(activity, color = 0xFF15121C.toInt())
        about.addView(Parts.cardTitle(activity, "About AJ Movie AI"))
        about.addView(Ui.caption(activity, "Version 1.0.0 · native Android (Kotlin, no third-party SDKs)"))
        about.addView(Ui.spacer(activity, 8f))
        about.addView(Parts.bulletLine(activity, "No ads, no account, no telemetry. Subtitle files, transcripts and settings stay in app-private storage; API keys are encrypted with Android Keystore.", Ui.GREEN))
        about.addView(Parts.bulletLine(activity, "Speech recognition: Android SpeechRecognizer (on-device when the platform exposes it) or an OpenAI-compatible transcription endpoint you configure.", Ui.TEXT_DIM))
        about.addView(Parts.bulletLine(activity, "Translation: MyMemory (free), LibreTranslate (self-hostable/offline) or any OpenAI-compatible chat endpoint. Fallback: ${Glossary.size()} bundled glossary.", Ui.TEXT_DIM))
        about.addView(Parts.bulletLine(activity, "Known limits: DRM audio cannot be captured; platform recognition is single-shot so captions restart continuously; word-level diarisation is not available from these engines.", Ui.AMBER))
        about.addView(Ui.spacer(activity, 10f))
        about.addView(Ui.ghostButton(activity, "Reset all settings", Ui.RED) {
            alert(activity, "Reset everything?", "This clears settings, position memory and language choices. Saved subtitles stay in the library.") {
                Prefs.resetAll()
                activity.refresh()
            }
        })
        page.addView(about)
        page.addView(Ui.spacer(activity, 24f))
        page.addView(Ui.text(activity, "Built for people who watch films in languages they are still learning.", 11.5f, Ui.TEXT_FAINT))
        return Parts.wrap(activity, page)
    }

    private fun providerLabel(id: String): String = when (id) {
        "libretranslate" -> "LibreTranslate"
        "openai" -> "OpenAI-compatible"
        "offline" -> "Offline glossary"
        else -> "MyMemory (free)"
    }

    private fun alert(activity: MainActivity, title: String, message: String, onOk: () -> Unit) {
        AlertDialog.Builder(activity, android.R.style.Theme_Material_Dialog_Alert)
            .setTitle(title)
            .setMessage(message)
            .setPositiveButton("Continue") { _, _ -> onOk() }
            .setNegativeButton("Cancel", null)
            .show()
    }
}
