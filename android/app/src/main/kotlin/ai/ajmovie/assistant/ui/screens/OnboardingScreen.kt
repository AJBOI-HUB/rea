package ai.ajmovie.assistant.ui.screens

import ai.ajmovie.assistant.core.Prefs
import ai.ajmovie.assistant.ui.MainActivity
import ai.ajmovie.assistant.ui.Parts
import ai.ajmovie.assistant.ui.Ui
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout

/** First-run explainer: what works, what Android will not allow, and how to start. */
object OnboardingScreen {

    fun build(activity: MainActivity): View {
        val page = Parts.page(activity)
        page.gravity = Gravity.CENTER_HORIZONTAL

        page.addView(Ui.spacer(activity, 18f))
        page.addView(
            Ui.text(activity, "AJ", 54f, Ui.PURPLE, Ui.FONT_DISPLAY, Gravity.CENTER).apply { letterSpacing = 0.08f }
        )
        page.addView(Ui.text(activity, "MOVIE AI", 20f, Ui.TEXT, Ui.FONT_MEDIUM, Gravity.CENTER).apply { letterSpacing = 0.34f })
        page.addView(Ui.spacer(activity, 6f))
        page.addView(
            Ui.text(
                activity,
                "Live AI subtitles that float over Netflix, YouTube, Telegram,\nChrome, your gallery — any app on your phone.",
                13f, Ui.TEXT_DIM, Ui.FONT_BODY, Gravity.CENTER
            )
        )
        page.addView(Ui.spacer(activity, 22f))

        val overlayCard = Ui.card(activity)
        overlayCard.addView(Parts.cardTitle(activity, "How it works"))
        overlayCard.addView(Parts.bulletLine(activity, "A draggable bubble floats above every app. Tap it for the control panel, long-press to start or stop captions."))
        overlayCard.addView(Parts.bulletLine(activity, "The engine listens (microphone) or captures internal playback audio where Android allows it, recognises the dialogue and renders styled subtitles on top of the film."))
        overlayCard.addView(Parts.bulletLine(activity, "Translation runs through your chosen provider: free MyMemory by default, LibreTranslate (self-hostable, fully offline on your network) or any OpenAI-compatible endpoint with your own key."))
        page.addView(overlayCard)
        page.addView(Ui.spacer(activity, 12f))

        val honestCard = Ui.card(activity, color = 0xFF15121C.toInt())
        honestCard.addView(Parts.cardTitle(activity, "Straight talk"))
        honestCard.addView(
            Parts.bulletLine(
                activity,
                "Microphone mode works everywhere, but picks up room sound — best with headphones or a quiet room.",
                Ui.TEXT_DIM
            )
        )
        honestCard.addView(
            Parts.bulletLine(
                activity,
                "Internal audio capture needs Android 10+ and the source app must allow it. Netflix, Disney+ and other DRM streams block capture at the OS level — that is Android's rule, not an AJ limitation.",
                Ui.AMBER
            )
        )
        honestCard.addView(
            Parts.bulletLine(
                activity,
                "On-device recognition is free and can run offline, but only for languages your installed speech model supports. The Language models screen checks the truth on your phone.",
                Ui.TEXT_DIM
            )
        )
        honestCard.addView(
            Parts.bulletLine(
                activity,
                "No account, no subscription, no ads. Keys you add stay encrypted in Android Keystore on this device.",
                Ui.GREEN
            )
        )
        page.addView(honestCard)
        page.addView(Ui.spacer(activity, 20f))

        val start = Ui.pill(activity, "Get started", primary = true) {
            Prefs.onboarded = true
            activity.render("home", reset = true)
        }
        start.layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
        page.addView(start)
        page.addView(Ui.spacer(activity, 10f))
        page.addView(Ui.ghostButton(activity, "I have used AJ before — skip", Ui.TEXT_DIM) {
            Prefs.onboarded = true
            activity.render("home", reset = true)
        })
        page.addView(Ui.spacer(activity, 20f))
        return Parts.wrap(activity, page)
    }
}
