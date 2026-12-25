package ai.ajmovie.assistant.ui.screens

import ai.ajmovie.assistant.app.SessionController
import ai.ajmovie.assistant.core.Prefs
import ai.ajmovie.assistant.overlay.FloatingAssistantService
import ai.ajmovie.assistant.overlay.OverlayPermission
import ai.ajmovie.assistant.ui.MainActivity
import ai.ajmovie.assistant.ui.Parts
import ai.ajmovie.assistant.ui.Ui
import android.view.View
import android.widget.LinearLayout

/** Overlay setup, service control and the gesture map. */
object FloatingSetupScreen {

    fun build(activity: MainActivity): View {
        val page = Parts.page(activity)
        page.addView(
            Parts.appBar(
                activity, "Floating assistant",
                "Overlay permissions, service state and gestures",
                onBack = { activity.goBack() }
            )
        )
        page.addView(Ui.spacer(activity, 16f))

        val live = FloatingAssistantService.isRunningProcessWide
        val statusCard = Ui.card(activity)
        statusCard.addView(
            Parts.hero(
                activity, if (live) "active" else "offline",
                if (live) "Bubble is floating" else "Assistant is not running",
                if (live) "Switch to any app and tap the bubble to open the control panel."
                else "Activate to add the draggable bubble and caption layer above every app."
            )
        )
        statusCard.addView(Ui.spacer(activity, 12f))
        val buttons = LinearLayout(activity).apply { orientation = LinearLayout.HORIZONTAL }
        buttons.addView(
            Ui.pill(activity, if (live) "Open panel" else "Activate", primary = true) {
                if (live) {
                    FloatingAssistantService.send(activity, FloatingAssistantService.ACTION_SHOW_PANEL)
                    activity.moveTaskToBack(true)
                } else activity.startFloatingAssistant()
            }, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        )
        buttons.addView(Ui.horizontalSpacer(activity, 8f))
        buttons.addView(Ui.ghostButton(activity, "Stop assistant", Ui.RED) { activity.stopFloatingAssistant() })
        statusCard.addView(buttons)
        page.addView(statusCard)
        page.addView(Ui.spacer(activity, 12f))

        val perms = Ui.card(activity)
        perms.addView(Parts.cardTitle(activity, "Permissions"))
        perms.addView(
            Parts.permissionRow(
                activity, "Display over other apps",
                "SYSTEM_ALERT_WINDOW — the bubble and caption layer",
                OverlayPermission.canDraw(activity)
            ) { activity.ensureOverlay { activity.refresh() } }
        )
        perms.addView(
            Parts.permissionRow(
                activity, "Microphone",
                "RECORD_AUDIO — microphone recognition mode",
                activity.hasMicPermission()
            ) { activity.ensureMic { activity.refresh() } }
        )
        perms.addView(
            Parts.permissionRow(
                activity, "Notifications",
                "Foreground service notification with quick actions",
                activity.hasNotificationPermission()
            ) { activity.ensureNotifications { activity.refresh() } }
        )
        perms.addView(
            Parts.permissionRow(
                activity, "Battery optimisation",
                "Exempt AJ so the caption service is not frozen",
                OverlayPermission.isIgnoringBatteryOptimizations(activity)
            ) { OverlayPermission.requestBatteryOptimizationExemption(activity) }
        )
        page.addView(perms)
        page.addView(Ui.spacer(activity, 12f))

        val gestures = Ui.card(activity)
        gestures.addView(Parts.cardTitle(activity, "Gestures"))
        gestures.addView(Parts.bulletLine(activity, "Tap the bubble → open/close the control panel"))
        gestures.addView(Parts.bulletLine(activity, "Drag the bubble → move it; it snaps to the nearest edge and remembers the position"))
        gestures.addView(Parts.bulletLine(activity, "Long-press the bubble → start or stop captions instantly"))
        gestures.addView(Parts.bulletLine(activity, "Tap a caption line → open the panel (captions stay click-through while you watch)"))
        gestures.addView(Parts.bulletLine(activity, "Panel → “Move caption” → drag the caption anywhere, it reverts to click-through after 10 s"))
        page.addView(gestures)
        page.addView(Ui.spacer(activity, 12f))

        val captionCard = Ui.card(activity)
        captionCard.addView(Parts.cardTitle(activity, "Caption layer"))
        captionCard.addView(Ui.switchRow(
            activity, "Show captions overlay", "Turn off to watch without captions while the engine keeps listening",
            Prefs.subtitlesVisible
        ) { visible ->
            Prefs.subtitlesVisible = visible
            FloatingAssistantService.send(activity, FloatingAssistantService.ACTION_TOGGLE_SUBTITLES)
            activity.refresh()
        })
        captionCard.addView(Ui.divider(activity, 0x14))
        captionCard.addView(Ui.switchRow(
            activity, "Pause when screen turns off", "Saves battery and stops recognition while the phone sleeps",
            Prefs.pauseOnScreenOff
        ) { Prefs.pauseOnScreenOff = it })
        captionCard.addView(Ui.divider(activity, 0x14))
        captionCard.addView(Ui.switchRow(
            activity, "Battery saver", "Longer audio segments, fewer network calls, larger network timeout tolerance",
            Prefs.batterySaver
        ) { enabled ->
            Prefs.batterySaver = enabled
            Prefs.sttSegmentMs = if (enabled) 6500 else 4200
            activity.refresh()
        })
        captionCard.addView(Ui.spacer(activity, 10f))
        captionCard.addView(Ui.ghostButton(activity, "Reset bubble position", Ui.TEXT_DIM) {
            Prefs.bubbleX = -1
            Prefs.bubbleY = -1
            Prefs.subtitleOffsetY = 0
            Ui.toast(activity, "Bubble and caption positions reset — restart the assistant to apply")
        })
        page.addView(captionCard)
        page.addView(Ui.spacer(activity, 12f))

        val info = Ui.card(activity, color = 0xFF15121C.toInt())
        info.addView(Parts.cardTitle(activity, "Platform realities"))
        info.addView(
            Parts.bulletLine(
                activity,
                "Android 10+ allows internal audio capture only via MediaProjection and only from apps that permit capture. DRM-protected streams always block it.",
                Ui.AMBER
            )
        )
        info.addView(
            Parts.bulletLine(
                activity,
                "Android does not let a captured audio stream be passed to the on-device recogniser, so internal audio uses your cloud transcription endpoint.",
                Ui.TEXT_DIM
            )
        )
        info.addView(
            Parts.bulletLine(
                activity,
                "Some OEM skins kill background services aggressively. Exempting AJ from battery optimisation is the fix.",
                Ui.TEXT_DIM
            )
        )
        page.addView(info)
        page.addView(Ui.spacer(activity, 16f))
        if (SessionController.isRunning) {
            page.addView(Ui.caption(activity, "Session: ${SessionController.currentStatus.detail}", Ui.GREEN))
        }
        return Parts.wrap(activity, page)
    }
}
