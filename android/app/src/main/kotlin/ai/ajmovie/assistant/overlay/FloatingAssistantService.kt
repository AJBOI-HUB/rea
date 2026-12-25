package ai.ajmovie.assistant.overlay

import ai.ajmovie.assistant.app.SessionController
import ai.ajmovie.assistant.capture.ProjectionConsentActivity
import ai.ajmovie.assistant.core.ALog
import ai.ajmovie.assistant.core.AudioSource
import ai.ajmovie.assistant.core.CaptionAssembler
import ai.ajmovie.assistant.core.EngineMode
import ai.ajmovie.assistant.core.EngineStatus
import ai.ajmovie.assistant.core.LanguageCatalog
import ai.ajmovie.assistant.core.Prefs
import ai.ajmovie.assistant.core.SecureStore
import ai.ajmovie.assistant.core.SubtitleCue
import ai.ajmovie.assistant.core.SubtitleLibraryStore
import ai.ajmovie.assistant.ai.TranslationService
import ai.ajmovie.assistant.ui.MainActivity
import ai.ajmovie.assistant.ui.Ui
import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.PixelFormat
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.Toast
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/**
 * Foreground service that owns the floating assistant: the draggable bubble, the expanded
 * control panel and the caption layer, plus the lifetime of the caption session.
 *
 * Lifecycle rules respected here:
 *  - started with `startForegroundService` → `startForeground` immediately (dataSync type);
 *  - microphone / mediaProjection service types are added only when those resources are
 *    actually used, and the mediaProjection type is declared *before* `getMediaProjection`
 *    (required on Android 14+);
 *  - the whole overlay is torn down in `onDestroy`, and MediaProjection is released;
 *  - screen-off pausing and battery-saver behaviour are user controlled.
 */
class FloatingAssistantService : Service(), SessionController.Listener, AssistantPanel.Host {

    companion object {
        const val ACTION_SHOW_PANEL = "ai.ajmovie.action.SHOW_PANEL"
        const val ACTION_HIDE_PANEL = "ai.ajmovie.action.HIDE_PANEL"
        const val ACTION_TOGGLE_PANEL = "ai.ajmovie.action.TOGGLE_PANEL"
        const val ACTION_TOGGLE_CAPTIONS = "ai.ajmovie.action.TOGGLE_CAPTIONS"
        const val ACTION_STOP_CAPTIONS = "ai.ajmovie.action.STOP_CAPTIONS"
        const val ACTION_START_PROJECTION = "ai.ajmovie.action.START_PROJECTION"
        const val ACTION_TOGGLE_SUBTITLES = "ai.ajmovie.action.TOGGLE_SUBTITLES"
        const val ACTION_STOP_SERVICE = "ai.ajmovie.action.STOP_SERVICE"
        const val ACTION_TEST_CAPTIONS = "ai.ajmovie.action.TEST_CAPTIONS"

        const val EXTRA_RESULT_CODE = "result_code"
        const val EXTRA_RESULT_DATA = "result_data"

        const val CHANNEL_ID = "aj_assistant"
        const val NOTIFICATION_ID = 4711

        @Volatile var isRunningProcessWide = false
            private set

        private var pendingProjectionCode = 0
        private var pendingProjectionData: Intent? = null

        fun start(context: Context) {
            val intent = Intent(context, FloatingAssistantService::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun send(context: Context, action: String) {
            val intent = Intent(context, FloatingAssistantService::class.java).setAction(action)
            runCatching {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(intent)
                } else {
                    context.startService(intent)
                }
            }.onFailure { ALog.w("Service", "send($action) failed", it) }
        }

        fun startWithProjection(context: Context, resultCode: Int, data: Intent) {
            pendingProjectionCode = resultCode
            pendingProjectionData = data
            val intent = Intent(context, FloatingAssistantService::class.java)
                .setAction(ACTION_START_PROJECTION)
            runCatching {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(intent)
                } else {
                    context.startService(intent)
                }
            }.onFailure { ALog.e("Service", "startWithProjection failed", it) }
        }

        /** Shows a scripted caption run over whatever is on screen (renderer self-test). */
        fun testCaptions(context: Context) = send(context, ACTION_TEST_CAPTIONS)

        fun stop(context: Context) {
            context.stopService(Intent(context, FloatingAssistantService::class.java))
        }
    }

