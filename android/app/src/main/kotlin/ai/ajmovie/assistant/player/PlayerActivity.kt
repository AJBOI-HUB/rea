package ai.ajmovie.assistant.player

import ai.ajmovie.assistant.ai.TranslationService
import ai.ajmovie.assistant.core.ALog
import ai.ajmovie.assistant.core.Exporter
import ai.ajmovie.assistant.core.LanguageCatalog
import ai.ajmovie.assistant.core.Prefs
import ai.ajmovie.assistant.core.SecureStore
import ai.ajmovie.assistant.core.SubtitleCue
import ai.ajmovie.assistant.core.SubtitleFormats
import ai.ajmovie.assistant.core.SubtitleStyle
import ai.ajmovie.assistant.core.SubtitleLibraryStore
import ai.ajmovie.assistant.core.SubtitleMode
import ai.ajmovie.assistant.overlay.SubtitleCanvas
import ai.ajmovie.assistant.ui.LibraryPicker
import ai.ajmovie.assistant.ui.Ui
import ai.ajmovie.assistant.ui.MainActivity
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.graphics.Color
import android.media.MediaPlayer
import android.net.Uri
import android.os.Bundle
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.MotionEvent
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.SeekBar
import android.widget.TextView
import java.util.concurrent.Executors

/**
 * Local movie player with real subtitle support.
 *
 * Independent from the floating assistant: it opens any video the Storage Access Framework
 * grants, plays it with MediaPlayer on a SurfaceView, renders SRT/VTT with the same styled
 * canvas as the overlay, and can translate or re-export the subtitles it loaded.
 */
class PlayerActivity : Activity() {

    companion object {
        const val EXTRA_TITLE = "title"
        const val EXTRA_SUBTITLE_URI = "subtitle_uri"
        private const val PICK_SUBTITLE = 2001
    }

    private lateinit var root: FrameLayout
    private lateinit var surfaceView: SurfaceView
    private lateinit var subtitleCanvas: SubtitleCanvas
    private lateinit var controlsTop: LinearLayout
    private lateinit var controlsBottom: LinearLayout
    private lateinit var seekBar: SeekBar
    private lateinit var positionLabel: TextView
    private lateinit var durationLabel: TextView
    private lateinit var playButton: TextView
    private lateinit var subtitleButton: TextView
    private lateinit var errorBanner: TextView

    private var player: MediaPlayer? = null
    private var videoUri: Uri? = null
    private var title: String = "Local video"
    private var durationMs: Long = 0
    private var resumeAtMs: Long = 0
    private var cues: List<SubtitleCue> = emptyList()
    private var subtitleName: String? = null
    private var subtitleOffsetMs: Long = 0
    private var controlsVisible = true
    private var prepared = false
    private var speed = 1.0f
    private var translating = false
    private val subtitleStyle: SubtitleStyle get() = Prefs.style

    private val main = Handler(Looper.getMainLooper())
    private val io = Executors.newSingleThreadExecutor { r -> Thread(r, "aj-player").apply { isDaemon = true } }

    private val ticker = object : Runnable {
        override fun run() {
            updatePlaybackState()
            main.postDelayed(this, 120)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        buildUi()
        videoUri = intent?.data
        if (videoUri == null) {
            Ui.toast(this, "Open a video from the AJ Movie AI library")
            finish()
            return
        }
        title = intent?.getStringExtra(EXTRA_TITLE)
            ?: SubtitleLibraryStore.queryDisplayName(this, videoUri!!)
            ?: "Local video"
        intent?.getStringExtra(EXTRA_SUBTITLE_URI)?.let { loadSubtitle(Uri.parse(it)) }
        resumeAtMs = Prefs.recentVideos().firstOrNull { it.uri == videoUri.toString() }?.lastPositionMs ?: 0
        startPlayback()
    }

    // ------------------------------------------------------------------- UI
    private fun buildUi() {
        root = FrameLayout(this).apply { setBackgroundColor(Color.BLACK) }
        surfaceView = SurfaceView(this)
        root.addView(surfaceView, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))

        subtitleCanvas = SubtitleCanvas(this).apply {
            applyStyle(subtitleStyle)
            onTap = { showSubtitleMenu() }
        }
        root.addView(subtitleCanvas, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT).apply {
            gravity = Gravity.BOTTOM
            bottomMargin = Ui.dp(this@PlayerActivity, 96f)
            leftMargin = Ui.dp(this@PlayerActivity, 8f)
            rightMargin = Ui.dp(this@PlayerActivity, 8f)
        })

