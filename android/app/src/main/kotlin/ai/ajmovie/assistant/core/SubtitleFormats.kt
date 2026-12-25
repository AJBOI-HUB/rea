package ai.ajmovie.assistant.core

/**
 * SRT / WebVTT parsing and serialisation.
 *
 * Pure Kotlin (no Android imports) so it is directly unit-testable on the JVM.
 */
object SubtitleFormats {

    class ParseResult(val cues: List<SubtitleCue>, val warnings: List<String>)

    fun parse(text: String, fileName: String = ""): ParseResult {
        val normalized = text.replace("\r\n", "\n").replace('\r', '\n')
        return if (looksLikeVtt(normalized, fileName)) parseVtt(normalized) else parseSrt(normalized)
    }

    private fun looksLikeVtt(text: String, fileName: String): Boolean {
        if (fileName.lowercase().endsWith(".vtt")) return true
        return text.trimStart().startsWith("WEBVTT")
    }

    // ------------------------------------------------------------------ SRT in
    fun parseSrt(text: String): ParseResult {
        val cues = mutableListOf<SubtitleCue>()
        val warnings = mutableListOf<String>()
        val blocks = text.replace("\r\n", "\n").split(Regex("\n\\s*\n"))
        for (block in blocks) {
            val lines = block.trim('\n').lines().filter { it.isNotBlank() || it.isEmpty() }
            if (lines.isEmpty()) continue
            var idx = 0
            if (lines[0].trim().toIntOrNull() != null) idx = 1
            if (idx >= lines.size) continue
            val timeLine = lines[idx]
            val arrow = timeLine.indexOf("-->")
            if (arrow < 0) {
                warnings.add("Skipped block without timing: ${timeLine.take(40)}")
                continue
            }
            val start = parseSrtTime(timeLine.substring(0, arrow).trim())
            val endRaw = timeLine.substring(arrow + 3).trim().split(" ").firstOrNull() ?: ""
            val end = parseSrtTime(endRaw)
            if (start < 0 || end < 0) {
                warnings.add("Bad timestamp: $timeLine")
                continue
            }
            val body = lines.drop(idx + 1).joinToString("\n")
                .replace(Regex("<[^>]+>"), "")
                .trim()
            if (body.isEmpty()) continue
            cues.add(SubtitleCue(start, maxOf(end, start + 400), body))
        }
        return ParseResult(cues.sortedBy { it.startMs }, warnings)
    }

    private fun parseSrtTime(raw: String): Long {
        if (raw.isEmpty()) return -1
        val cleaned = raw.trim().replace(',', '.')
        val parts = cleaned.split(":")
        return runCatching {
            when (parts.size) {
                3 -> {
                    val h = parts[0].toLong(); val m = parts[1].toLong()
                    val s = parts[2].toDouble()
                    ((h * 3600 + m * 60) * 1000).toLong() + (s * 1000).toLong()
                }
                2 -> {
                    val m = parts[0].toLong(); val s = parts[1].toDouble()
                    (m * 60 * 1000) + (s * 1000).toLong()
                }
                else -> {
                    val s = parts[0].toDouble()
                    (s * 1000).toLong()
                }
            }
        }.getOrDefault(-1)
    }

