package com.aj.videoplayer.player;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.database.Cursor;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.PlaybackParams;
import android.net.Uri;
import android.provider.MediaStore;
import android.os.Bundle;
import android.os.Environment;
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
import android.widget.FrameLayout;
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
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Full-featured cinematic video player built on the platform MediaPlayer + MediaExtractor engine. */
public class PlayerActivity extends Activity implements SurfaceHolder.Callback {

    private static final float[] SPEEDS = {0.5f, 0.75f, 1.0f, 1.25f, 1.5f, 2.0f};
    private static final int REQ_EXTERNAL_SUB = 4021;
    private static final int AUTO_HIDE_MS = 3500;

    // VLC-style display modes
    private static final int DISPLAY_BEST_FIT = 0;
    private static final int DISPLAY_FILL = 1;
    private static final int DISPLAY_STRETCH = 2;
    private static final int DISPLAY_ORIGINAL = 3;
    private static final int DISPLAY_16_9 = 4;
    private static final int DISPLAY_4_3 = 5;
    private static final int DISPLAY_16_10 = 6;
    private static final int DISPLAY_1_1 = 7;
    private static final String[] DISPLAY_LABELS = {
            "Best fit", "Fill screen (crop)", "Stretch to fill", "Original size",
            "Aspect 16:9", "Aspect 4:3", "Aspect 16:10", "Aspect 1:1"};
    private static final String[] DISPLAY_SHORT = {
            "Fit", "Fill", "Stretch", "Original", "16:9", "4:3", "16:10", "1:1"};
    private static final int ROT_AUTO = 0;
    private static final int ROT_PORTRAIT = 1;
    private static final int ROT_LANDSCAPE = 2;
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
    private ImageButton btnSubs, btnAudio, btnSleep, btnFullscreen, btnRotate;
    private Button btnSpeed, btnFav, btnDisplay;
    private View playerRoot;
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

