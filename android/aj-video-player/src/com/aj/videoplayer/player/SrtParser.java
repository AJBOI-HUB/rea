package com.aj.videoplayer.player;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

/** Robust SRT / WebVTT-ish subtitle parser with HTML tag stripping and timing sync support. */
public class SrtParser {
    public static class Cue {
        public final long startMs;
        public final long endMs;
        public final String text;

        public Cue(long startMs, long endMs, String text) {
            this.startMs = startMs;
            this.endMs = endMs;
            this.text = text;
        }
    }

    public static List<Cue> parse(String raw) {
        List<Cue> cues = new ArrayList<>();
        if (raw == null || raw.isEmpty()) return cues;
        String content = raw.replace("\r\n", "\n").replace('\r', '\n');
        if (content.charAt(0) == '\uFEFF') content = content.substring(1);
        // Handle UTF-8 replacement characters from wrongly encoded files by falling back to Latin-1.
        if (content.indexOf('\uFFFD') >= 0) {
            try {
                content = new String(content.getBytes(StandardCharsets.ISO_8859_1), StandardCharsets.UTF_8);
            } catch (Exception ignored) {
            }
        }
        String[] blocks = content.split("\n{2,}");
        for (String block : blocks) {
            String[] lines = block.trim().split("\n");
            if (lines.length == 0) continue;
            int idx = 0;
            // Skip numeric cue index (or WEBVTT header).
            String first = lines[0].trim();
            if (first.startsWith("WEBVTT")) idx = 1;
            else if (isNumber(first)) idx = 1;
            if (idx >= lines.length) continue;
            String timing = lines[idx].trim();
            int arrow = timing.indexOf("-->");
            if (arrow < 0) continue;
            long start = parseTime(timing.substring(0, arrow).trim());
            String endPart = timing.substring(arrow + 3).trim();
            int cut = endPart.indexOf(' ');
            if (cut >= 0) endPart = endPart.substring(0, cut);
            long end = parseTime(endPart);
            if (start < 0 || end <= start) continue;
            StringBuilder sb = new StringBuilder();
            for (int i = idx + 1; i < lines.length; i++) {
                if (sb.length() > 0) sb.append('\n');
                sb.append(clean(lines[i]));
            }
            String text = sb.toString().trim();
            if (!text.isEmpty()) cues.add(new Cue(start, end, text));
        }
        Collections.sort(cues, Comparator.comparingLong(c -> c.startMs));
        return cues;
    }

    private static boolean isNumber(String s) {
        if (s.isEmpty()) return false;
        for (int i = 0; i < s.length(); i++) {
            if (!Character.isDigit(s.charAt(i))) return false;
        }
        return true;
    }

    private static long parseTime(String s) {
        try {
            // HH:MM:SS,mmm or MM:SS.mmm or HH:MM:SS.mmm
            String[] parts = s.replace(',', '.').split(":");
            if (parts.length < 2 || parts.length > 3) return -1;
            double sec;
            if (parts.length == 3) {
                sec = Integer.parseInt(parts[0]) * 3600.0
                        + Integer.parseInt(parts[1]) * 60.0
                        + Double.parseDouble(parts[2]);
            } else {
                sec = Integer.parseInt(parts[0]) * 60.0 + Double.parseDouble(parts[1]);
            }
            return (long) (sec * 1000);
        } catch (Exception e) {
            return -1;
        }
    }

    private static String clean(String line) {
        // Strip simple SRT/HTML formatting tags and convert \N to newline.
        String s = line.replace("\\N", "\n").replace("\\n", "\n");
        s = s.replaceAll("<[^>]+>", "");
        return s.replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">")
                .replace("&#39;", "'").replace("&quot;", "\"").trim();
    }
}
