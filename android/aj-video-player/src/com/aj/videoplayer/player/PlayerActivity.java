package com.aj.videoplayer.player;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.PlaybackParams;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.view.GestureDetector;
import android.view.MotionEvent;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.SeekBar;
import android.widget.TextView;
import android.widget.Toast;

import com.aj.videoplayer.R;
import com.aj.videoplayer.data.LibraryStore;
import com.aj.videoplayer.model.Video;
import com.aj.videoplayer.util.Format;
import com.aj.videoplayer.vault.EncryptedMediaDataSource;
import com.aj.videoplayer.vault.VaultManager;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Full-featured cinematic video player built on the platform MediaPlayer + MediaExtractor engine. */
public class PlayerActivity extends Activity implements SurfaceHolder.Callback {

    private static final float[] SPEEDS = {0.5f, 0.75f, 1.0f, 1.25f, 1.5f, 2.0f};
    private static final int REQ_EXTERNAL_SUB = 4021;
    private static final int AUTO_HIDE_MS = 3500;
    private static Video sPending;

    public static void launch(Context ctx, Video video) {
        sPending = video;
        Intent i = new Intent(ctx, PlayerActivity.class);
        i.putExtra("name", video.name);
        i.putExtra("duration", video.durationMs);
        if (video.uri != null) i.putExtra("uri", video.uri.toString());
        if (video.vault) i.putExtra("vaultId", video.vaultId);
        ctx.startActivity(i);
    }

    private Video video;
    private LibraryStore store;
    private VaultManager vault;
    private MediaPlayer mp;
    private EncryptedMediaDataSource vaultSource;
    private SurfaceView surfaceView;
    private SurfaceHolder holder;
    private View gestureLayer;
    private LinearLayout topBar, bottomBar, centerControls;
    private TextView titleView, timeText, subtitleView, hudView;
    private SeekBar seekbar;
    private ImageButton btnPlay, btnBack, btnLock, btnSettings, btnRew, btnFwd;
    private ImageButton btnSubs, btnAudio, btnSleep, btnFullscreen;
    private Button btnSpeed, btnFav;
    private View lockOverlay;
    private ImageButton btnUnlock;
    private SubtitleController subs;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final ExecutorService io = Executors.newSingleThreadExecutor();

    private boolean surfaceReady;
    private boolean controlsVisible = true;
    private boolean locked;
    private boolean fullscreen;
    private boolean resumeAfterPause;
    private boolean seeking;
    private int speedIndex = 2;
    private long sleepEndMs;
    private List<MediaInspector.AudioTrack> inspectedAudio = new ArrayList<>();
    private List<MediaInspector.SubtitleTrack> inspectedSubs = new ArrayList<>();
    private int activeSubTrack = -1; // -1 = external or off
    private String externalSubLabel;
    private AudioManager audioManager;

    private final Runnable ticker = new Runnable() {
        @Override
        public void run() {
            if (mp == null) return;
            try {
                int pos = mp.getCurrentPosition();
                int dur = mp.getDuration();
                if (!seeking) {
                    seekbar.setMax(Math.max(1, dur));
                    seekbar.setProgress(Math.max(0, Math.min(pos, dur)));
                }
                timeText.setText(Format.time(pos) + " / " + Format.time(dur)
                        + "   ·   " + String.format(java.util.Locale.US, "%.2fx", currentSpeed()));
                if (subs != null) subs.render(pos);
                if (sleepEndMs > 0) {
                    long left = sleepEndMs - System.currentTimeMillis();
                    if (left <= 0) {
                        sleepEndMs = 0;
                        if (mp.isPlaying()) {
                            mp.pause();
                            updatePlayButton();
                            toast("Sleep timer ended");
                            savePosition();
                        }
                    } else {
                        timeText.setText(timeText.getText() + "   ·   Sleep " + Format.time(left));
                    }
                }
            } catch (IllegalStateException ignored) {
            }
            handler.postDelayed(this, 400);
        }
    };

    private final Runnable hideControls = () -> {
        if (mp != null && mp.isPlaying() && !locked) setControlsVisible(false);
    };

