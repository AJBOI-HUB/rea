package ai.ajmovie.assistant.capture

import ai.ajmovie.assistant.core.ALog
import ai.ajmovie.assistant.core.AudioSource
import android.annotation.SuppressLint
import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioPlaybackCaptureConfiguration
import android.media.AudioRecord
import android.media.projection.MediaProjection
import android.os.Build
import java.io.ByteArrayOutputStream
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Real audio capture for both supported input paths.
 *
 * MIC      — AudioRecord(MIC/VOICE_RECOGNITION), 16 kHz mono PCM16.
 * INTERNAL — AudioPlaybackCapture (Android 10+): a MediaProjection-backed AudioRecord
 *            that receives playback audio from other apps *if those apps permit capture*.
 *            Apps that set ALLOW_CAPTURE_BY_NONE, DRM-protected surfaces and most
 *            streaming services block this at the OS level. We never try to defeat that;
 *            we surface it (silence watchdog) and suggest the microphone fallback.
 */
class AudioCaptureEngine(
    private val context: Context,
    private val source: AudioSource,
    private val projection: MediaProjection?,
    private val sampleRate: Int = 16_000
) {

    interface Listener {
        fun onLevel(level: Float)
        fun onSegment(pcm: ByteArray, segmentMs: Int)
        fun onSilenceDetected(secondsSilent: Int)
        fun onCaptureError(message: String)
    }

    private val running = AtomicBoolean(false)
    private var thread: Thread? = null
    private var record: AudioRecord? = null
    private var segmentMs = 4000
    @Volatile private var listener: Listener? = null
    @Volatile private var lastLoudAt = 0L
    @Volatile private var startedAt = 0L
    @Volatile private var lastSilenceReport = 0

    val isRunning: Boolean get() = running.get()

    fun isSupported(): Boolean {
        if (source == AudioSource.MIC) return true
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && projection != null
    }

    fun setSegmentMs(ms: Int) {
        segmentMs = ms.coerceIn(1500, 15_000)
    }

    @SuppressLint("MissingPermission")
    fun start(captureListener: Listener): Boolean {
        if (running.get()) return true
        if (source == AudioSource.MIC) {
            if (context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                captureListener.onCaptureError("Microphone permission is not granted")
                return false
            }
        } else {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
                captureListener.onCaptureError("Internal audio capture needs Android 10 or newer")
                return false
            }
            if (projection == null) {
                captureListener.onCaptureError("Screen-capture consent is required for internal audio")
                return false
            }
        }

        listener = captureListener
        val rec = try {
            buildRecord()
        } catch (e: Exception) {
            ALog.e("AudioCapture", "AudioRecord creation failed", e)
            captureListener.onCaptureError("Could not open audio input: ${e.message}")
            return false
        }
        if (rec == null || rec.state != AudioRecord.STATE_INITIALIZED) {
            captureListener.onCaptureError(
                if (source == AudioSource.INTERNAL)
                    "Internal audio capture is unavailable on this device/build"
                else "Microphone is busy or unavailable"
            )
            runCatching { rec?.release() }
            return false
        }
        record = rec
        running.set(true)
        startedAt = System.currentTimeMillis()
        lastLoudAt = startedAt
        lastSilenceReport = 0
        rec.startRecording()
        thread = Thread({ readLoop(rec) }, "aj-audio-capture").apply {
            priority = Thread.MAX_PRIORITY
            start()
        }
        ALog.d("AudioCapture", "started source=$source sampleRate=$sampleRate")
        return true
    }

    @SuppressLint("MissingPermission")
    private fun buildRecord(): AudioRecord? {
        val format = AudioFormat.Builder()
            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
            .setSampleRate(sampleRate)
            .setChannelMask(AudioFormat.CHANNEL_IN_MONO)
            .build()
        return if (source == AudioSource.MIC) {
            val minBuf = AudioRecord.getMinBufferSize(
                sampleRate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT
            )
            val bufSize = maxOf(minBuf * 2, sampleRate / 2 * 2)
            AudioRecord.Builder()
                .setAudioSource(android.media.MediaRecorder.AudioSource.VOICE_RECOGNITION)
                .setAudioFormat(format)
                .setBufferSizeInBytes(bufSize)
                .build()
        } else {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return null
            val proj = projection ?: return null
            val config = AudioPlaybackCaptureConfiguration.Builder(proj)
                .addMatchingUsage(AudioAttributes.USAGE_MEDIA)
                .addMatchingUsage(AudioAttributes.USAGE_GAME)
                .addMatchingUsage(AudioAttributes.USAGE_UNKNOWN)
                .addMatchingUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                .build()
            val minBuf = AudioRecord.getMinBufferSize(
                sampleRate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT
            )
            AudioRecord.Builder()
                .setAudioFormat(format)
                .setBufferSizeInBytes(maxOf(minBuf * 2, sampleRate / 2 * 2))
                .setAudioPlaybackCaptureConfig(config)
                .build()
        }
    }

    private fun readLoop(rec: AudioRecord) {
        val frameBytes = sampleRate / 50 * 2          // 20 ms of PCM16 mono
        val frame = ByteArray(frameBytes)
        val segment = ByteArrayOutputStream()
        val segmentBytes = sampleRate * 2 / 1000 * segmentMs
        var loudFrames = 0
        try {
            while (running.get()) {
                val read = rec.read(frame, 0, frame.size)
                if (read <= 0) {
                    if (read == AudioRecord.ERROR_INVALID_OPERATION || read == AudioRecord.ERROR_BAD_VALUE) {
                        listener?.onCaptureError("Audio read error ($read)")
                        break
                    }
                    continue
                }
                segment.write(frame, 0, read)
                val level = WavEncoder.rms(frame, read)
                listener?.onLevel(level)
                if (level > 0.012f) {
                    lastLoudAt = System.currentTimeMillis()
                    loudFrames = 0
                    lastSilenceReport = 0
                } else {
                    loudFrames++
                    // ~1 s of consecutive silence
                    if (loudFrames % 50 == 0) {
                        val silentSec = ((System.currentTimeMillis() - lastLoudAt) / 1000).toInt()
                        if (silentSec >= 6 && silentSec / 6 > lastSilenceReport) {
                            lastSilenceReport = silentSec / 6
                            listener?.onSilenceDetected(silentSec)
                        }
                    }
                }
                if (segment.size() >= segmentBytes) {
                    val pcm = segment.toByteArray()
                    segment.reset()
                    listener?.onSegment(pcm, segmentMs)
                }
            }
        } catch (e: Exception) {
            ALog.e("AudioCapture", "read loop failed", e)
            listener?.onCaptureError(e.message ?: "audio read failure")
        } finally {
            runCatching { segment.reset() }
            runCatching { if (rec.recordingState == AudioRecord.RECORDSTATE_RECORDING) rec.stop() }
            runCatching { rec.release() }
        }
    }

    fun stop() {
        running.set(false)
        val t = thread
        thread = null
        runCatching { t?.join(600) }
        record = null
        listener = null
        ALog.d("AudioCapture", "stopped")
    }

    fun sessionDurationMs(): Long =
        if (startedAt == 0L) 0 else System.currentTimeMillis() - startedAt
}
