package com.aj.videoplayer.data;

import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;

import com.aj.videoplayer.model.Video;

import java.util.ArrayList;
import java.util.List;

/** Discovers local videos through MediaStore (no network, no indexing service). */
public class MediaStoreScanner {

    public static boolean hasPermission(Context ctx) {
        if (Build.VERSION.SDK_INT >= 33) {
            return ctx.checkSelfPermission(android.Manifest.permission.READ_MEDIA_VIDEO)
                    == android.content.pm.PackageManager.PERMISSION_GRANTED;
        }
        return ctx.checkSelfPermission(android.Manifest.permission.READ_EXTERNAL_STORAGE)
                == android.content.pm.PackageManager.PERMISSION_GRANTED;
    }

    public static List<Video> scan(Context ctx) {
        List<Video> list = new ArrayList<>();
        if (!hasPermission(ctx)) return list;

        ContentResolver cr = ctx.getContentResolver();
        Uri uri = MediaStore.Video.Media.EXTERNAL_CONTENT_URI;
        String[] projection;
        if (Build.VERSION.SDK_INT >= 29) {
            projection = new String[]{
                    MediaStore.Video.Media._ID,
                    MediaStore.Video.Media.DISPLAY_NAME,
                    MediaStore.Video.Media.DURATION,
                    MediaStore.Video.Media.SIZE,
                    MediaStore.Video.Media.WIDTH,
                    MediaStore.Video.Media.HEIGHT,
                    MediaStore.Video.Media.DATE_ADDED,
                    MediaStore.Video.Media.BUCKET_DISPLAY_NAME,
                    MediaStore.Video.Media.RELATIVE_PATH,
                    MediaStore.Video.Media.MIME_TYPE
            };
        } else {
            projection = new String[]{
                    MediaStore.Video.Media._ID,
                    MediaStore.Video.Media.DISPLAY_NAME,
                    MediaStore.Video.Media.DURATION,
                    MediaStore.Video.Media.SIZE,
                    MediaStore.Video.Media.WIDTH,
                    MediaStore.Video.Media.HEIGHT,
                    MediaStore.Video.Media.DATE_ADDED,
                    MediaStore.Video.Media.BUCKET_DISPLAY_NAME,
                    MediaStore.Video.Media.DATA,
                    MediaStore.Video.Media.MIME_TYPE
            };
        }

        String sort = MediaStore.Video.Media.DATE_ADDED + " DESC";
        Cursor c = null;
        try {
            c = cr.query(uri, projection, null, null, sort);
            if (c == null) return list;
            int iId = c.getColumnIndex(projection[0]);
            int iName = c.getColumnIndex(projection[1]);
            int iDur = c.getColumnIndex(projection[2]);
            int iSize = c.getColumnIndex(projection[3]);
            int iW = c.getColumnIndex(projection[4]);
            int iH = c.getColumnIndex(projection[5]);
            int iDate = c.getColumnIndex(projection[6]);
            int iBucket = c.getColumnIndex(projection[7]);
            int iPath = c.getColumnIndex(projection[8]);
            int iMime = c.getColumnIndex(projection[9]);

            while (c.moveToNext()) {
                if (iId < 0 || c.isNull(iId)) continue;
                long id = c.getLong(iId);
                Video v = new Video();
                v.id = id;
                v.uri = Uri.parse(MediaStore.Video.Media.EXTERNAL_CONTENT_URI + "/" + id);
                v.name = iName >= 0 ? c.getString(iName) : "Video " + id;
                if (v.name == null) v.name = "Video " + id;
                v.durationMs = iDur >= 0 ? c.getLong(iDur) : 0;
                v.sizeBytes = iSize >= 0 ? c.getLong(iSize) : 0;
                v.width = iW >= 0 ? c.getInt(iW) : 0;
                v.height = iH >= 0 ? c.getInt(iH) : 0;
                v.dateAdded = iDate >= 0 ? c.getLong(iDate) * 1000L : 0;
                String bucket = iBucket >= 0 ? c.getString(iBucket) : null;
                String p = iPath >= 0 ? c.getString(iPath) : null;
                v.path = p != null ? p : "";
                if (Build.VERSION.SDK_INT >= 29) {
                    if (bucket == null && p != null && p.contains("/")) {
                        String clean = p.replaceFirst("^[A-Za-z0-9_]+/", "");
                        int s = clean.lastIndexOf('/');
                        bucket = s > 0 ? clean.substring(0, s) : "";
                    }
                    v.folder = bucket != null && !bucket.isEmpty() ? bucket : "Internal storage";
                } else {
                    int s = p != null ? p.lastIndexOf('/') : -1;
                    v.folder = s > 0 ? p.substring(0, s) : "Internal storage";
                }
                v.mime = iMime >= 0 ? c.getString(iMime) : "video/*";
                v.thumbKey = "ms_" + id;
                list.add(v);
            }
        } catch (Exception ignored) {
            // Storage may be unavailable or permission revoked mid-query.
        } finally {
            if (c != null) c.close();
        }
        return list;
    }
}