        errorBanner = Ui.text(this, "", 12.5f, 0xFFFDE68A.toInt()).apply {
            setPadding(Ui.dp(this@PlayerActivity, 14f), Ui.dp(this@PlayerActivity, 10f), Ui.dp(this@PlayerActivity, 14f), Ui.dp(this@PlayerActivity, 10f))
            background = Ui.rounded(0xCC2A1E00.toInt(), Ui.dp(this@PlayerActivity, 12f))
            visibility = View.GONE
        }
        root.addView(errorBanner, FrameLayout.LayoutParams(FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT).apply {
            gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
            topMargin = Ui.dp(this@PlayerActivity, 78f)
        })

        controlsTop = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(Ui.dp(this@PlayerActivity, 12f), Ui.dp(this@PlayerActivity, 12f), Ui.dp(this@PlayerActivity, 12f), Ui.dp(this@PlayerActivity, 8f))
            background = Ui.gradient(0xCC000000.toInt(), 0x00000000, 0)
        }
        controlsTop.addView(Ui.iconButton(this, "←", 38f) { finishPlayback() })
        controlsTop.addView(Ui.horizontalSpacer(this, 10f))
        val titleView = Ui.text(this, title, 14f, Ui.TEXT, Ui.FONT_MEDIUM)
        titleView.maxLines = 1
        controlsTop.addView(titleView, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        controlsTop.addView(Ui.ghostButton(this, "Fullscreen", Ui.BLUE) { toggleFullscreen() })
        root.addView(controlsTop, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT).apply {
            gravity = Gravity.TOP
        })

        controlsBottom = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(Ui.dp(this@PlayerActivity, 14f), Ui.dp(this@PlayerActivity, 10f), Ui.dp(this@PlayerActivity, 14f), Ui.dp(this@PlayerActivity, 14f))
            background = Ui.gradient(0x00000000, 0xE6000000.toInt(), 0)
        }
        val timeRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        positionLabel = Ui.text(this, "0:00", 11f, Ui.TEXT_DIM, Ui.FONT_MONO)
        durationLabel = Ui.text(this, "0:00", 11f, Ui.TEXT_DIM, Ui.FONT_MONO, Gravity.END)
        timeRow.addView(positionLabel, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        timeRow.addView(durationLabel)
        controlsBottom.addView(timeRow)
        seekBar = SeekBar(this).apply {
            progressTintList = android.content.res.ColorStateList.valueOf(Ui.PURPLE)
            thumbTintList = android.content.res.ColorStateList.valueOf(Ui.BLUE)
            progressBackgroundTintList = android.content.res.ColorStateList.valueOf(0xFF2A2A38.toInt())
            setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
                override fun onProgressChanged(seekBar: SeekBar?, progress: Int, fromUser: Boolean) {
                    if (fromUser) positionLabel.text = formatTime(progress.toLong())
                }
                override fun onStartTrackingTouch(seekBar: SeekBar?) {}
                override fun onStopTrackingTouch(seekBar: SeekBar?) {
                    player?.seekTo(seekBar?.progress ?: 0)
                }
            })
        }
        controlsBottom.addView(seekBar)

        val buttons = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, Ui.dp(this@PlayerActivity, 6f), 0, 0)
        }
        buttons.addView(Ui.iconButton(this, "−10", 42f) { seekBy(-10_000) })
        buttons.addView(Ui.horizontalSpacer(this, 8f))
        playButton = Ui.iconButton(this, "❚❚", 54f) { togglePlay() }
        buttons.addView(playButton)
        buttons.addView(Ui.horizontalSpacer(this, 8f))
        buttons.addView(Ui.iconButton(this, "+10", 42f) { seekBy(10_000) })
        buttons.addView(View(this), LinearLayout.LayoutParams(0, 1, 1f))
        buttons.addView(Ui.ghostButton(this, "1.0×", Ui.TEXT_DIM) { showSpeedMenu() })
        buttons.addView(Ui.horizontalSpacer(this, 6f))
        subtitleButton = Ui.ghostButton(this, "Subtitles", Ui.PURPLE) { showSubtitleMenu() }
        buttons.addView(subtitleButton)
        controlsBottom.addView(buttons)
        root.addView(controlsBottom, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT).apply {
            gravity = Gravity.BOTTOM
        })

        root.setOnTouchListener { _, event ->
            if (event.action == MotionEvent.ACTION_UP) toggleControls()
            false
        }
        setContentView(root)
    }

    private fun toggleControls() {
        controlsVisible = !controlsVisible
        val alpha = if (controlsVisible) 1f else 0f
        controlsTop.animate().alpha(alpha).setDuration(180).start()
        controlsBottom.animate().alpha(alpha).setDuration(180).start()
        subtitleCanvas.animate().translationY(if (controlsVisible) 0f else Ui.dpf(this, 60f)).setDuration(180).start()
    }

    // -------------------------------------------------------------- playback
    private fun startPlayback() {
        val uri = videoUri ?: run {
            showError("No video selected")
            return
        }
        try {
            player = MediaPlayer().apply {
                setDataSource(this@PlayerActivity, uri)
                setOnPreparedListener { mp ->
                    prepared = true
                    durationMs = mp.duration.toLong()
                    durationLabel.text = formatTime(durationMs)
                    seekBar.max = durationMs.toInt().coerceAtLeast(1)
                    if (resumeAtMs > 0 && resumeAtMs < durationMs - 3000) {
                        mp.seekTo(resumeAtMs.toInt())
                        showTransientMessage("Resumed at ${formatTime(resumeAtMs)}")
                    }
                    mp.start()
                    applySpeed()
                    main.post(ticker)
                    logTracks(mp)
                }
                setOnCompletionListener {
                    savePosition(durationMs)
                    playButton.text = "▶"
                }
                setOnErrorListener { _, what, extra ->
                    showError("Playback error ($what/$extra) — the file may use an unsupported codec")
                    true
                }
                setOnVideoSizeChangedListener { _, w, h -> ALog.d("Player", "video ${w}x$h") }
            }
            surfaceView.holder.addCallback(object : SurfaceHolder.Callback {
                override fun surfaceCreated(holder: SurfaceHolder) {
                    player?.setDisplay(holder)
                }
                override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {}
                override fun surfaceDestroyed(holder: SurfaceHolder) {}
            })
            if (surfaceView.holder.surface?.isValid == true) player?.setDisplay(surfaceView.holder)
            player?.prepareAsync()
        } catch (e: Exception) {
            ALog.e("Player", "cannot open video", e)
            showError("Cannot open this video: ${e.message}")
        }
    }

    private fun logTracks(mp: MediaPlayer) {
        runCatching {
            val info = mp.trackInfo ?: return
            val summary = info.filterNotNull().mapNotNull { track ->
                val lang = runCatching { track.language }.getOrNull() ?: "und"
                when (track.trackType) {
                    MediaPlayer.TrackInfo.MEDIA_TRACK_TYPE_AUDIO -> "audio:$lang"
                    MediaPlayer.TrackInfo.MEDIA_TRACK_TYPE_VIDEO -> "video"
                    MediaPlayer.TrackInfo.MEDIA_TRACK_TYPE_SUBTITLE -> "subtitle:$lang"
                    else -> null
                }
            }.joinToString(", ")
            ALog.d("Player", "tracks: $summary")
        }
    }

    private fun applySpeed() {
        runCatching { player?.playbackParams = player!!.playbackParams.setSpeed(speed) }
    }

    private fun togglePlay() {
        val mp = player ?: return
        if (mp.isPlaying) {
            mp.pause()
            playButton.text = "▶"
            savePosition(mp.currentPosition.toLong())
        } else {
            mp.start()
            applySpeed()
            playButton.text = "❚❚"
        }
    }

    private fun seekBy(deltaMs: Long) {
        val mp = player ?: return
        val target = (mp.currentPosition.toLong() + deltaMs).coerceIn(0L, durationMs)
        mp.seekTo(target.toInt())
    }

    private fun updatePlaybackState() {
        val mp = player ?: return
        if (!prepared) return
        runCatching {
            val pos = mp.currentPosition.toLong()
            seekBar.progress = pos.toInt()
            positionLabel.text = formatTime(pos)
            playButton.text = if (mp.isPlaying) "❚❚" else "▶"
            val cue = SubtitleFormats.cueAt(cues, pos, subtitleOffsetMs + Prefs.delayMs)
            subtitleCanvas.setCue(cue)
            subtitleCanvas.applyStyle(subtitleStyle)
        }
    }

    private fun savePosition(positionMs: Long) {
        videoUri?.let { Prefs.updateRecentProgress(it.toString(), positionMs, durationMs) }
    }

    private fun finishPlayback() {
        player?.let { savePosition(it.currentPosition.toLong()); runCatching { it.stop() } }
        finish()
    }

    override fun onPause() {
        super.onPause()
        player?.let {
            if (it.isPlaying) it.pause()
            savePosition(it.currentPosition.toLong())
        }
        playButton.text = "▶"
        main.removeCallbacks(ticker)
    }

    override fun onResume() {
        super.onResume()
        if (prepared) main.post(ticker)
    }

    override fun onDestroy() {
        main.removeCallbacks(ticker)
        runCatching { player?.release() }
        player = null
        io.shutdownNow()
        super.onDestroy()
    }

    // ------------------------------------------------------------- subtitles
    private fun showSubtitleMenu() {
        val options = mutableListOf<String>()
        options.add("Load subtitle file (SRT/VTT)")
        options.add("Choose from library")
        options.add(if (cues.isEmpty()) "No subtitles loaded" else "Remove subtitles (${cues.size} cues)")
        options.add("Translate to ${LanguageCatalog.label(Prefs.targetLang.ifBlank { "not set" })}")
        options.add("Sync earlier (−0.5 s)")
        options.add("Sync later (+0.5 s)")
        options.add("Save subtitles (SRT) to Downloads")
        options.add("Subtitle style editor")
        AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert)
            .setTitle("Subtitles")
            .setItems(options.toTypedArray()) { _, which ->
                when (which) {
                    0 -> pickSubtitleFile()
                    1 -> LibraryPicker.show(this) { entry -> loadFromLibrary(entry) }
                    2 -> { cues = emptyList(); subtitleName = null; subtitleCanvas.clear(); Ui.toast(this, "Subtitles removed") }
                    3 -> translateSubtitles()
                    4 -> { subtitleOffsetMs -= 500; Ui.toast(this, "Offset ${subtitleOffsetMs / 1000.0}s") }
                    5 -> { subtitleOffsetMs += 500; Ui.toast(this, "Offset ${subtitleOffsetMs / 1000.0}s") }
                    6 -> exportSrt()
                    7 -> startActivity(Intent(this, MainActivity::class.java).putExtra(MainActivity.EXTRA_SCREEN, "style"))
                }
            }
            .show()
    }

    private fun pickSubtitleFile() {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "*/*"
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        startActivityForResult(intent, PICK_SUBTITLE)
    }

    private fun loadFromLibrary(entry: ai.ajmovie.assistant.core.LibraryEntry) {
        val loaded = SubtitleLibraryStore.read(this, entry)
        if (loaded.isEmpty()) {
            Ui.toast(this, "That entry has no cues")
            return
        }
        cues = loaded
        subtitleName = entry.title
        subtitleButton.text = "Subs ${loaded.size}"
        Ui.toast(this, "Loaded ${loaded.size} cues from library")
    }

    private fun loadSubtitle(uri: Uri) {
        io.execute {
            val text = runCatching {
                contentResolver.openInputStream(uri)?.use { it.readBytes().toString(Charsets.UTF_8) }
            }.getOrNull()
            if (text == null) {
                runOnUiThread { Ui.toast(this, "Could not read that subtitle file") }
                return@execute
            }
            val name = SubtitleLibraryStore.queryDisplayName(this, uri) ?: "subtitle"
            val parsed = SubtitleFormats.parse(text, name)
            runOnUiThread {
                if (parsed.cues.isEmpty()) {
                    showError("No cues found in $name — the file may use an unsupported format")
                } else {
                    cues = parsed.cues
                    subtitleName = name
                    subtitleButton.text = "Subs ${parsed.cues.size}"
                    Ui.toast(this, "Loaded ${parsed.cues.size} cues · ${name}")
                }
            }
        }
    }

    private fun translateSubtitles() {
        val target = Prefs.targetLang
        if (target.isBlank()) {
            Ui.toast(this, "Pick a translation language in AJ Movie AI → Languages")
            return
        }
        if (cues.isEmpty()) {
            Ui.toast(this, "Load subtitles first")
            return
        }
        if (translating) return
        translating = true
        showTransientMessage("Translating ${cues.size} cues to ${LanguageCatalog.label(target)}…")
        val snapshot = cues
        io.execute {
            val service = TranslationService.forSelection(
                Prefs.translator, Prefs.libreUrl, SecureStore.get(this, SecureStore.KEY_LIBRE),
                Prefs.openAiBase, SecureStore.get(this, SecureStore.KEY_OPENAI),
                Prefs.chatModel, Prefs.myMemoryEmail
            )
            var failures = 0
            val translated = snapshot.map { cue ->
                if (cue.translation != null) cue else {
                    val result = service.translateBlocking(cue.text, Prefs.sourceLang, target)
                    if (result.error != null) failures++
                    cue.copy(translation = if (result.error == null) result.text else null)
                }
            }
            service.shutdown()
            runOnUiThread {
                translating = false
                cues = translated
                val mode = if (Prefs.style.mode == SubtitleMode.ORIGINAL) SubtitleMode.BOTH else Prefs.style.mode
                Prefs.style = Prefs.style.copy(mode = mode)
                subtitleCanvas.applyStyle(Prefs.style)
                showTransientMessage(
                    if (failures == 0) "Translated ${translated.size} cues"
                    else "Translated ${translated.size - failures} cues · $failures failed (provider limit?)"
                )
            }
        }
    }

    private fun exportSrt() {
        if (cues.isEmpty()) {
            Ui.toast(this, "Nothing to export")
            return
        }
        val base = title.substringBeforeLast('.').replace(Regex("[^A-Za-z0-9 _-]"), "_")
        val result = Exporter.exportSubtitles(
            this, "$base.srt", SubtitleFormats.toSrt(cues),
            "application/x-subrip"
        )
        Ui.toast(this, result.message)
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == PICK_SUBTITLE && resultCode == RESULT_OK) {
            data?.data?.let { loadSubtitle(it) }
        }
    }

    private fun showSpeedMenu() {
        val speeds = listOf(0.5f, 0.75f, 1.0f, 1.25f, 1.5f, 2.0f)
        AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert)
            .setTitle("Playback speed")
            .setItems(speeds.map { "%.2f×".format(it) }.toTypedArray()) { _, which ->
                speed = speeds[which]
                applySpeed()
                Ui.toast(this, "Speed ${"%.2f".format(speed)}×")
            }
            .show()
    }

    private fun toggleFullscreen() {
        val controller = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) window.insetsController else null
        if (controller != null) {
            val hidden = window.decorView.systemUiVisibility and View.SYSTEM_UI_FLAG_HIDE_NAVIGATION != 0
            if (hidden) {
                controller.show(WindowInsets.Type.systemBars())
            } else {
                controller.hide(WindowInsets.Type.systemBars())
                controller.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = if (window.decorView.systemUiVisibility and View.SYSTEM_UI_FLAG_FULLSCREEN != 0)
                0 else (View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY)
        }
    }

    private fun showError(message: String) {
        errorBanner.text = message
        errorBanner.visibility = View.VISIBLE
        ALog.w("Player", message)
    }

    private fun showTransientMessage(message: String) {
        errorBanner.text = message
        errorBanner.visibility = View.VISIBLE
        main.postDelayed({ errorBanner.visibility = View.GONE }, 3200)
    }

    private fun formatTime(ms: Long): String {
        val total = (ms / 1000).coerceAtLeast(0)
        val h = total / 3600
        val m = (total % 3600) / 60
        val s = total % 60
        return if (h > 0) "%d:%02d:%02d".format(h, m, s) else "%d:%02d".format(m, s)
    }
}