    private val main = Handler(Looper.getMainLooper())
    private lateinit var windowManager: WindowManager
    private var bubbleView: BubbleView? = null
    private var bubbleParams: WindowManager.LayoutParams? = null
    private var panel: AssistantPanel? = null
    private var panelParams: WindowManager.LayoutParams? = null
    private var subtitleWindow: SubtitleWindow? = null
    private var panelVisible = false
    private var projection: MediaProjection? = null
    private var projectionCallback: MediaProjection.Callback? = null
    private var lastNotificationText = ""
    private var repositionTimer: Runnable? = null
    private var lastLevelPush = 0L
    private var screenReceiver: BroadcastReceiver? = null
    private val io = java.util.concurrent.Executors.newSingleThreadExecutor { r ->
        Thread(r, "aj-caption-test").apply { isDaemon = true }
    }
    private var partialClearRunnable: Runnable? = null
    private var selfTestRunning = false

    private val prefsListener: () -> Unit = {
        main.post {
            subtitleWindow?.setStyle(Prefs.style)
            bubbleView?.setActive(SessionController.isRunning)
            panel?.rebuildAfterPreferenceChange()
            updateNotification(force = true)
        }
    }

    // ------------------------------------------------------------------ lifecycle
    override fun onCreate() {
        super.onCreate()
        windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        ensureNotificationChannel()

        if (!OverlayPermission.canDraw(this)) {
            ALog.w("Service", "overlay permission missing — stopping")
            stopSelf()
            return
        }

        startForegroundCompat(buildNotification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
        isRunningProcessWide = true

        buildBubble()
        buildSubtitleWindow()
        SessionController.addListener(this)
        Prefs.onChange(prefsListener)
        registerScreenReceiver()

        if (Prefs.subtitlesVisible) subtitleWindow?.attach()
        ALog.d("Service", "floating assistant ready")
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_SHOW_PANEL -> showPanel(true)
            ACTION_HIDE_PANEL -> showPanel(false)
            ACTION_TOGGLE_PANEL -> showPanel(!panelVisible)
            ACTION_TOGGLE_CAPTIONS -> toggleCaptions()
            ACTION_STOP_CAPTIONS -> stopCaptions()
            ACTION_TOGGLE_SUBTITLES -> {
                Prefs.subtitlesVisible = !Prefs.subtitlesVisible
                subtitleWindow?.setVisible(Prefs.subtitlesVisible)
                panel?.refreshDynamic(SessionController.currentStatus)
                updateNotification(force = true)
            }
            ACTION_START_PROJECTION -> handleProjectionResult()
            ACTION_TEST_CAPTIONS -> runCaptionSelfTest()
            ACTION_STOP_SERVICE -> {
                stopCaptions()
                stopSelf()
            }
        }
        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        ALog.d("Service", "destroying floating assistant")
        SessionController.removeListener(this)
        runCatching { SessionController.stop() }
        repositionTimer?.let { main.removeCallbacks(it) }
        partialClearRunnable?.let { main.removeCallbacks(it) }
        io.shutdownNow()
        unregisterScreenReceiver()
        releaseProjection()
        subtitleWindow?.detach()
        subtitleWindow = null
        removeBubble()
        removePanel()
        isRunningProcessWide = false
        super.onDestroy()
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        // Keep the assistant alive when the app is swiped away only if captions are running.
        if (!SessionController.isRunning) {
            stopSelf()
        }
        super.onTaskRemoved(rootIntent)
    }

