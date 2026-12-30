package com.aj.videoplayer.data;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadataRetriever;
import android.os.Handler;
import android.os.Looper;
import android.widget.ImageView;

import com.aj.videoplayer.R;
import com.aj.videoplayer.model.Video;

import java.io.File;
import java.io.FileOutputStream;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Low-memory LRU thumbnail cache backed by a small disk cache. */
public class ThumbnailLoader {
    private static final int MEM_LIMIT = 36;
    private static final int THUMB_WIDTH = 360;
    private final Context ctx;
    private final File cacheDir;
    private final File vaultThumbsDir;
    private final ExecutorService pool = Executors.newFixedThreadPool(2);
    private final Handler main = new Handler(Looper.getMainLooper());
    private final LinkedHashMap<String, Bitmap> mem = new LinkedHashMap<>(MEM_LIMIT, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, Bitmap> eldest) {
            return size() > MEM_LIMIT;
        }
    };

    public ThumbnailLoader(Context ctx) {
        this.ctx = ctx.getApplicationContext();
        this.cacheDir = new File(this.ctx.getCacheDir(), "aj_thumbs");
        this.vaultThumbsDir = new File(this.ctx.getFilesDir(), "aj_vault_thumbs");
        cacheDir.mkdirs();
        vaultThumbsDir.mkdirs();
    }

    public File vaultThumbFile(String vaultId) {
        return new File(vaultThumbsDir, vaultId + ".jpg");
    }

    public File thumbFile(Video v) {
        return new File(v.vault ? vaultThumbsDir : cacheDir, v.thumbId() + ".jpg");
    }

    /** Generates and persists a thumbnail for a vault video at import time. */
    public void generateVaultThumb(String vaultId, Video source) {
        try {
            Bitmap b = extract(source, 1_500_000L);
            if (b != null) save(new File(vaultThumbsDir, vaultId + ".jpg"), b);
        } catch (Exception ignored) {
        }
    }

    public void load(final ImageView view, final Video v) {
        if (view == null || v == null) return;
        final String key = v.thumbId();
        view.setTag(R.id.aj_thumb_tag, key);
        Bitmap cached = mem.get(key);
        if (cached != null) {
            view.setImageBitmap(cached);
            return;
        }
        File f = thumbFile(v);
        if (f.exists() && f.length() > 0) {
            Bitmap disk = decode(f);
            if (disk != null) {
                mem.put(key, disk);
                view.setImageBitmap(disk);
                return;
            }
        }
        view.setImageResource(R.drawable.thumb_placeholder);
        pool.execute(() -> {
            try {
                if (v.vault) return; // vault thumbs are generated at import
                Bitmap b = extract(v, v.durationMs > 0 ? Math.min(v.durationMs / 3, 5_000_000L) : 1_000_000L);
                if (b == null) return;
                save(new File(cacheDir, key + ".jpg"), b);
                main.post(() -> {
                    if (key.equals(view.getTag(R.id.aj_thumb_tag))) {
                        mem.put(key, b);
                        view.setImageBitmap(b);
                    }
                });
            } catch (Exception ignored) {
            }
        });
    }

    public void clearCache() {
        mem.clear();
        deleteDir(cacheDir);
    }

    private static void deleteDir(File dir) {
        if (!dir.isDirectory()) return;
        File[] files = dir.listFiles();
        if (files != null) for (File f : files) f.delete();
    }

    private static Bitmap decode(File f) {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inPreferredConfig = Bitmap.Config.RGB_565;
        return BitmapFactory.decodeFile(f.getAbsolutePath(), o);
    }

    private Bitmap extract(Video v, long timeUs) {
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        try {
            if (v.uri != null) {
                r.setDataSource(ctx, v.uri);
            } else if (v.path != null && !v.path.isEmpty()) {
                r.setDataSource(v.path);
            } else {
                return null;
            }
            Bitmap b = r.getFrameAtTime(timeUs, MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
            if (b == null) b = r.getFrameAtTime(0, MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
            if (b == null) return null;
            int w = b.getWidth();
            int h = b.getHeight();
            if (w > THUMB_WIDTH && h > 0) {
                int nh = Math.max(1, (int) (h * (THUMB_WIDTH / (float) w)));
                Bitmap scaled = Bitmap.createScaledBitmap(b, THUMB_WIDTH, nh, true);
                b.recycle();
                b = scaled;
            }
            return b;
        } catch (Exception e) {
            return null;
        } finally {
            try {
                r.release();
            } catch (Exception ignored) {
            }
        }
    }

    private static void save(File f, Bitmap b) {
        FileOutputStream out = null;
        try {
            out = new FileOutputStream(f);
            b.compress(Bitmap.CompressFormat.JPEG, 78, out);
        } catch (Exception ignored) {
        } finally {
            if (out != null) try {
                out.close();
            } catch (Exception ignored) {
            }
        }
    }
}