    // Display fit state
    private int displayMode = DISPLAY_BEST_FIT;
    private int orientationOverride = ROT_AUTO;
    private boolean autoOrientationApplied;
    private float pinchZoom = 1f;
    private float baseScaleX = 1f;
    private float baseScaleY = 1f;
    private float panX;
    private float panY;
    private float pinchStartDist;
    private float pinchStartZoom = 1f;
    private float pinchLastMidX;
    private float pinchLastMidY;
    private float panLastX;
    private float panLastY;
    private boolean pinchActive;
    private boolean suppressTap;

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
        displayMode = store.displayMode();
        updateDisplayButton();
        // Immersive by default so the video gets the maximum phone screen area (VLC-style).
        setPlayerImmersive(true);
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
        playerRoot = findViewById(R.id.player_root);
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
        btnDisplay = findViewById(R.id.btn_display);
        btnRotate = findViewById(R.id.btn_rotate);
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
        btnDisplay.setOnClickListener(v -> openDisplayMenu());
        btnRotate.setOnClickListener(v -> cycleRotation());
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
                // VLC-style: rotate to the video's orientation once, then fit to this screen.
                maybeAutoOrientToVideo();
                applyDisplayMode(false);
                handler.postDelayed(() -> applyDisplayMode(false), 120);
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
                if (m.getVideoWidth() > 0 && m.getVideoHeight() > 0) {
                    video.width = m.getVideoWidth();
                    video.height = m.getVideoHeight();
                }
                maybeAutoOrientToVideo();
                applyDisplayMode(false);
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
            // Auto subtitles: find a matching external .srt next to the video (true for
            // regular library files). Vault videos rely on embedded tracks only.
            final String[] autoLabel = new String[1];
            final List<SrtParser.Cue> autoExternal = video.vault
                    ? null : findAutoExternalSubtitles(autoLabel);
            runOnUiThread(() -> {
                inspectedAudio = result.audio;
                inspectedSubs = result.subtitles;
                if (subs.hasCues()) return;
                // Respect a previous global "subtitles off" choice; otherwise auto-enable.
                if (!store.subtitlesEnabled()) return;
                if (autoExternal != null && !autoExternal.isEmpty()) {
                    externalSubLabel = autoLabel[0];
                    activeSubTrack = -2;
                    subs.setCues(autoExternal, externalSubLabel);
                    showHud("Subtitles on (auto)");
                    return;
                }
                if (!inspectedSubs.isEmpty()) {
                    selectEmbeddedSub(bestEmbeddedSubtitleIndex());
                }
            });
        });
    }

    /** Picks the embedded track matching the phone language, then English, then the first. */
    private int bestEmbeddedSubtitleIndex() {
        String lang = java.util.Locale.getDefault().getLanguage();
        if (lang != null && lang.length() >= 2) {
            String prefix = lang.substring(0, 2).toUpperCase(java.util.Locale.US);
            for (int i = 0; i < inspectedSubs.size(); i++) {
                if (inspectedSubs.get(i).label.toUpperCase(java.util.Locale.US).startsWith(prefix)) return i;
            }
        }
        for (int i = 0; i < inspectedSubs.size(); i++) {
            if (inspectedSubs.get(i).label.toUpperCase(java.util.Locale.US).startsWith("EN")) return i;
        }
        return 0;
    }

    private static boolean isSubtitleFileName(String name) {
        String low = name.toLowerCase(java.util.Locale.US);
        return low.endsWith(".srt") || low.endsWith(".vtt") || low.endsWith(".ass");
    }

    private static int autoSubRank(String name, String stem) {
        String low = name.toLowerCase(java.util.Locale.US);
        String stemLow = stem.toLowerCase(java.util.Locale.US);
        if (low.equals(stemLow + ".srt") || low.equals(stemLow + ".vtt") || low.equals(stemLow + ".ass")) return 0;
        String lang = java.util.Locale.getDefault().getLanguage().toLowerCase(java.util.Locale.US);
        if (lang.length() >= 2 && low.contains("." + lang + ".")) return 1;
        if (low.contains(".en.")) return 2;
        return 3;
    }

    private File directVideoDir() {
        if (video == null || video.path == null) return null;
        if (video.path.startsWith("/")) return new File(video.path).getParentFile();
        if (!video.path.isEmpty()) {
            return new File(Environment.getExternalStorageDirectory(), video.path);
        }
        return null;
    }

    private String readTextFile(File f) {
        InputStream in = null;
        try {
            in = new FileInputStream(f);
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

    /**
     * Automatically looks for an external .srt that belongs to this movie: a subtitle file in
     * the same folder whose name starts with the video name (e.g. "Movie.en.srt"). Tries
     * MediaStore first (scoped storage), then a direct file lookup. Runs on a background thread.
     */
    private List<SrtParser.Cue> findAutoExternalSubtitles(String[] labelOut) {
        if (video == null || video.vault || video.name == null) return null;
        final String stem = Format.stripExtension(video.name);
        if (stem.isEmpty()) return null;

        // 1) MediaStore Files: same relative folder, DISPLAY_NAME like "<stem>%.srt".
        try {
            String relDir = (video.path != null && !video.path.startsWith("/")) ? video.path : null;
            if (relDir != null) {
                Uri filesUri = MediaStore.Files.getContentUri("external");
                String[] projection = {
                        MediaStore.Files.FileColumns._ID,
                        MediaStore.Files.FileColumns.DISPLAY_NAME};
                String selection = MediaStore.Files.FileColumns.RELATIVE_PATH + "=?"
                        + " AND " + MediaStore.Files.FileColumns.DISPLAY_NAME + " LIKE ?";
                List<Uri> uris = new ArrayList<>();
                List<String> names = new ArrayList<>();
                Cursor c = getContentResolver().query(filesUri, projection, selection,
                        new String[]{relDir, stem + "%"},
                        MediaStore.Files.FileColumns.DISPLAY_NAME + " ASC");
                if (c != null) {
                    try {
                        int idCol = c.getColumnIndex(MediaStore.Files.FileColumns._ID);
                        int nameCol = c.getColumnIndex(MediaStore.Files.FileColumns.DISPLAY_NAME);
                        while (c.moveToNext()) {
                            String n = nameCol >= 0 ? c.getString(nameCol) : null;
                            if (n == null || idCol < 0) continue;
                            if (!isSubtitleFileName(n)) continue;
                            uris.add(Uri.withAppendedPath(filesUri, String.valueOf(c.getLong(idCol))));
                            names.add(n);
                        }
                    } finally {
                        c.close();
                    }
                }
                List<Integer> order = new ArrayList<>();
                for (int i = 0; i < names.size(); i++) order.add(i);
                Collections.sort(order, (a, b) -> {
                    int r = Integer.compare(autoSubRank(names.get(a), stem), autoSubRank(names.get(b), stem));
                    return r != 0 ? r : names.get(a).compareToIgnoreCase(names.get(b));
                });
                for (int idx : order) {
                    List<SrtParser.Cue> cues = SrtParser.parse(readText(uris.get(idx)));
                    if (!cues.isEmpty()) {
                        labelOut[0] = names.get(idx);
                        return cues;
                    }
                }
            }
        } catch (Exception ignored) {
        }

        // 2) Direct file fallback (full-path videos / permissive storage).
        try {
            File dir = directVideoDir();
            if (dir != null && dir.isDirectory()) {
                final String stemLow = stem.toLowerCase(java.util.Locale.US);
                File[] found = dir.listFiles((d, n) -> {
                    String low = n.toLowerCase(java.util.Locale.US);
                    return low.startsWith(stemLow) && isSubtitleFileName(n);
                });
                if (found != null && found.length > 0) {
                    List<Integer> order = new ArrayList<>();
                    for (int i = 0; i < found.length; i++) order.add(i);
                    Collections.sort(order, (a, b) -> {
                        int r = Integer.compare(autoSubRank(found[a].getName(), stem),
                                autoSubRank(found[b].getName(), stem));
                        return r != 0 ? r : found[a].getName().compareToIgnoreCase(found[b].getName());
                    });
                    for (int idx : order) {
                        List<SrtParser.Cue> cues = SrtParser.parse(readTextFile(found[idx]));
                        if (!cues.isEmpty()) {
                            labelOut[0] = found[idx].getName();
                            return cues;
                        }
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    @Override
    public void surfaceCreated(SurfaceHolder h) {
        surfaceReady = true;
        if (mp != null) {
            try {
                mp.setDisplay(h);
                applyDisplayMode(false);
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
        if (width > 0 && height > 0 && video != null && video.width > 0 && video.height > 0) {
            applyDisplayMode(false);
        }
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        // Screen turned (auto/manual): refit the picture to the new dimensions.
        if (surfaceView != null) surfaceView.post(() -> applyDisplayMode(false));
        handler.postDelayed(() -> applyDisplayMode(false), 120);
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
            if (subs != null) subs.setSuppressed(true);
            toast("Screen locked · tap the lock icon to unlock");
        } else {
            if (subs != null) subs.setSuppressed(false);
            showControls();
        }
    }

    private void toggleFullscreen() {
        if (!fullscreen) {
            setPlayerImmersive(true);
            requestVideoOrientation();
        } else {
            setPlayerImmersive(false);
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
            handler.postDelayed(() -> applyDisplayMode(false), 80);
        }
        showControls();
    }

    private void setPlayerImmersive(boolean on) {
        fullscreen = on;
        applyFullscreenFlags();
        if (btnFullscreen != null) {
            btnFullscreen.setImageResource(on ? R.drawable.ic_fullscreen_exit : R.drawable.ic_fullscreen);
        }
    }

    /** VLC-style auto rotation: turn the phone to match the video for the largest picture. */
    private void requestVideoOrientation() {
        int target;
        if (orientationOverride == ROT_PORTRAIT) {
            target = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;
        } else if (orientationOverride == ROT_LANDSCAPE) {
            target = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE;
        } else if (video != null && video.width > 0 && video.height > 0) {
            target = video.width > video.height
                    ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                    : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;
        } else {
            target = ActivityInfo.SCREEN_ORIENTATION_SENSOR;
        }
        setRequestedOrientation(target);
        handler.postDelayed(() -> applyDisplayMode(false), 80);
    }

    private void maybeAutoOrientToVideo() {
        if (autoOrientationApplied) return;
        autoOrientationApplied = true;
        if (fullscreen) requestVideoOrientation();
    }

    private String rotationLabel() {
        switch (orientationOverride) {
            case ROT_PORTRAIT: return "Portrait";
            case ROT_LANDSCAPE: return "Landscape";
            default: return "Auto (best fit)";
        }
    }

    private void cycleRotation() {
        orientationOverride = (orientationOverride + 1) % 3;
        // Rotating only makes sense in immersive mode; enter it with the new orientation.
        if (!fullscreen) setPlayerImmersive(true);
        requestVideoOrientation();
        showHud("Rotation: " + rotationLabel());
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

    // ---- VLC-style display fit engine ----
    private void updateDisplayButton() {
        if (btnDisplay != null) {
            int m = Math.max(0, Math.min(DISPLAY_SHORT.length - 1, displayMode));
            btnDisplay.setText(DISPLAY_SHORT[m]);
        }
    }

    private void openDisplayMenu() {
        String[] labels = {
                "Best fit (whole picture, no crop)",
                "Fill screen (crop edges)",
                "Stretch to fill screen",
                "Original size (1:1 pixels)",
                "Aspect 16:9",
                "Aspect 4:3",
                "Aspect 16:10",
                "Aspect 1:1 (square)"};
        new AlertDialog.Builder(this)
                .setTitle("Video display")
                .setSingleChoiceItems(labels, displayMode, (d, which) -> {
                    displayMode = which;
                    store.setDisplayMode(which);
                    updateDisplayButton();
                    applyDisplayMode(true);
                    d.dismiss();
                })
                .show();
    }

    private static int[] rectInside(int cw, int ch, float aspect) {
        if (cw <= 0 || ch <= 0 || aspect <= 0) return new int[]{cw, ch};
        if ((float) cw / ch > aspect) return new int[]{Math.max(1, Math.round(ch * aspect)), ch};
        return new int[]{cw, Math.max(1, Math.round(cw / aspect))};
    }

    private static int[] rectCovering(int cw, int ch, float aspect) {
        if (cw <= 0 || ch <= 0 || aspect <= 0) return new int[]{cw, ch};
        if ((float) cw / ch > aspect) return new int[]{cw, Math.max(1, Math.round(cw / aspect))};
        return new int[]{Math.max(1, Math.round(ch * aspect)), ch};
    }

    private int containerWidth() {
        if (playerRoot != null && playerRoot.getWidth() > 0) return playerRoot.getWidth();
        return getResources().getDisplayMetrics().widthPixels;
    }

    private int containerHeight() {
        if (playerRoot != null && playerRoot.getHeight() > 0) return playerRoot.getHeight();
        return getResources().getDisplayMetrics().heightPixels;
    }

    private void applyDisplayMode(boolean announce) {
        if (surfaceView == null) return;
        int vw = video != null ? video.width : 0;
        int vh = video != null ? video.height : 0;
        if (mp != null) {
            try {
                int w = mp.getVideoWidth();
                int h = mp.getVideoHeight();
                if (w > 0 && h > 0) {
                    vw = w;
                    vh = h;
                    if (video != null) {
                        video.width = w;
                        video.height = h;
                    }
                }
            } catch (IllegalStateException ignored) {
            }
        }
        int cw = containerWidth();
        int ch = containerHeight();
        // A new fit or a rotation starts from an unzoomed picture.
        pinchZoom = 1f;
        panX = 0;
        panY = 0;
        baseScaleX = 1f;
        baseScaleY = 1f;

        int w;
        int h;
        int scalingMode = MediaPlayer.VIDEO_SCALING_MODE_SCALE_TO_FIT;
        if (vw <= 0 || vh <= 0 || cw <= 0 || ch <= 0) {
            w = FrameLayout.LayoutParams.MATCH_PARENT;
            h = FrameLayout.LayoutParams.MATCH_PARENT;
        } else {
            float videoAspect = (float) vw / vh;
            int[] rect;
            switch (displayMode) {
                case DISPLAY_FILL:
                    rect = rectCovering(cw, ch, videoAspect);
                    scalingMode = MediaPlayer.VIDEO_SCALING_MODE_SCALE_TO_FIT_WITH_CROPPING;
                    break;
                case DISPLAY_STRETCH:
                    rect = rectInside(cw, ch, videoAspect);
                    baseScaleX = (float) cw / Math.max(1, rect[0]);
                    baseScaleY = (float) ch / Math.max(1, rect[1]);
                    break;
                case DISPLAY_ORIGINAL:
                    rect = new int[]{vw, vh};
                    break;
                case DISPLAY_16_9:
                    rect = rectInside(cw, ch, 16f / 9f);
                    scalingMode = MediaPlayer.VIDEO_SCALING_MODE_SCALE_TO_FIT_WITH_CROPPING;
                    break;
                case DISPLAY_4_3:
                    rect = rectInside(cw, ch, 4f / 3f);
                    scalingMode = MediaPlayer.VIDEO_SCALING_MODE_SCALE_TO_FIT_WITH_CROPPING;
                    break;
                case DISPLAY_16_10:
                    rect = rectInside(cw, ch, 16f / 10f);
                    scalingMode = MediaPlayer.VIDEO_SCALING_MODE_SCALE_TO_FIT_WITH_CROPPING;
                    break;
                case DISPLAY_1_1:
                    rect = rectInside(cw, ch, 1f);
                    scalingMode = MediaPlayer.VIDEO_SCALING_MODE_SCALE_TO_FIT_WITH_CROPPING;
                    break;
                case DISPLAY_BEST_FIT:
                default:
                    rect = rectInside(cw, ch, videoAspect);
                    break;
            }
            w = rect[0];
            h = rect[1];
        }

        android.view.ViewGroup.LayoutParams cur = surfaceView.getLayoutParams();
        if (!(cur instanceof FrameLayout.LayoutParams) || cur.width != w || cur.height != h) {
            surfaceView.setLayoutParams(new FrameLayout.LayoutParams(w, h, android.view.Gravity.CENTER));
        }
        int pivotW = w > 0 ? w : cw;
        int pivotH = h > 0 ? h : ch;
        surfaceView.setPivotX(pivotW / 2f);
        surfaceView.setPivotY(pivotH / 2f);
        applyTransform();
        updateDisplayButton();
        if (mp != null) {
            try {
                mp.setVideoScalingMode(scalingMode);
            } catch (IllegalStateException ignored) {
            }
        }
        if (announce) showHud(DISPLAY_LABELS[Math.max(0, Math.min(DISPLAY_LABELS.length - 1, displayMode))]
                + " \u00b7 pinch to zoom");
    }

    private void applyTransform() {
        if (surfaceView == null) return;
        surfaceView.setScaleX(baseScaleX * pinchZoom);
        surfaceView.setScaleY(baseScaleY * pinchZoom);
        surfaceView.setTranslationX(panX);
        surfaceView.setTranslationY(panY);
    }

    private void clampPan() {
        android.view.ViewGroup.LayoutParams lp = surfaceView != null ? surfaceView.getLayoutParams() : null;
        int cw = containerWidth();
        int ch = containerHeight();
        float viewW = lp != null && lp.width > 0 ? lp.width : cw;
        float viewH = lp != null && lp.height > 0 ? lp.height : ch;
        float scaledW = viewW * baseScaleX * pinchZoom;
        float scaledH = viewH * baseScaleY * pinchZoom;
        float maxX = Math.max(0f, (scaledW - cw) / 2f);
        float maxY = Math.max(0f, (scaledH - ch) / 2f);
        panX = Math.max(-maxX, Math.min(maxX, panX));
        panY = Math.max(-maxY, Math.min(maxY, panY));
    }

    private void resetZoom() {
        pinchZoom = 1f;
        panX = 0;
        panY = 0;
        clampPan();
        applyTransform();
    }

    private static float pointerDistance(MotionEvent e) {
        float dx = e.getX(0) - e.getX(1);
        float dy = e.getY(0) - e.getY(1);
        return (float) Math.hypot(dx, dy);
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
                if (pinchActive || suppressTap) {
                    suppressTap = false;
                    return true;
                }
                if (!locked) {
                    // Single tap on the picture pauses/resumes play confidently.
                    // Pausing also brings the controls up and keeps them visible.
                    togglePlay();
                }
                return true;
            }

            @Override
            public boolean onDoubleTap(MotionEvent e) {
                if (pinchActive || suppressTap) {
                    suppressTap = false;
                    return true;
                }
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
            int act = ev.getActionMasked();
            // VLC-style pinch zoom (two fingers). Runs before single-finger gestures/taps.
            if (act == MotionEvent.ACTION_POINTER_DOWN && ev.getPointerCount() >= 2) {
                pinchActive = true;
                suppressTap = true;
                touchMode = 3;
                pinchStartDist = pointerDistance(ev);
                pinchStartZoom = pinchZoom;
                pinchLastMidX = (ev.getX(0) + ev.getX(1)) / 2f;
                pinchLastMidY = (ev.getY(0) + ev.getY(1)) / 2f;
                return true;
            }
            if (pinchActive) {
                if (act == MotionEvent.ACTION_MOVE && ev.getPointerCount() >= 2) {
                    float dist = pointerDistance(ev);
                    if (pinchStartDist > 0 && dist > 0) {
                        pinchZoom = Math.max(1f, Math.min(5f, pinchStartZoom * dist / pinchStartDist));
                    }
                    float midX = (ev.getX(0) + ev.getX(1)) / 2f;
                    float midY = (ev.getY(0) + ev.getY(1)) / 2f;
                    panX += midX - pinchLastMidX;
                    panY += midY - pinchLastMidY;
                    pinchLastMidX = midX;
                    pinchLastMidY = midY;
                    clampPan();
                    applyTransform();
                    showHud("Zoom " + String.format(java.util.Locale.US, "%.1f\u00d7", pinchZoom));
                    return true;
                }
                if (act == MotionEvent.ACTION_POINTER_UP || act == MotionEvent.ACTION_UP
                        || act == MotionEvent.ACTION_CANCEL) {
                    pinchActive = false;
                    suppressTap = true;
                    touchMode = 0;
                    // Re-anchor the finger that is still down so the next move does not jump.
                    if (act == MotionEvent.ACTION_POINTER_UP && ev.getPointerCount() > 1) {
                        int upIndex = ev.getActionIndex();
                        int remain = upIndex == 0 ? 1 : 0;
                        touchStartX = ev.getX(remain);
                        touchStartY = ev.getY(remain);
                        touchLastY = ev.getY(remain);
                        panLastX = touchStartX;
                        panLastY = touchStartY;
                    }
                    return true;
                }
                return true;
            }
            detector.onTouchEvent(ev);
            final float w = Math.max(1, gestureLayer.getWidth());
            final float h = Math.max(1, gestureLayer.getHeight());
            switch (ev.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    touchStartX = ev.getX();
                    touchStartY = ev.getY();
                    touchLastY = ev.getY();
                    panLastX = ev.getX();
                    panLastY = ev.getY();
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
                    // While zoomed, one-finger drag pans the picture (VLC behaviour).
                    if (pinchZoom > 1.01f && ev.getPointerCount() == 1) {
                        panX += ev.getX() - panLastX;
                        panY += ev.getY() - panLastY;
                        panLastX = ev.getX();
                        panLastY = ev.getY();
                        clampPan();
                        applyTransform();
                        return true;
                    }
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
                    // Tap: GestureDetector's onSingleTapConfirmed toggles play/pause.
                    // (Previously this forced the controls visible on every tap-up, which
                    // fought the tap handling and made pausing feel unreliable.)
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
                "Video display (fit / fill / aspect)\u2026",
                "Screen rotation: " + rotationLabel(),
                "Reset zoom",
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
                        case 4: openDisplayMenu(); break;
                        case 5: cycleRotation(); break;
                        case 6:
                            resetZoom();
                            showHud("Zoom reset");
                            break;
                        case 7: setLocked(true); break;
                        case 8: toggleFullscreen(); break;
                        case 9:
                            if (mp != null) {
                                mp.seekTo(0);
                                store.clearResume(stateKey());
                                toast("Restarted from beginning");
                            }
                            break;
                        case 10:
                            store.setRememberPosition(!store.rememberPosition());
                            toast("Resume positions " + (store.rememberPosition() ? "enabled" : "disabled"));
                            break;
                        case 11: showVideoDetails(); break;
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
                + "\nDisplay: " + DISPLAY_LABELS[Math.max(0, Math.min(DISPLAY_LABELS.length - 1, displayMode))]
                + " \u00b7 Rotation: " + rotationLabel()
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
