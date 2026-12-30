package com.aj.videoplayer.player;

import android.content.Context;
import android.media.MediaDataSource;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.net.Uri;

import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.List;

/** Inspects audio and embedded text tracks using MediaExtractor (framework, offline). */
public class MediaInspector {
    public static class AudioTrack {
        public final int index;
        public final String label;
        public final String language;

        public AudioTrack(int index, String label, String language) {
            this.index = index;
            this.label = label;
            this.language = language;
        }
    }

    public static class SubtitleTrack {
        public final int index;
        public final String label;
        public final List<SrtParser.Cue> cues;

        public SubtitleTrack(int index, String label, List<SrtParser.Cue> cues) {
            this.index = index;
            this.label = label;
            this.cues = cues;
        }
    }

    public static class Result {
        public final List<AudioTrack> audio = new ArrayList<>();
        public final List<SubtitleTrack> subtitles = new ArrayList<>();
    }

    public static Result inspect(Context ctx, Uri uri) {
        Result r = new Result();
        MediaExtractor ex = new MediaExtractor();
        try {
            ex.setDataSource(ctx, uri, null);
            collect(ex, r);
        } catch (Exception ignored) {
        } finally {
            try {
                ex.release();
            } catch (Exception ignored) {
            }
        }
        return r;
    }

    public static Result inspect(MediaDataSource source) {
        Result r = new Result();
        MediaExtractor ex = new MediaExtractor();
        try {
            ex.setDataSource(source);
            collect(ex, r);
        } catch (Exception ignored) {
        } finally {
            try {
                ex.release();
            } catch (Exception ignored) {
            }
        }
        return r;
    }

    private static void collect(MediaExtractor ex, Result r) {
        int count = ex.getTrackCount();
        for (int i = 0; i < count; i++) {
            MediaFormat f = ex.getTrackFormat(i);
            String mime = f.getString(MediaFormat.KEY_MIME);
            if (mime == null) continue;
            String lang = f.getString(MediaFormat.KEY_LANGUAGE);
            if (lang != null && lang.length() > 2 && lang.indexOf('_') > 0) lang = lang.substring(0, 2);
            if (mime.startsWith("audio/")) {
                String label = (lang != null && !lang.isEmpty() && !"und".equals(lang)
                        ? lang.toUpperCase() + " · " : "")
                        + mime.replace("audio/", "").toUpperCase();
                if (f.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) {
                    label += " · " + f.getInteger(MediaFormat.KEY_CHANNEL_COUNT) + "ch";
                }
                r.audio.add(new AudioTrack(i, label, lang));
            } else if (mime.contains("text") || mime.contains("subrip") || mime.contains("vtt")
                    || mime.contains("ssa") || mime.contains("subtitles")) {
                String text = extractTextSamples(ex, i);
                List<SrtParser.Cue> cues = SrtParser.parse(text);
                if (!cues.isEmpty()) {
                    String label = (lang != null && !lang.isEmpty() && !"und".equals(lang)
                            ? lang.toUpperCase() : "Embedded") + " (" + cues.size() + " cues)";
                    r.subtitles.add(new SubtitleTrack(i, label, cues));
                }
            }
        }
    }

    private static String extractTextSamples(MediaExtractor ex, int track) {
        ex.selectTrack(track);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try {
            ByteBuffer buf = ByteBuffer.allocate(64 * 1024);
            while (true) {
                buf.clear();
                int size = ex.readSampleData(buf, 0);
                if (size <= 0) break;
                byte[] bytes = new byte[size];
                buf.get(bytes);
                out.write(bytes);
                out.write('\n');
                if (!ex.advance()) break;
            }
            return out.toString("UTF-8");
        } catch (Exception e) {
            return "";
        } finally {
            try {
                ex.unselectTrack(track);
            } catch (Exception ignored) {
            }
        }
    }
}
