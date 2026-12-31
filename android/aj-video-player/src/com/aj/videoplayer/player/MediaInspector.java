package com.aj.videoplayer.player;

import android.content.Context;
import android.media.MediaDataSource;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.net.Uri;

import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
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
            } else if (isSubtitleMime(mime)) {
                List<SrtParser.Cue> cues = extractCues(ex, i, mime);
                if (!cues.isEmpty()) {
                    String label = (lang != null && !lang.isEmpty() && !"und".equals(lang)
                            ? lang.toUpperCase() : "Embedded") + " (" + cues.size() + " cues)";
                    r.subtitles.add(new SubtitleTrack(i, label, cues));
                }
            }
        }
    }

    private static boolean isSubtitleMime(String mime) {
        String m = mime.toLowerCase(java.util.Locale.US);
        return m.contains("subrip") || m.contains("subtitles") || m.contains("vtt")
                || m.contains("ssa") || m.contains("ass") || m.contains("tx3g")
                || m.contains("ttml") || m.contains("subtitle");
    }

    private static class ParsedSample {
        String text;
        long startMs = -1;
        long endMs = -1;
        List<SrtParser.Cue> cues;
    }

    /**
     * Extracts cues with real timing. Container text tracks deliver one subtitle event per
     * sample (MKV/WebM) or binary timed-text samples (MP4 tx3g), so each sample's extractor
     * timestamp becomes the cue start and the next sample marks its end.
     */
    private static List<SrtParser.Cue> extractCues(MediaExtractor ex, int track, String mime) {
        List<SrtParser.Cue> cues = new ArrayList<>();
        ex.selectTrack(track);
        try {
            ByteBuffer buf = ByteBuffer.allocate(256 * 1024);
            String pendingText = null;
            long pendingStart = -1;
            long pendingEnd = -1;
            while (true) {
                long sampleTimeUs = ex.getSampleTime();
                buf.clear();
                int size = ex.readSampleData(buf, 0);
                if (size <= 0) break;
                byte[] bytes = new byte[size];
                buf.get(bytes);
                long startMs = sampleTimeUs >= 0 ? sampleTimeUs / 1000 : 0;
                ParsedSample parsed = decodeSample(bytes, mime);
                if (parsed.cues != null && !parsed.cues.isEmpty()) {
                    if (pendingText != null) {
                        cues.add(new SrtParser.Cue(pendingStart,
                                pendingEnd > pendingStart ? pendingEnd : Math.max(pendingStart + 500, startMs),
                                pendingText));
                        pendingText = null;
                        pendingEnd = -1;
                    }
                    cues.addAll(parsed.cues);
                } else if (parsed.text != null && !parsed.text.isEmpty()) {
                    if (pendingText != null) {
                        cues.add(new SrtParser.Cue(pendingStart,
                                pendingEnd > pendingStart ? pendingEnd : Math.max(pendingStart + 500, startMs),
                                pendingText));
                    }
                    pendingText = parsed.text;
                    pendingStart = parsed.startMs >= 0 ? parsed.startMs : startMs;
                    pendingEnd = parsed.endMs;
                } else if (pendingText != null) {
                    // Empty sample: marks the end of the previous cue.
                    cues.add(new SrtParser.Cue(pendingStart,
                            pendingEnd > pendingStart ? pendingEnd : Math.max(pendingStart + 500, startMs),
                            pendingText));
                    pendingText = null;
                    pendingEnd = -1;
                }
                if (!ex.advance()) break;
            }
            if (pendingText != null) {
                cues.add(new SrtParser.Cue(pendingStart,
                        pendingEnd > pendingStart ? pendingEnd : pendingStart + 3000, pendingText));
            }
        } catch (Exception ignored) {
        } finally {
            try {
                ex.unselectTrack(track);
            } catch (Exception ignored) {
            }
        }
        java.util.Collections.sort(cues, (a, b) -> Long.compare(a.startMs, b.startMs));
        return cues;
    }

    private static ParsedSample decodeSample(byte[] bytes, String mime) {
        ParsedSample out = new ParsedSample();
        String m = mime.toLowerCase(java.util.Locale.US);
        // MP4 timed text (tx3g): BS16 length-prefixed UTF-8 text.
        if (m.contains("tx3g") && bytes.length >= 2) {
            int len = ((bytes[0] & 0xFF) << 8) | (bytes[1] & 0xFF);
            if (len > 0 && 2 + len <= bytes.length) {
                out.text = cleanSampleText(new String(bytes, 2, len, StandardCharsets.UTF_8));
                return out;
            }
        }
        String raw = new String(bytes, StandardCharsets.UTF_8);
        // ASS/SSA samples carry their own Dialogue timings.
        if (m.contains("ssa") || m.contains("ass")) {
            for (String line : raw.split("\n")) {
                SrtParser.Cue c = SrtParser.parseDialogue(line.trim());
                if (c != null) {
                    if (out.cues == null) out.cues = new ArrayList<>();
                    out.cues.add(c);
                }
            }
            if (out.cues != null && !out.cues.isEmpty()) return out;
        }
        // Samples carrying their own timing lines (SRT blocks / WebVTT cues).
        if (raw.contains("-->")) {
            List<SrtParser.Cue> parsedCues = SrtParser.parse(raw);
            if (!parsedCues.isEmpty()) {
                out.cues = parsedCues;
                return out;
            }
        }
        out.text = cleanSampleText(raw);
        return out;
    }

    private static String cleanSampleText(String raw) {
        if (raw == null) return "";
        StringBuilder printable = new StringBuilder(raw.length());
        for (int i = 0; i < raw.length(); i++) {
            char c = raw.charAt(i);
            if (c == '\n' || c == '\t' || (c >= 0x20 && c != 0x7F)) printable.append(c);
        }
        String s = printable.toString().trim();
        // Strip MP4 sample box headers that leak into decoded text (vttc / vtcu boxes).
        for (String token : new String[]{"vttc", "vtcu", "stpp"}) {
            if (s.startsWith(token)) {
                s = s.substring(token.length()).trim();
                break;
            }
        }
        StringBuilder cleaned = new StringBuilder();
        for (String line : s.split("\n")) {
            String c = SrtParser.clean(line);
            if (c.isEmpty()) continue;
            if (cleaned.length() > 0) cleaned.append("\n");
            cleaned.append(c);
        }
        return cleaned.toString().trim();
    }
}