    private final Runnable hudHide = () -> hudView.setVisibility(View.GONE);

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_player);
        store = new LibraryStore(this);
        vault = VaultManager.get();
        audioManager = (AudioManager) getSystemService(AUDIO_SERVICE);

        video = sPending;
        if (video == null) {
            video = new Video();
            video.name = getIntent().getStringExtra("name");
            String uriStr = getIntent().getStringExtra("uri");
            if (uriStr != null) video.uri = Uri.parse(uriStr);
            video.vaultId = getIntent().getStringExtra("vaultId");
            video.vault = video.vaultId != null;
            video.durationMs = getIntent().getLongExtra("duration", 0);
            video.id = Math.abs((video.name != null ? video.name : "v").hashCode());
        }
        sPending = null;

        bindViews();
        fullscreen = getResources().getConfiguration().orientation == android.content.res.Configuration.ORIENTATION_LANDSCAPE;
        applyFullscreenFlags();
        subs = new SubtitleController(subtitleView, store);
        titleView.setText(video.name);
        updateSpeedButton();
        updateFavButton();
        btnPlay.setImageResource(R.drawable.ic_play);

        holder = surfaceView.getHolder();
        holder.addCallback(this);

        initPlayer();
        setupGestures();
        showControls();
    }

    private void bindViews() {
        surfaceView = findViewById(R.id.video_surface);
        gestureLayer = findViewById(R.id.gesture_layer);
        topBar = findViewById(R.id.top_bar);
        bottomBar = findViewById(R.id.bottom_bar);
        centerControls = findViewById(R.id.center_controls);
        titleView = findViewById(R.id.player_title);
        timeText = findViewById(R.id.time_text);
        subtitleView = findViewById(R.id.subtitle_view);
        hudView = findViewById(R.id.hud_view);
        seekbar = findViewById(R.id.seekbar);
        btnPlay = findViewById(R.id.btn_play);
        btnBack = findViewById(R.id.btn_back);
        btnLock = findViewById(R.id.btn_lock);
        btnSettings = findViewById(R.id.btn_settings);
        btnRew = findViewById(R.id.btn_rew);
        btnFwd = findViewById(R.id.btn_fwd);
        btnSubs = findViewById(R.id.btn_subtitles);
        btnAudio = findViewById(R.id.btn_audio);
        btnSleep = findViewById(R.id.btn_sleep);
        btnFullscreen = findViewById(R.id.btn_fullscreen);
        btnSpeed = findViewById(R.id.btn_speed);
        btnFav = findViewById(R.id.btn_fav);
        lockOverlay = findViewById(R.id.lock_overlay);
        btnUnlock = findViewById(R.id.btn_unlock);

        btnBack.setOnClickListener(v -> finish());
        btnPlay.setOnClickListener(v -> togglePlay());
        btnRew.setOnClickListener(v -> seekBy(-10_000));
        btnFwd.setOnClickListener(v -> seekBy(10_000));
        btnLock.setOnClickListener(v -> setLocked(true));
        btnUnlock.setOnClickListener(v -> setLocked(false));
        btnSettings.setOnClickListener(v -> openSettingsMenu());
        btnSpeed.setOnClickListener(v -> cycleSpeed());
        btnSubs.setOnClickListener(v -> openSubtitleMenu());
        btnAudio.setOnClickListener(v -> openAudioMenu());
        btnSleep.setOnClickListener(v -> openSleepMenu());
        btnFullscreen.setOnClickListener(v -> toggleFullscreen());
        btnFav.setOnClickListener(v -> {
            boolean next = !store.isFavourite(stateKey());
            store.setFavourite(stateKey(), next);
            updateFavButton();
            toast(next ? "Added to favourites" : "Removed from favourites");
        });

        seekbar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override
            public void onProgressChanged(SeekBar s, int progress, boolean fromUser) {
                if (fromUser) timeText.setText(Format.time(progress) + " / " + Format.time(s.getMax()));
            }

            @Override
            public void onStartTrackingTouch(SeekBar s) {
                seeking = true;
                showControls();
            }

            @Override
            public void onStopTrackingTouch(SeekBar s) {
                seeking = false;
                if (mp != null) {
                    try {
                        mp.seekTo(s.getProgress());
                    } catch (IllegalStateException ignored) {
                    }
                }
            }
        });
    }

    private String stateKey() {
        return video.vault ? "vault_" + video.vaultId : String.valueOf(video.id);
    }

    private void initPlayer() {
        mp = new MediaPlayer();
        mp.setAudioStreamType(AudioManager.STREAM_MUSIC);
        mp.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK);
        mp.setOnVideoSizeChangedListener((m, w, h) -> {
            if (w > 0 && h > 0) {
                video.width = w;
                video.height = h;
                // Fit screen while preserving aspect ratio; black bars keep the cinematic look.
                m.setVideoScalingMode(MediaPlayer.VIDEO_SCALING_MODE_SCALE_TO_FIT);
            }
        });
        mp.setOnBufferingUpdateListener((m, pct) -> seekbar.setSecondaryProgress(
                (int) (seekbar.getMax() * pct / 100f)));
        mp.setOnCompletionListener(m -> {
            savePosition();
            updatePlayButton();
            setControlsVisible(true);
        });
        mp.setOnErrorListener((m, what, extra) -> {
            savePosition();
            new AlertDialog.Builder(this)
                    .setTitle("Cannot play video")
                    .setMessage("This file uses a codec or container that is not supported by this device's "
                            + "hardware decoder (error " + what + "/" + extra + ").")
                    .setPositiveButton("Retry", (d, w) -> retry())
                    .setNegativeButton("Close", (d, w) -> finish())
                    .setCancelable(false)
                    .show();
            return true;
        });

        try {
            if (video.vault) {
                if (!vault.isUnlocked()) {
                    toast("Private vault is locked");
                    finish();
                    return;
                }
                vaultSource = vault.openDataSource(video.vaultId);
                mp.setDataSource(vaultSource);
            } else if (video.uri != null) {
                mp.setDataSource(this, video.uri);
            } else {
                toast("No video source");
                finish();
                return;
            }
            if (surfaceReady) mp.setDisplay(holder);
            mp.prepareAsync();
            mp.setOnPreparedListener(m -> {
                try {
                    setSpeed(currentSpeed(), true);
                } catch (Exception ignored) {
                }
                long dur = m.getDuration();
                if (dur > 0) video.durationMs = dur;
                long resume = store.rememberPosition() ? store.resumeMs(stateKey()) : 0;
                if (resume > 1500 && dur > 0 && resume < dur - 2500) {
                    m.seekTo((int) resume);
                    toast("Resumed from " + Format.time(resume));
                }
                m.start();
                updatePlayButton();
                showControls();
                handler.post(ticker);
                inspectTracks();
            });
        } catch (Exception e) {
            new AlertDialog.Builder(this)
                    .setTitle("Playback error")
                    .setMessage(e.getMessage() != null ? e.getMessage() : "Unable to open this video.")
                    .setPositiveButton("Close", (d, w) -> finish())
                    .setCancelable(false)
                    .show();
        }
    }

    private void retry() {
        releasePlayer();
        initPlayer();
    }

    private void inspectTracks() {
        io.execute(() -> {
            MediaInspector.Result result = video.vault && vaultSource != null
                    ? MediaInspector.inspect(vaultSource)
                    : MediaInspector.inspect(this, video.uri);
            runOnUiThread(() -> {
                inspectedAudio = result.audio;
                inspectedSubs = result.subtitles;
                if (!inspectedSubs.isEmpty() && !subs.hasCues()) {
                    selectEmbeddedSub(0);
                }
            });
        });
    }

    @Override
    public void surfaceCreated(SurfaceHolder h) {
        surfaceReady = true;
        if (mp != null) {
            try {
                mp.setDisplay(h);
                if (resumeAfterPause) {
                    mp.start();
                    resumeAfterPause = false;
                    updatePlayButton();
                }
            } catch (IllegalStateException ignored) {
            }
        }
    }

    @Override
    public void surfaceChanged(SurfaceHolder h, int format, int width, int height) {
    }

    @Override
    public void surfaceDestroyed(SurfaceHolder h) {
        surfaceReady = false;
        if (mp != null && mp.isPlaying()) {
            savePosition();
            resumeAfterPause = true;
            mp.pause();
            updatePlayButton();
        }
    }

    @Override
    protected void onPause() {
        savePosition();
        if (mp != null && mp.isPlaying()) {
            resumeAfterPause = true;
            mp.pause();
            updatePlayButton();
        }
        sleepEndMs = 0;
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (resumeAfterPause && surfaceReady && mp != null) {
            try {
                mp.start();
                updatePlayButton();
            } catch (IllegalStateException ignored) {
            }
            resumeAfterPause = false;
        }
    }

    @Override
    protected void onDestroy() {
        savePosition();
        handler.removeCallbacksAndMessages(null);
        releasePlayer();
        io.shutdownNow();
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (locked) {
            setLocked(false);
            return;
        }
        if (fullscreen) {
            toggleFullscreen();
            return;
        }
        super.onBackPressed();
    }

    private void releasePlayer() {
        if (mp != null) {
            try {
                mp.stop();
            } catch (Exception ignored) {
            }
            try {
                mp.release();
            } catch (Exception ignored) {
            }
            mp = null;
        }
        if (vaultSource != null) {
            try {
                vaultSource.close();
            } catch (Exception ignored) {
            }
            vaultSource = null;
        }
    }

    private void savePosition() {
        if (mp == null || !store.rememberPosition()) return;
        try {
            store.saveResume(stateKey(), mp.getCurrentPosition(), mp.getDuration());
        } catch (IllegalStateException ignored) {
        }
    }

    private void togglePlay() {
        if (mp == null) return;
        try {
            if (mp.isPlaying()) {
                mp.pause();
                savePosition();
                setControlsVisible(true);
            } else {
                mp.start();
                showControls();
            }
            updatePlayButton();
        } catch (IllegalStateException ignored) {
        }
    }

    private void updatePlayButton() {
        boolean playing = mp != null && mp.isPlaying();
        btnPlay.setImageResource(playing ? R.drawable.ic_pause : R.drawable.ic_play);
        if (playing) showControls();
        else setControlsVisible(true);
    }

    private void seekBy(int deltaMs) {
        if (mp == null) return;
        try {
            int target = (int) Math.max(0, Math.min(mp.getDuration(), mp.getCurrentPosition() + deltaMs));
            mp.seekTo(target);
            showHud((deltaMs > 0 ? "+" : "") + (deltaMs / 1000) + "s  ·  " + Format.time(target));
        } catch (IllegalStateException ignored) {
        }
    }

    private float currentSpeed() {
        return SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, speedIndex))];
    }

    private void cycleSpeed() {
        int next = (speedIndex + 1) % SPEEDS.length;
        if (setSpeed(SPEEDS[next], false)) {
            speedIndex = next;
            store.setPlaybackSpeed(SPEEDS[next]);
            updateSpeedButton();
            showHud("Speed " + String.format(java.util.Locale.US, "%.2fx", currentSpeed()));
        }
    }

    private boolean setSpeed(float speed, boolean silent) {
        if (mp == null) return false;
        try {
            PlaybackParams p = new PlaybackParams();
            p.setSpeed(speed);
            p.setAudioFallbackMode(PlaybackParams.AUDIO_FALLBACK_MODE_MUTE);
            mp.setPlaybackParams(p);
            return true;
        } catch (Exception e) {
            if (!silent) toast("Speed " + speed + "x is not supported on this codec");
            return false;
        }
    }

    private void updateSpeedButton() {
        float stored = store.playbackSpeed();
        int closest = 2;
        float best = 99;
        for (int i = 0; i < SPEEDS.length; i++) {
            if (Math.abs(SPEEDS[i] - stored) < best) {
                best = Math.abs(SPEEDS[i] - stored);
                closest = i;
            }
        }
        speedIndex = closest;
        btnSpeed.setText(String.format(java.util.Locale.US, "%.2fx", currentSpeed()));
    }

    private void updateFavButton() {
        btnFav.setCompoundDrawablesWithIntrinsicBounds(0,
                store.isFavourite(stateKey()) ? R.drawable.ic_heart : R.drawable.ic_heart_border, 0, 0);
    }

    // ---- Controls visibility ----
    private void showControls() {
        if (locked) return;
        setControlsVisible(true);
        handler.removeCallbacks(hideControls);
        if (mp != null && mp.isPlaying()) handler.postDelayed(hideControls, AUTO_HIDE_MS);
    }

    private void setControlsVisible(boolean visible) {
        controlsVisible = visible;
        int v = visible ? View.VISIBLE : View.INVISIBLE;
        topBar.setVisibility(v);
        bottomBar.setVisibility(v);
        centerControls.setVisibility(v);
        if (visible) {
            handler.removeCallbacks(hideControls);
            if (mp != null && mp.isPlaying()) handler.postDelayed(hideControls, AUTO_HIDE_MS);
        }
    }

    private void setLocked(boolean on) {
        locked = on;
        lockOverlay.setVisibility(on ? View.VISIBLE : View.GONE);
        if (on) {
            setControlsVisible(false);
            subtitleView.setVisibility(View.GONE);
            toast("Screen locked · tap the lock icon to unlock");
        } else {
            subtitleView.setVisibility(View.VISIBLE);
            showControls();
        }
    }

    private void toggleFullscreen() {
        fullscreen = !fullscreen;
        setRequestedOrientation(fullscreen
                ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        applyFullscreenFlags();
        btnFullscreen.setImageResource(fullscreen ? R.drawable.ic_fullscreen_exit : R.drawable.ic_fullscreen);
        showControls();
    }

    private void applyFullscreenFlags() {
        if (fullscreen) {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        } else {
            getWindow().getDecorView().setSystemUiVisibility(0);
        }
    }

    private void showHud(String text) {
        hudView.setText(text);
        hudView.setVisibility(View.VISIBLE);
        handler.removeCallbacks(hudHide);
        handler.postDelayed(hudHide, 900);
    }

    private void toast(String msg) {
        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show();
    }

    // ---- Gestures: brightness (left), volume (right), horizontal seek, double-tap seek ----
    private void setupGestures() {
        final GestureDetector detector = new GestureDetector(this, new GestureDetector.SimpleOnGestureListener() {
            @Override
            public boolean onSingleTapConfirmed(MotionEvent e) {
                if (!locked) {
                    if (controlsVisible) setControlsVisible(false);
                    else showControls();
                }
                return true;
            }

            @Override
            public boolean onDoubleTap(MotionEvent e) {
                if (locked) return false;
                int third = gestureLayer.getWidth() / 3;
                if (e.getX() < third) seekBy(-10_000);
                else if (e.getX() > third * 2) seekBy(10_000);
                else togglePlay();
                return true;
            }
        });
        detector.setIsLongpressEnabled(false);

        gestureLayer.setOnTouchListener((v, ev) -> {
            if (locked) return true;
            detector.onTouchEvent(ev);
            final float w = Math.max(1, gestureLayer.getWidth());
            final float h = Math.max(1, gestureLayer.getHeight());
            switch (ev.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    touchStartX = ev.getX();
                    touchStartY = ev.getY();
                    touchLastY = ev.getY();
                    touchMode = 0;
                    touchStartVolume = audioManager != null
                            ? audioManager.getStreamVolume(AudioManager.STREAM_MUSIC) : 0;
                    touchStartBrightness = getWindow().getAttributes().screenBrightness;
                    brightnessAcc = touchStartBrightness;
                    volumeAcc = touchStartVolume;
                    if (touchStartBrightness < 0) {
                        try {
                            touchStartBrightness = android.provider.Settings.System.getFloat(
                                    getContentResolver(), android.provider.Settings.System.SCREEN_BRIGHTNESS) / 255f;
                        } catch (Exception e) {
                            touchStartBrightness = 0.7f;
                        }
                        brightnessAcc = touchStartBrightness;
                    }
                    break;
                case MotionEvent.ACTION_MOVE: {
                    float dx = ev.getX() - touchStartX;
                    float dy = ev.getY() - touchStartY;
                    if (touchMode == 0 && (Math.abs(dx) > 24 || Math.abs(dy) > 24)) {
                        touchMode = Math.abs(dy) > Math.abs(dx) ? 1 : 2;
                        if (touchMode == 2 && mp != null) {
                            try {
                                touchStartPos = mp.getCurrentPosition();
                            } catch (IllegalStateException e) {
                                touchStartPos = 0;
                            }
                        }
                    }
                    if (touchMode == 1) {
                        boolean leftSide = touchStartX < w / 2f;
                        float delta = (touchLastY - ev.getY()) / (h * 0.65f);
                        if (leftSide) {
                            float b = Math.max(0.05f, Math.min(1f, brightnessAcc + delta));
                            brightnessAcc = b;
                            WindowManager.LayoutParams lp = getWindow().getAttributes();
                            lp.screenBrightness = b;
                            getWindow().setAttributes(lp);
                            showHud("Brightness " + Math.round(b * 100) + "%");
                        } else if (audioManager != null) {
                            int max = audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
                            int step = Math.round(delta * max);
                            volumeAcc = Math.max(0, Math.min(max, volumeAcc + step));
                            audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, volumeAcc, 0);
                            showHud("Volume " + Math.round(volumeAcc * 100f / max) + "%");
                        }
                        touchLastY = ev.getY();
                    } else if (touchMode == 2 && mp != null) {
                        long deltaMs = (long) (dx / w * 120_000L);
                        int target = (int) Math.max(0, Math.min(mp.getDuration(), touchStartPos + deltaMs));
                        mp.seekTo(target);
                        showHud(Format.time(target) + " / " + Format.time(mp.getDuration()));
                    }
                    break;
                }
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    if (touchMode == 0) {
                        // Tap handled by GestureDetector; ensure controls show immediately.
                        showControls();
                    }
                    break;
            }
            return true;
        });
    }

    private float touchStartX, touchStartY, touchLastY;
    private int touchMode, touchStartVolume, volumeAcc;
    private float touchStartBrightness, brightnessAcc;
    private int touchStartPos;

    // ---- Menus ----
    private void openSettingsMenu() {
        String[] items = {
                "Subtitles & sync",
                "Audio tracks",
                "Sleep timer",
                "Playback speed",
                "Screen lock",
                "Toggle fullscreen",
                "Restart from beginning",
                "Remember playback position: " + (store.rememberPosition() ? "On" : "Off"),
                "Video details"
        };
        new AlertDialog.Builder(this)
                .setTitle("Player options")
                .setItems(items, (d, which) -> {
                    switch (which) {
                        case 0: openSubtitleMenu(); break;
                        case 1: openAudioMenu(); break;
                        case 2: openSleepMenu(); break;
                        case 3: cycleSpeed(); openSpeedDialog(); break;
                        case 4: setLocked(true); break;
                        case 5: toggleFullscreen(); break;
                        case 6:
                            if (mp != null) {
                                mp.seekTo(0);
                                store.clearResume(stateKey());
                                toast("Restarted from beginning");
                            }
                            break;
                        case 7:
                            store.setRememberPosition(!store.rememberPosition());
                            toast("Resume positions " + (store.rememberPosition() ? "enabled" : "disabled"));
                            break;
                        case 8: showVideoDetails(); break;
                    }
                })
                .setNegativeButton("Close", null)
                .show();
    }

    private void openSpeedDialog() {
        String[] labels = new String[SPEEDS.length];
        for (int i = 0; i < SPEEDS.length; i++) labels[i] = String.format(java.util.Locale.US, "%.2fx", SPEEDS[i]);
        new AlertDialog.Builder(this)
                .setTitle("Playback speed")
                .setSingleChoiceItems(labels, speedIndex, (d, which) -> {
                    if (setSpeed(SPEEDS[which], false)) {
                        speedIndex = which;
                        store.setPlaybackSpeed(SPEEDS[which]);
                        updateSpeedButton();
                    }
                    d.dismiss();
                })
                .show();
    }

    private void openSleepMenu() {
        String[] items = {"Off", "5 minutes", "15 minutes", "30 minutes", "60 minutes"};
        long[] minutes = {0, 5, 15, 30, 60};
        new AlertDialog.Builder(this)
                .setTitle("Sleep timer")
                .setItems(items, (d, which) -> {
                    if (minutes[which] == 0) {
                        sleepEndMs = 0;
                        toast("Sleep timer off");
                    } else {
                        sleepEndMs = System.currentTimeMillis() + minutes[which] * 60_000L;
                        toast("Playback will stop in " + items[which]);
                    }
                })
                .show();
    }

    private void openAudioMenu() {
        List<String> labels = new ArrayList<>();
        final List<Integer> indices = new ArrayList<>();
        if (mp != null) {
            try {
                android.media.MediaPlayer.TrackInfo[] tracks = mp.getTrackInfo();
                int audioOrder = 0;
                for (int i = 0; i < tracks.length; i++) {
                    if (tracks[i].getTrackType() == android.media.MediaPlayer.TrackInfo.MEDIA_TRACK_TYPE_AUDIO) {
                        String name = audioOrder < inspectedAudio.size()
                                ? inspectedAudio.get(audioOrder).label
                                : "Audio " + (audioOrder + 1);
                        labels.add(name + (i == mp.getSelectedTrack(
                                android.media.MediaPlayer.TrackInfo.MEDIA_TRACK_TYPE_AUDIO) ? "  ✓" : ""));
                        indices.add(i);
                        audioOrder++;
                    }
                }
            } catch (IllegalStateException ignored) {
            }
        }
        if (labels.isEmpty()) {
            toast("No selectable audio tracks reported by this device");
            return;
        }
        new AlertDialog.Builder(this)
                .setTitle("Audio track")
                .setItems(labels.toArray(new String[0]), (d, which) -> {
                    try {
                        mp.selectTrack(indices.get(which));
                        toast("Audio: " + labels.get(which).replace("  ✓", ""));
                    } catch (Exception e) {
                        toast("This device cannot switch audio tracks for this file");
                    }
                })
                .setNegativeButton("Close", null)
                .show();
    }

    private void openSubtitleMenu() {
        List<String> items = new ArrayList<>();
        final List<Integer> actions = new ArrayList<>();
        items.add("Load external SRT file…");
        actions.add(0);
        for (int i = 0; i < inspectedSubs.size(); i++) {
            items.add("Embedded: " + inspectedSubs.get(i).label + (activeSubTrack == i ? "  ✓" : ""));
            actions.add(1 + i);
        }
        if (externalSubLabel != null) {
            items.add("External: " + externalSubLabel + (activeSubTrack == -2 ? "  ✓" : ""));
            actions.add(90);
        }
        items.add(subs.isEnabled() ? "Disable subtitles" : "Enable subtitles");
        actions.add(91);
        items.add("Subtitle size…");
        actions.add(92);
        items.add("Subtitle position…");
        actions.add(93);
        items.add("Timing sync (currently " + (subs.getSyncOffsetSec() > 0 ? "+" : "")
                + subs.getSyncOffsetSec() + "s)…");
        actions.add(94);

        new AlertDialog.Builder(this)
                .setTitle("Subtitles")
                .setItems(items.toArray(new String[0]), (d, which) -> {
                    int action = actions.get(which);
                    if (action == 0) pickExternalSrt();
                    else if (action == 90) selectExternalSub();
                    else if (action >= 1 && action < 90) selectEmbeddedSub(action - 1);
                    else if (action == 91) {
                        subs.setEnabled(!subs.isEnabled());
                        toast(subs.isEnabled() ? "Subtitles on" : "Subtitles off");
                    } else if (action == 92) openSubtitleSizeDialog();
                    else if (action == 93) openSubtitlePositionDialog();
                    else if (action == 94) openSubtitleSyncDialog();
                })
                .setNegativeButton("Close", null)
                .show();
    }

    private void selectEmbeddedSub(int index) {
        if (index < 0 || index >= inspectedSubs.size()) return;
        activeSubTrack = index;
        MediaInspector.SubtitleTrack t = inspectedSubs.get(index);
        subs.setCues(t.cues, "Embedded " + t.label);
        store.setSubtitlesEnabled(true);
        toast("Subtitles: " + t.label);
    }

    private void selectExternalSub() {
        activeSubTrack = -2;
        store.setSubtitlesEnabled(true);
        toast("Subtitles: " + externalSubLabel);
    }

    private void pickExternalSrt() {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType("*/*");
        if (android.os.Build.VERSION.SDK_INT >= 29) {
            i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/x-subrip", "text/plain", "text/vtt"});
        }
        try {
            startActivityForResult(Intent.createChooser(i, "Choose SRT subtitle"), REQ_EXTERNAL_SUB);
        } catch (Exception e) {
            toast("No file picker available");
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_EXTERNAL_SUB && resultCode == RESULT_OK && data != null && data.getData() != null) {
            Uri uri = data.getData();
            io.execute(() -> {
                String text = readText(uri);
                final List<SrtParser.Cue> cues = SrtParser.parse(text);
                runOnUiThread(() -> {
                    if (cues.isEmpty()) {
                        toast("No valid SRT subtitles found in that file");
                        return;
                    }
                    externalSubLabel = Format.stripExtension(uri.getLastPathSegment());
                    activeSubTrack = -2;
                    subs.setCues(cues, externalSubLabel);
                    store.setSubtitlesEnabled(true);
                    toast("Loaded " + cues.size() + " subtitle cues");
                });
            });
        }
    }

    private String readText(Uri uri) {
        InputStream in = null;
        try {
            in = getContentResolver().openInputStream(uri);
            if (in == null) return "";
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toString("UTF-8");
        } catch (Exception e) {
            return "";
        } finally {
            if (in != null) try {
                in.close();
            } catch (Exception ignored) {
            }
        }
    }

    private void openSubtitleSizeDialog() {
        String[] labels = {"Small", "Medium", "Large", "Extra large"};
        float[] scales = {0.75f, 1.0f, 1.35f, 1.75f};
        int cur = 1;
        for (int i = 0; i < scales.length; i++) if (Math.abs(scales[i] - subs.getScale()) < 0.05f) cur = i;
        new AlertDialog.Builder(this)
                .setTitle("Subtitle size")
                .setSingleChoiceItems(labels, cur, (d, which) -> {
                    subs.setScale(scales[which]);
                    toast("Subtitle size: " + labels[which]);
                    d.dismiss();
                })
                .show();
    }

    private void openSubtitlePositionDialog() {
        String[] labels = {"Bottom", "Centre", "Top"};
        new AlertDialog.Builder(this)
                .setTitle("Subtitle position")
                .setSingleChoiceItems(labels, subs.getPosition(), (d, which) -> {
                    subs.setPosition(which);
                    toast("Subtitle position: " + labels[which]);
                    d.dismiss();
                })
                .show();
    }

    private void openSubtitleSyncDialog() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.HORIZONTAL);
        box.setGravity(android.view.Gravity.CENTER);
        box.setPadding(24, 24, 24, 24);
        Button minus = new Button(this);
        minus.setText("− 0.5s");
        Button plus = new Button(this);
        plus.setText("+ 0.5s");
        TextView label = new TextView(this);
        label.setText("Offset: " + subs.getSyncOffsetSec() + "s");
        label.setPadding(24, 0, 24, 0);
        label.setTextSize(16);
        label.setTextColor(getResources().getColor(R.color.aj_white));
        box.addView(minus);
        box.addView(label);
        box.addView(plus);
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Subtitle timing sync")
                .setMessage("Positive delays subtitles; negative advances them.")
                .setView(box)
                .setPositiveButton("Done", null)
                .setNeutralButton("Reset", (d, w) -> {
                    subs.setSyncOffsetSec(0);
                    toast("Subtitle sync reset");
                })
                .create();
        minus.setOnClickListener(v -> {
            subs.setSyncOffsetSec(Math.max(-60, subs.getSyncOffsetSec() - 1));
            label.setText("Offset: " + subs.getSyncOffsetSec() + "s");
        });
        plus.setOnClickListener(v -> {
            subs.setSyncOffsetSec(Math.min(60, subs.getSyncOffsetSec() + 1));
            label.setText("Offset: " + subs.getSyncOffsetSec() + "s");
        });
        dialog.show();
    }

    private void showVideoDetails() {
        String details = "Name: " + video.name
                + "\nFolder: " + (video.vault ? "Encrypted Private Vault" : video.folder)
                + "\nDuration: " + Format.time(video.durationMs)
                + "\nResolution: " + (video.width > 0 ? video.width + "×" + video.height : "Unknown")
                + "\nSize: " + Format.size(video.sizeBytes)
                + "\nAudio tracks: " + inspectedAudio.size()
                + "\nEmbedded subtitle tracks: " + inspectedSubs.size()
                + "\nSubtitles: " + subs.sourceLabel()
                + (video.vault ? "\nStorage: AES-256-GCM encrypted (Android Keystore)" : "");
        new AlertDialog.Builder(this)
                .setTitle("Video details")
                .setMessage(details)
                .setPositiveButton("OK", null)
                .show();
    }
}
