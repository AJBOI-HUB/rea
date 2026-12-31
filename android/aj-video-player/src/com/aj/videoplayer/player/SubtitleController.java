package com.aj.videoplayer.player;

import android.widget.TextView;

import com.aj.videoplayer.data.LibraryStore;

import java.util.ArrayList;
import java.util.List;

/** Renders external or embedded SRT cues with size, position and timing sync. */
public class SubtitleController {
    private final TextView view;
    private final LibraryStore store;
    private List<SrtParser.Cue> cues = new ArrayList<>();
    private String sourceLabel = "Off";
    private boolean enabled;
    private boolean suppressed;
    private long lastPositionMs;

    public SubtitleController(TextView view, LibraryStore store) {
        this.view = view;
        this.store = store;
        this.enabled = store.subtitlesEnabled();
        applyStyle();
    }

    public void setCues(List<SrtParser.Cue> cues, String label) {
        this.cues = cues != null ? cues : new ArrayList<>();
        this.sourceLabel = (cues == null || cues.isEmpty()) ? "Off" : label;
        this.enabled = !this.cues.isEmpty() && store.subtitlesEnabled();
        render(0);
    }

    public boolean hasCues() {
        return !cues.isEmpty();
    }

    public String sourceLabel() {
        return sourceLabel;
    }

    public boolean isEnabled() {
        return enabled && !cues.isEmpty();
    }

    public void setEnabled(boolean on) {
        this.enabled = on && !cues.isEmpty();
        store.setSubtitlesEnabled(on);
        if (!this.enabled) {
            view.setText("");
            view.setVisibility(android.view.View.GONE);
        }
    }

    /** Hides subtitles while the player screen is locked, without losing the current cue. */
    public void setSuppressed(boolean suppressed) {
        this.suppressed = suppressed;
        render(lastPositionMs);
    }

    public void setScale(float scale) {
        store.setSubtitleScale(scale);
        applyStyle();
    }

    public float getScale() {
        return store.subtitleScale();
    }

    public void setPosition(int pos) {
        store.setSubtitlePosition(pos);
        applyStyle();
    }

    public int getPosition() {
        return store.subtitlePosition();
    }

    /** Offset in whole seconds: positive delays subtitles, negative advances them. */
    public void setSyncOffsetSec(int sec) {
        store.setSubtitleSyncSec(sec);
    }

    public int getSyncOffsetSec() {
        return store.subtitleSyncSec();
    }

    private void applyStyle() {
        float baseSp = 17f * store.subtitleScale();
        view.setTextSize(baseSp);
        android.widget.FrameLayout.LayoutParams lp =
                (android.widget.FrameLayout.LayoutParams) view.getLayoutParams();
        int pos = store.subtitlePosition();
        lp.gravity = android.view.Gravity.CENTER_HORIZONTAL
                | (pos == 0 ? android.view.Gravity.BOTTOM
                : pos == 1 ? android.view.Gravity.CENTER : android.view.Gravity.TOP);
        int margin = (int) (28 * view.getResources().getDisplayMetrics().density);
        lp.bottomMargin = pos == 0 ? margin + (int) (56 * view.getResources().getDisplayMetrics().density) : margin;
        lp.topMargin = pos == 2 ? margin + (int) (56 * view.getResources().getDisplayMetrics().density) : margin;
        view.setLayoutParams(lp);
    }

    public void render(long positionMs) {
        lastPositionMs = positionMs;
        if (!isEnabled()) {
            view.setText("");
            view.setVisibility(android.view.View.GONE);
            return;
        }
        long adjusted = positionMs - (long) getSyncOffsetSec() * 1000L;
        String found = null;
        // Binary search by start time for low overhead during playback.
        int lo = 0, hi = cues.size() - 1, candidate = -1;
        while (lo <= hi) {
            int mid = (lo + hi) >>> 1;
            if (cues.get(mid).startMs <= adjusted) {
                candidate = mid;
                lo = mid + 1;
            } else {
                hi = mid - 1;
            }
        }
        if (candidate >= 0) {
            SrtParser.Cue c = cues.get(candidate);
            if (adjusted <= c.endMs) found = c.text;
        }
        view.setText(found != null ? found : "");
        // The view starts GONE in the layout: actually show it when a cue is on screen.
        view.setVisibility(found != null && !suppressed ? android.view.View.VISIBLE : android.view.View.GONE);
    }
}
