package ai.ajmovie.assistant.capture

import ai.ajmovie.assistant.core.ALog
import ai.ajmovie.assistant.core.AudioSource
import ai.ajmovie.assistant.core.Prefs
import ai.ajmovie.assistant.overlay.FloatingAssistantService
import ai.ajmovie.assistant.ui.Ui
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.media.projection.MediaProjectionManager
import android.os.Bundle
import android.view.Gravity
import android.widget.LinearLayout
import android.widget.TextView

/**
 * Invisible helper activity that owns the MediaProjection consent dialog.
 *
 * Android only grants a projection token to an Activity result, and the token is single-use
 * per session — so every internal-audio start goes through here. Once the user approves we
 * hand the result to [FloatingAssistantService], which starts the typed foreground service
 * and then obtains the projection.
 */
class ProjectionConsentActivity : Activity() {

    private val requestCode = 4201

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Minimal visible surface behind the system dialog, so the user knows why it appeared.
        val label = Ui.text(
            this,
            "Allow AJ Movie AI to capture internal audio for live subtitles.",
            13f, Color.WHITE, Ui.FONT_MEDIUM, Gravity.CENTER
        )
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(0xE6000000.toInt())
            setPadding(Ui.dp(this@ProjectionConsentActivity, 24f), 0, Ui.dp(this@ProjectionConsentActivity, 24f), 0)
            addView(label)
        }
        setContentView(root)
        requestProjection()
    }

    private fun requestProjection() {
        val manager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        val intent = manager.createScreenCaptureIntent()
        runCatching { startActivityForResult(intent, requestCode) }.onFailure {
            ALog.e("ProjectionConsent", "cannot show consent dialog", it)
            finish()
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != this.requestCode) {
            finish()
            return
        }
        if (resultCode == RESULT_OK && data != null) {
            Prefs.audioSource = AudioSource.INTERNAL
            FloatingAssistantService.startWithProjection(applicationContext, resultCode, data)
            ALog.d("ProjectionConsent", "projection token granted")
        } else {
            ALog.w("ProjectionConsent", "consent declined")
            Prefs.audioSource = AudioSource.MIC
        }
        finish()
    }
}