    // ------------------------------------------------------------------ VTT in
    fun parseVtt(text: String): ParseResult {
        val cues = mutableListOf<SubtitleCue>()
        val warnings = mutableListOf<String>()
        val body = text.replace("\r\n", "\n").replace('\r', '\n')
            .substringAfter("WEBVTT", "")
        val blocks = body.split(Regex("\n\\s*\n"))
        for (block in blocks) {
            val lines = block.trim('\n').lines()
            val timeIdx = lines.indexOfFirst { it.contains("-->") }
            if (timeIdx < 0) continue
            val timeLine = lines[timeIdx]
            val arrow = timeLine.indexOf("-->")
            val start = parseVttTime(timeLine.substring(0, arrow).trim())
            val endRaw = timeLine.substring(arrow + 3).trim().split(" ").firstOrNull() ?: ""
            val end = parseVttTime(endRaw)
            if (start < 0 || end < 0) {
                warnings.add("Bad timestamp: $timeLine")
                continue
            }
            val bodyText = lines.drop(timeIdx + 1).joinToString("\n")
                .replace(Regex("<[^>]+>"), "")
                .replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">")
                .replace("&nbsp;", " ")
                .trim()
            if (bodyText.isEmpty()) continue
            cues.add(SubtitleCue(start, maxOf(end, start + 400), bodyText))
        }
        return ParseResult(cues.sortedBy { it.startMs }, warnings)
    }

    private fun parseVttTime(raw: String): Long {
        val cleaned = raw.trim().replace(',', '.')
        if (cleaned.isEmpty()) return -1
        val parts = cleaned.split(":")
        return runCatching {
            when (parts.size) {
                3 -> {
                    val h = parts[0].toLong(); val m = parts[1].toLong(); val s = parts[2].toDouble()
                    ((h * 3600 + m * 60) * 1000).toLong() + (s * 1000).toLong()
                }
                2 -> {
                    val m = parts[0].toLong(); val s = parts[1].toDouble()
                    (m * 60 * 1000) + (s * 1000).toLong()
                }
                else -> (parts[0].toDouble() * 1000).toLong()
            }
        }.getOrDefault(-1)
    }

    // ----------------------------------------------------------------- output
    fun toSrt(cues: List<SubtitleCue>, translated: Boolean = false): String {
        val sb = StringBuilder()
        cues.forEachIndexed { i, cue ->
            val body = if (translated) cue.translation ?: cue.text else cue.text
            sb.append(i + 1).append('\n')
            sb.append(fmtSrt(cue.startMs)).append(" --> ").append(fmtSrt(cue.endMs)).append('\n')
            sb.append(body.trim()).append("\n\n")
        }
        return sb.toString()
    }

    fun toVtt(cues: List<SubtitleCue>, translated: Boolean = false): String {
        val sb = StringBuilder("WEBVTT\n\n")
        cues.forEachIndexed { i, cue ->
            val body = if (translated) cue.translation ?: cue.text else cue.text
            sb.append(i + 1).append('\n')
            sb.append(fmtVtt(cue.startMs)).append(" --> ").append(fmtVtt(cue.endMs)).append('\n')
            sb.append(body.trim()).append("\n\n")
        }
        return sb.toString()
    }

    fun fmtSrt(ms: Long): String {
        val m = maxOf(0, ms)
        val h = m / 3_600_000
        val min = (m % 3_600_000) / 60_000
        val s = (m % 60_000) / 1000
        val milli = m % 1000
        return "%02d:%02d:%02d,%03d".format(h, min, s, milli)
    }

    fun fmtVtt(ms: Long): String = fmtSrt(ms).replace(',', '.')

    /** Apply a uniform delay (positive = subtitles appear later). */
    fun shift(cues: List<SubtitleCue>, deltaMs: Long): List<SubtitleCue> =
        cues.map { it.copy(startMs = maxOf(0, it.startMs + deltaMs), endMs = maxOf(0, it.endMs + deltaMs)) }

    /** Index of the cue visible at [positionMs] (with optional extra delay). */
    fun cueAt(cues: List<SubtitleCue>, positionMs: Long, delayMs: Long = 0): SubtitleCue? {
        val pos = positionMs - delayMs
        var lo = 0
        var hi = cues.size - 1
        var candidate: SubtitleCue? = null
        while (lo <= hi) {
            val mid = (lo + hi) / 2
            val cue = cues[mid]
            if (cue.startMs <= pos) {
                candidate = cue
                lo = mid + 1
            } else {
                hi = mid - 1
            }
        }
        val c = candidate ?: return null
        return if (pos <= c.endMs) c else null
    }
}