    // --------------------------------------------------------------------- bubble
    private fun bubbleParams(): WindowManager.LayoutParams {
        val size = Ui.dp(this, 62f)
        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        else
            @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_SYSTEM_ALERT
        val params = WindowManager.LayoutParams(
            size, size, type,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        )
        params.gravity = Gravity.TOP or Gravity.START
        val screenW = resources.displayMetrics.widthPixels
        val screenH = resources.displayMetrics.heightPixels
        val savedX = Prefs.bubbleX
        val savedY = Prefs.bubbleY
        params.x = if (savedX >= 0) savedX.coerceIn(0, screenW - size) else screenW - size - Ui.dp(this, 10f)
        params.y = if (savedY >= 0) savedY.coerceIn(0, screenH - size) else (screenH * 0.38f).toInt()
        return params
    }

    private fun buildBubble() {
        val view = BubbleView(this)
        val params = bubbleParams()
        view.setActive(SessionController.isRunning)
        view.setOnTouchListener(BubbleTouchHandler(view, params))
        runCatching {
            windowManager.addView(view, params)
            bubbleView = view
            bubbleParams = params
        }.onFailure { ALog.e("Service", "bubble add failed", it) }
    }

    private fun removeBubble() {
        bubbleView?.let { runCatching { windowManager.removeView(it) } }
        bubbleView = null
        bubbleParams = null
    }

