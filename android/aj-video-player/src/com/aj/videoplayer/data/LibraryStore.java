package com.aj.videoplayer.data;

import android.content.Context;
import android.content.SharedPreferences;

import com.aj.videoplayer.model.Video;

import java.util.HashSet;
import java.util.Set;

/** Local-only preference store for user state, playback settings and vault metadata. */
public class LibraryStore {
    private static final String NAME = "aj_video_player_local";
    private final SharedPreferences prefs;

    public static final String SORT_NAME = "name";
    public static final String SORT_DATE = "date";
    public static final String SORT_DURATION = "duration";
    public static final String SORT_SIZE = "size";

    public LibraryStore(Context context) {
        prefs = context.getApplicationContext().getSharedPreferences(NAME, Context.MODE_PRIVATE);
    }

    public SharedPreferences raw() {
        return prefs;
    }

    // ---- Favourites ----
    public boolean isFavourite(String key) {
        return prefs.getBoolean("fav_" + key, false);
    }

    public void setFavourite(String key, boolean value) {
        prefs.edit().putBoolean("fav_" + key, value).apply();
    }

    public Set<String> favourites() {
        Set<String> out = new HashSet<>();
        for (String k : prefs.getAll().keySet()) {
            if (k.startsWith("fav_") && prefs.getBoolean(k, false)) out.add(k.substring(4));
        }
        return out;
    }

    // ---- Resume / recent ----
    public long resumeMs(String key) {
        return prefs.getLong("res_" + key, 0);
    }

    public void saveResume(String key, long positionMs, long durationMs) {
        SharedPreferences.Editor e = prefs.edit();
        if (positionMs < 1500 || (durationMs > 0 && positionMs > durationMs - 2500)) {
            e.remove("res_" + key);
        } else {
            e.putLong("res_" + key, positionMs);
        }
        if (positionMs > 1500) e.putLong("last_" + key, System.currentTimeMillis());
        e.apply();
    }

    public void clearResume(String key) {
        prefs.edit().remove("res_" + key).apply();
    }

    public long lastPlayed(String key) {
        return prefs.getLong("last_" + key, 0);
    }

    public void clearHistory() {
        SharedPreferences.Editor e = prefs.edit();
        for (String k : prefs.getAll().keySet()) {
            if (k.startsWith("last_") || k.startsWith("res_")) e.remove(k);
        }
        e.apply();
    }

    public void applyState(Video v, String key) {
        v.favourite = isFavourite(key);
        v.resumeMs = resumeMs(key);
        v.lastPlayed = lastPlayed(key);
    }

    // ---- Preferences ----
    public String sortMode() {
        return prefs.getString("sort", SORT_DATE);
    }

    public void setSortMode(String mode) {
        prefs.edit().putString("sort", mode).apply();
    }

    public boolean gridView() {
        // Default: compact list rows that fit the phone screen; grid is one tap away.
        return prefs.getBoolean("grid", false);
    }

    public void setGridView(boolean grid) {
        prefs.edit().putBoolean("grid", grid).apply();
    }

    public float subtitleScale() {
        return prefs.getFloat("sub_scale", 1.0f);
    }

    public void setSubtitleScale(float scale) {
        prefs.edit().putFloat("sub_scale", scale).apply();
    }

    public int subtitlePosition() {
        return prefs.getInt("sub_pos", 0); // 0=bottom, 1=center, 2=top
    }

    public void setSubtitlePosition(int pos) {
        prefs.edit().putInt("sub_pos", pos).apply();
    }

    public int subtitleSyncSec() {
        return prefs.getInt("sub_sync", 0);
    }

    public void setSubtitleSyncSec(int sec) {
        prefs.edit().putInt("sub_sync", sec).apply();
    }

    public boolean subtitlesEnabled() {
        return prefs.getBoolean("sub_enabled", true);
    }

    public void setSubtitlesEnabled(boolean enabled) {
        prefs.edit().putBoolean("sub_enabled", enabled).apply();
    }

    public float playbackSpeed() {
        return prefs.getFloat("speed", 1.0f);
    }

    public void setPlaybackSpeed(float speed) {
        prefs.edit().putFloat("speed", speed).apply();
    }

    public boolean rememberPosition() {
        return prefs.getBoolean("remember_pos", true);
    }

    public void setRememberPosition(boolean value) {
        prefs.edit().putBoolean("remember_pos", value).apply();
    }

    // ---- Video display mode (VLC-style fit) ----
    public int displayMode() {
        return prefs.getInt("display_mode", 0); // 0 = best fit (default)
    }

    public void setDisplayMode(int mode) {
        prefs.edit().putInt("display_mode", mode).apply();
    }
}
