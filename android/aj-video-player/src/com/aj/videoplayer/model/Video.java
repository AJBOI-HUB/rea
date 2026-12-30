package com.aj.videoplayer.model;

import android.net.Uri;

/** Metadata for one playable video (library, folder, recent, favourite, or vault). */
public class Video {
    public long id;
    public Uri uri;
    public String path;
    public String name;
    public String folder;
    public String mime;
    public long durationMs;
    public long sizeBytes;
    public int width;
    public int height;
    public long dateAdded;
    public long lastPlayed;
    public long resumeMs;
    public boolean favourite;
    public boolean vault;
    /** Vault encrypted file id (VaultManager uses this to open an EncryptedMediaDataSource). */
    public String vaultId;
    /** Cache key for thumbnail. */
    public String thumbKey;

    public Video() {
    }

    public String resolution() {
        if (width > 0 && height > 0) return width + "×" + height;
        return "";
    }

    public String thumbId() {
        if (thumbKey != null && !thumbKey.isEmpty()) return thumbKey;
        return String.valueOf(id);
    }
}