    private inner class BubbleTouchHandler(
        private val view: View,
        private val params: WindowManager.LayoutParams
    ) : View.OnTouchListener {
        private var initialX = 0
        private var initialY = 0
        private var touchX = 0f
        private var touchY = 0f
        private var moved = false
        private var downAt = 0L

        override fun onTouch(v: View, event: MotionEvent): Boolean {
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    initialX = params.x
                    initialY = params.y
                    touchX = event.rawX
                    touchY = event.rawY
                    moved = false
                    downAt = System.currentTimeMillis()
                    return true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = (event.rawX - touchX).toInt()
                    val dy = (event.rawY - touchY).toInt()
                    if (abs(dx) > Ui.dp(this@FloatingAssistantService, 4f) ||
                        abs(dy) > Ui.dp(this@FloatingAssistantService, 4f)
                    ) moved = true
                    if (moved) {
                        params.x = initialX + dx
                        params.y = initialY + dy
                        runCatching { windowManager.updateViewLayout(view, params) }
                    }
                    return true
                }
                MotionEvent.ACTION_UP -> {
                    val heldMs = System.currentTimeMillis() - downAt
                    if (moved) {
                        snapBubbleToEdge(view, params)
                        Prefs.bubbleX = params.x
                        Prefs.bubbleY = params.y
                        if (panelVisible) positionPanel()
                    } else if (heldMs > 500) {
                        toggleCaptions()
                    } else {
                        showPanel(!panelVisible)
                    }
                    return true
                }
            }
            return false
        }
    }

    private fun snapBubbleToEdge(view: View, params: WindowManager.LayoutParams) {
        val screenW = resources.displayMetrics.widthPixels
        val size = view.width.takeIf { it > 0 } ?: Ui.dp(this, 62f)
        val margin = Ui.dp(this, 8f)
        val targetX = if (params.x + size / 2 < screenW / 2) margin else screenW - size - margin
        val startX = params.x
        val steps = 10
        for (i in 1..steps) {
            main.postDelayed({
                params.x = startX + (targetX - startX) * i / steps
                runCatching { windowManager.updateViewLayout(view, params) }
            }, 12L * i)
        }
        params.x = targetX
    }

    // ---------------------------------------------------------------------- panel
    private fun showPanel(show: Boolean) {
        if (show) {
            if (panel == null) {
                val built = AssistantPanel(this, this)
                panel = built
                val width = min(
                    Ui.dp(this, 330f),
                    resources.displayMetrics.widthPixels - Ui.dp(this, 16f)
                )
                val lp = WindowManager.LayoutParams(
                    width,
                    WindowManager.LayoutParams.WRAP_CONTENT,
                    overlayType(),
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                    PixelFormat.TRANSLUCENT
                ).apply { gravity = Gravity.TOP or Gravity.START }
                panelParams = lp
                runCatching {
                    windowManager.addView(built.root, lp)
                }.onFailure { ALog.e("Service", "panel add failed", it) }
            } else {
                panel?.refreshDynamic(SessionController.currentStatus)
            }
            panelVisible = true
            positionPanel()
        } else {
            removePanel()
            panelVisible = false
            // Leaving repositioning mode when the panel closes avoids a stray touchable layer.
            setRepositioning(false)
        }
        updateNotification(force = true)
    }

    private fun positionPanel() {
        val panelView = panel?.root ?: return
        val lp = panelParams ?: return
        val metrics = resources.displayMetrics
        panelView.measure(
            View.MeasureSpec.makeMeasureSpec(lp.width, View.MeasureSpec.EXACTLY),
            View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED)
        )
        val panelH = panelView.measuredHeight.coerceAtMost((metrics.heightPixels * 0.86f).toInt())
        val bubble = bubbleParams ?: return
        val margin = Ui.dp(this, 8f)
        lp.x = if (bubble.x + lp.width / 2 < metrics.widthPixels / 2) margin
        else max(margin, metrics.widthPixels - lp.width - margin)
        lp.y = min(
            max(margin + Ui.dp(this, 30f), bubble.y - Ui.dp(this, 12f)),
            max(margin, metrics.heightPixels - panelH - margin - Ui.dp(this, 8f))
        )
        runCatching { windowManager.updateViewLayout(panelView, lp) }
    }

    private fun removePanel() {
        val view = panel?.root ?: return
        runCatching { windowManager.removeView(view) }
        panel = null
        panelParams = null
    }

    private fun overlayType(): Int =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        else
            @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_SYSTEM_ALERT

    // ------------------------------------------------------------------ subtitles
    private fun buildSubtitleWindow() {
        val window = SubtitleWindow(this)
        window.setStyle(Prefs.style)
        window.onTap = {
            if (!panelVisible) showPanel(true)
        }
        window.setVisible(Prefs.subtitlesVisible)
        subtitleWindow = window
    }

    // ------------------------------------------------------------------- capture
    private fun startCaptions() {
        val source = Prefs.audioSource
        if (source == AudioSource.MIC &&
            checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED
        ) {
            publishError("Microphone permission is not granted. Open AJ Movie AI → Permissions to allow it.")
            openApp("permissions")
            return
        }
        if (source == AudioSource.INTERNAL && projection == null) {
            requestProjection()
            return
        }
        if (source == AudioSource.INTERNAL && SecureStore.get(this, SecureStore.KEY_OPENAI).isBlank()) {
            publishError(
                "Internal audio capture needs a cloud transcription key (Settings → AI providers). " +
                    "Android cannot feed captured playback audio to the on-device recogniser."
            )
            openApp("settings")
            return
        }

        val types = if (source == AudioSource.INTERNAL)
            ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
        else ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
        val typed = startForegroundCompat(buildNotification(), types)
        if (!typed && source == AudioSource.MIC) {
            // Android 14+ only grants microphone access to a foreground service that carries the
            // microphone type, and only allows that start while the app itself is visible.
            publishError(
                "Android blocked the microphone for this background start, so captions would stay " +
                    "empty. Open AJ Movie AI, press Start captions there, then switch back to your " +
                    "film — the assistant keeps running with the microphone in the background."
            )
            bubbleView?.setActive(false)
            panel?.refreshDynamic(status())
            return
        }

        val started = SessionController.start(this, projection)
        bubbleView?.setActive(started)
        panel?.refreshDynamic(SessionController.currentStatus)
        updateNotification(force = true)
    }

    private fun stopCaptions() {
        SessionController.stop()
        bubbleView?.setActive(false)
        subtitleWindow?.clear()
        setRepositioning(false)
        panel?.refreshDynamic(SessionController.currentStatus)
        if (Prefs.subtitlesVisible) subtitleWindow?.attach()
        updateNotification(force = true)
    }

    private fun requestProjection() {
        ALog.d("Service", "requesting MediaProjection consent")
        val intent = Intent(this, ProjectionConsentActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        runCatching { startActivity(intent) }
            .onFailure {
                publishError("Could not open the screen-capture consent dialog. Open the app and try again from Audio source.")
            }
    }

    private fun handleProjectionResult() {
        if (pendingProjectionCode == 0 || pendingProjectionData == null) {
            ALog.w("Service", "no projection result available")
            return
        }
        val resultCode = pendingProjectionCode
        val data = pendingProjectionData!!
        pendingProjectionCode = 0
        pendingProjectionData = null
        if (resultCode != android.app.Activity.RESULT_OK) {
            publishError("Screen-capture consent was declined — internal audio cannot start.")
            return
        }
        // Android 14+: FGS with mediaProjection type must be running *before* getMediaProjection.
        startForegroundCompat(
            buildNotification(),
            ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION or
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
        )
        val manager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        val newProjection = runCatching { manager.getMediaProjection(resultCode, data) }.getOrElse {
            publishError("Could not start screen capture: ${it.message}")
            return
        }
        if (newProjection == null) {
            publishError("Could not start screen capture (empty projection).")
            return
        }
        releaseProjection()
        projection = newProjection
        projectionCallback = object : MediaProjection.Callback() {
            override fun onStop() {
                ALog.w("Service", "MediaProjection stopped by the system")
                main.post { publishError("Screen capture was stopped by Android. Start internal audio again.") }
            }
        }
        newProjection.registerCallback(projectionCallback!!, main)

        Prefs.audioSource = AudioSource.INTERNAL
        val started = SessionController.start(this, projection)
        bubbleView?.setActive(started)
        panel?.rebuildAfterPreferenceChange()
        updateNotification(force = true)
    }

    private fun releaseProjection() {
        runCatching { projectionCallback?.let { projection?.unregisterCallback(it) } }
        runCatching { projection?.stop() }
        projection = null
        projectionCallback = null
    }

    private var externalError: String? = null

    private fun publishError(message: String) {
        // Surface through the same channel as engine errors so the panel banner shows it.
        externalError = message
        panel?.refreshDynamic(status())
        Toast.makeText(this, message, Toast.LENGTH_LONG).show()
        ALog.w("Service", "user-facing error: $message")
    }

    // ------------------------------------------------------- AssistantPanel.Host
    override fun status(): EngineStatus {
        val base = SessionController.currentStatus
        return if (externalError != null && base.error == null) base.copy(error = externalError) else base
    }

    override fun toggleCaptions() {
        externalError = null
        if (SessionController.isRunning) stopCaptions() else startCaptions()
    }

    override fun closePanel() = showPanel(false)

    override fun openApp(screen: String?) {
        val intent = Intent(this, MainActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            if (screen != null) putExtra(MainActivity.EXTRA_SCREEN, screen)
        }
        runCatching { startActivity(intent) }.onFailure {
            ALog.w("Service", "could not open app activity", it)
            Toast.makeText(
                this,
                "Tap the assistant notification to open AJ Movie AI",
                Toast.LENGTH_LONG
            ).show()
        }
    }

    override fun setAudioSource(source: AudioSource) {
        Prefs.audioSource = source
        if (source == AudioSource.INTERNAL && projection == null) requestProjection()
        panel?.rebuildAfterPreferenceChange()
    }

    override fun setEngineMode(mode: EngineMode) {
        Prefs.engineMode = mode
        if (SessionController.isRunning) {
            SessionController.restartWithCurrentSettings(this, projection)
        }
        panel?.rebuildAfterPreferenceChange()
    }

    override fun setAutoDetect(enabled: Boolean) {
        Prefs.autoDetect = enabled
        panel?.refreshDynamic(status())
    }

    override fun setSourceLanguage(code: String) {
        Prefs.sourceLang = code
        if (SessionController.isRunning) SessionController.restartWithCurrentSettings(this, projection)
        panel?.refreshDynamic(status())
    }

    override fun setTargetLanguage(code: String) {
        Prefs.targetLang = code
        panel?.refreshDynamic(status())
    }

    override fun setSubtitlesVisible(visible: Boolean) {
        Prefs.subtitlesVisible = visible
        subtitleWindow?.setVisible(visible)
        updateNotification(force = true)
    }

    override fun applyStylePreset(preset: AssistantPanel.StylePreset) {
        Prefs.style = AssistantPanel.presetStyle(preset)
        subtitleWindow?.setStyle(Prefs.style)
        panel?.refreshDynamic(status())
    }

    override fun openStyleEditor() {
        showPanel(false)
        openApp("style")
    }

    override fun nudgeDelay(deltaMs: Long) {
        Prefs.delayMs = (Prefs.delayMs + deltaMs).coerceIn(-10_000, 10_000)
        panel?.refreshDynamic(status())
    }

    override fun saveTranscript(vtt: Boolean) {
        val cues = SessionController.sessionTranscript()
        if (cues.isEmpty()) {
            Toast.makeText(this, "No captions captured yet", Toast.LENGTH_SHORT).show()
            return
        }
        val entry = SubtitleLibraryStore.save(
            this,
            title = "Live session",
            cues = cues,
            sourceLang = Prefs.sourceLang,
            targetLang = Prefs.targetLang.ifBlank { null },
            format = if (vtt) "vtt" else "srt"
        )
        Toast.makeText(this, "Saved ${entry.cueCount} lines to Subtitle library", Toast.LENGTH_LONG).show()
    }

    override fun openTranscript() {
        showPanel(false)
        openApp("transcript")
    }

    override fun beginReposition() {
        showPanel(false)
        setRepositioning(true)
        Toast.makeText(
            this,
            "Drag the caption to reposition · it reverts to click-through in 10s",
            Toast.LENGTH_LONG
        ).show()
        repositionTimer?.let { main.removeCallbacks(it) }
        partialClearRunnable?.let { main.removeCallbacks(it) }
        io.shutdownNow()
        val timer = Runnable { setRepositioning(false) }
        repositionTimer = timer
        main.postDelayed(timer, 10_000)
    }

    override fun setRepositioning(active: Boolean) {
        if (active) subtitleWindow?.attach()
        subtitleWindow?.setEditable(active)
    }

    override fun requestInternalAudio() {
        Prefs.audioSource = AudioSource.INTERNAL
        if (projection == null) requestProjection()
        panel?.rebuildAfterPreferenceChange()
    }

    // ---------------------------------------------------- SessionController.Listener
    override fun onStatusChanged(status: EngineStatus) {
        main.post {
            bubbleView?.setActive(status.running)
            val now = System.currentTimeMillis()
            if (now - lastLevelPush > 90) {
                bubbleView?.setLevel(status.level)
                panel?.refreshDynamic(status)
                lastLevelPush = now
            }
            updateNotification(force = false)
        }
    }

    override fun onCue(cue: SubtitleCue) {
        main.post {
            if (Prefs.subtitlesVisible) {
                subtitleWindow?.showCue(cue, null)
                scheduleCueClear(cue)
            }
            panel?.refreshDynamic(SessionController.currentStatus)
        }
    }

    override fun onPartial(text: String) {
        main.post {
            if (!Prefs.subtitlesVisible || !SessionController.isRunning) return@post
            subtitleWindow?.showCue(null, text)
            // A recogniser that stops sending partials (silence, engine hiccup) must not leave a
            // frozen hypothesis on screen: drop it after a couple of seconds.
            partialClearRunnable?.let { main.removeCallbacks(it) }
            val runnable = Runnable { subtitleWindow?.clear() }
            partialClearRunnable = runnable
            main.postDelayed(runnable, 2600L)
        }
    }


    // ------------------------------------------------------------- caption self-test
    override fun testCaptions() = runCaptionSelfTest()

    /**
     * Draws a scripted caption run through the real renderer (same window, same canvas, same
     * style resolution, same translator), so the overlay can be verified in ten seconds without
     * having to start a recognition session first. Announced as a test on screen and in a toast;
     * it never writes to the session transcript.
     */
    private fun runCaptionSelfTest() {
        if (selfTestRunning) return
        if (!OverlayPermission.canDraw(this)) {
            publishError("Overlay permission is required to show captions.")
            return
        }
        if (SessionController.isRunning) {
            toast("Stop the live captions first, then run the test.")
            return
        }
        selfTestRunning = true
        val target = Prefs.targetLang.ifBlank { "fr-FR" }
        val assembler = CaptionAssembler(
            sessionStartMs = System.currentTimeMillis(),
            sourceLanguage = { "en-US" },
            targetLanguage = { target },
            autoDetect = { false }
        )
        val script = listOf(
            "AJ Movie AI caption test — line one.",
            "Captions sit above any app, wherever you moved them.",
            "Style, size and colours come from your subtitle settings.",
            "Translations use the provider you selected."
        )
        val started = System.currentTimeMillis()
        val cues = script.mapIndexedNotNull { index, line ->
            assembler.final(line, "en-US", started + index * 1800L + 1000L)
        }
        val translator = TranslationService.forSelection(
            selected = Prefs.translator,
            libreUrl = Prefs.libreUrl,
            libreKey = SecureStore.get(this, SecureStore.KEY_LIBRE),
            openAiBase = Prefs.openAiBase,
            openAiKey = SecureStore.get(this, SecureStore.KEY_OPENAI),
            chatModel = Prefs.chatModel,
            myMemoryEmail = Prefs.myMemoryEmail
        )
        subtitleWindow?.setVisible(true)
        toast("Caption self-test — watch the screen")
        ALog.d("Service", "caption self-test: ${cues.size} cues, target=$target")

        cues.forEachIndexed { index, cue ->
            main.postDelayed({
                if (!selfTestRunning) return@postDelayed
                subtitleWindow?.showCue(cue, null)
                io.execute {
                    val result = runCatching { translator.translateBlocking(cue.text, "en-US", target) }
                        .getOrNull() ?: return@execute
                    val updated = assembler.withTranslation(cue, result.text, result.error)
                    if (updated != null) main.post { subtitleWindow?.showCue(updated, null) }
                }
            }, index * 1800L)
        }
        main.postDelayed({
            selfTestRunning = false
            subtitleWindow?.clear()
            subtitleWindow?.setVisible(Prefs.subtitlesVisible)
            runCatching { translator.shutdown() }
            ALog.d("Service", "caption self-test finished")
        }, cues.size * 1800L + 1800L)
    }

    private fun toast(message: String) {
        runCatching { Toast.makeText(this, message, Toast.LENGTH_SHORT).show() }
    }

    private var clearRunnable: Runnable? = null

    private fun scheduleCueClear(cue: SubtitleCue) {
        clearRunnable?.let { main.removeCallbacks(it) }
        partialClearRunnable?.let { main.removeCallbacks(it) }
        val holdMs = max(1600L, cue.endMs - cue.startMs + 1200L)
        val runnable = Runnable { subtitleWindow?.clear() }
        clearRunnable = runnable
        main.postDelayed(runnable, holdMs)
    }

    // ------------------------------------------------------------- notification
    private fun ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = getSystemService(NotificationManager::class.java)
        val channel = NotificationChannel(
            CHANNEL_ID,
            "Floating assistant",
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = "Floating assistant and live subtitle engine"
            setShowBadge(false)
            enableVibration(false)
            lockscreenVisibility = Notification.VISIBILITY_SECRET
        }
        nm.createNotificationChannel(channel)
    }

    private fun buildNotification(): Notification {
        val status = status()
        val title = if (status.running) "AJ Movie AI · captions running" else "AJ Movie AI · assistant ready"
        val text = when {
            status.error != null -> status.error
            status.running -> "${status.detail} · ${status.captionsThisSession} captions"
            else -> "Tap to open · floating bubble is active"
        }
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
            Notification.Builder(this, CHANNEL_ID)
        else
            @Suppress("DEPRECATION") Notification.Builder(this)
        builder
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(Notification.BigTextStyle().bigText(text))
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(
                PendingIntent.getActivity(
                    this, 1,
                    Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
                    pendingFlags()
                )
            )
            .addAction(
                Notification.Action.Builder(
                    null,
                    if (status.running) "Stop captions" else "Start captions",
                    servicePendingIntent(if (status.running) ACTION_STOP_CAPTIONS else ACTION_TOGGLE_CAPTIONS)
                ).build()
            )
            .addAction(
                Notification.Action.Builder(
                    null,
                    if (Prefs.subtitlesVisible) "Hide subtitles" else "Show subtitles",
                    servicePendingIntent(ACTION_TOGGLE_SUBTITLES)
                ).build()
            )
            .addAction(
                Notification.Action.Builder(null, "Stop assistant", servicePendingIntent(ACTION_STOP_SERVICE)).build()
            )
        return builder.build()
    }

    private fun pendingFlags(): Int =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M)
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        else PendingIntent.FLAG_UPDATE_CURRENT

    private fun servicePendingIntent(action: String): PendingIntent =
        PendingIntent.getService(this, action.hashCode(), Intent(this, FloatingAssistantService::class.java).setAction(action), pendingFlags())

    /**
     * Starts (or re-types) the foreground notification.
     *
     * Returns false when Android refused the requested service type and we fell back to an
     * untyped notification. That distinction matters on Android 14: a microphone capture that
     * runs without the microphone type receives silence, so the caller must tell the user
     * instead of running a session that can never produce a caption.
     */
    private fun startForegroundCompat(notification: Notification, type: Int): Boolean {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && type != 0) {
            var typedOk = false
            runCatching { startForeground(NOTIFICATION_ID, notification, type) }
                .onSuccess { typedOk = true }
                .onFailure {
                    ALog.w("Service", "typed startForeground($type) refused by the OS", it)
                    runCatching { startForeground(NOTIFICATION_ID, notification) }
                }
            return typedOk
        }
        startForeground(NOTIFICATION_ID, notification)
        return true
    }

    private fun updateNotification(force: Boolean) {
        val status = status()
        val text = "${status.running}|${status.detail}|${status.captionsThisSession}|${status.error}|${Prefs.subtitlesVisible}"
        if (!force && text == lastNotificationText) return
        lastNotificationText = text
        runCatching {
            val nm = getSystemService(NotificationManager::class.java)
            nm.notify(NOTIFICATION_ID, buildNotification())
        }
    }

    // ------------------------------------------------------------ screen receiver
    private fun registerScreenReceiver() {
        if (!Prefs.pauseOnScreenOff) return
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(context: Context?, intent: Intent?) {
                when (intent?.action) {
                    Intent.ACTION_SCREEN_OFF -> {
                        if (SessionController.isRunning) {
                            SessionController.setSubtitlesPaused(true)
                            subtitleWindow?.clear()
                        }
                    }
                    Intent.ACTION_SCREEN_ON -> {
                        if (SessionController.isRunning) SessionController.setSubtitlesPaused(false)
                    }
                }
            }
        }
        val filter = IntentFilter().apply {
            addAction(Intent.ACTION_SCREEN_OFF)
            addAction(Intent.ACTION_SCREEN_ON)
        }
        runCatching { registerReceiver(receiver, filter) }
        screenReceiver = receiver
    }

    private fun unregisterScreenReceiver() {
        screenReceiver?.let { runCatching { unregisterReceiver(it) } }
        screenReceiver = null
    }
}
