package ai.ajmovie.assistant.core

import android.util.Log

/**
 * Tiny logging facade. Keeps a rolling in-memory ring buffer so the in-app
 * diagnostics screen can show what the engine is doing without a debugger.
 */
object ALog {
    private const val TAG = "AJMovieAI"
    private const val MAX = 400
    private val ring = ArrayDeque<String>()
    private val listeners = mutableListOf<(String) -> Unit>()

    fun d(tag: String, msg: String) = push("D/$tag", msg, null)

    fun w(tag: String, msg: String, t: Throwable? = null) = push("W/$tag", msg, t)

    fun e(tag: String, msg: String, t: Throwable? = null) = push("E/$tag", msg, t)

    private fun push(level: String, msg: String, t: Throwable?) {
        val line = "$level $msg" + (t?.let { " :: ${it.javaClass.simpleName}: ${it.message}" } ?: "")
        Log.println(
            if (level.startsWith("E")) Log.ERROR else if (level.startsWith("W")) Log.WARN else Log.DEBUG,
            TAG,
            line
        )
        synchronized(ring) {
            ring.addLast(line)
            while (ring.size > MAX) ring.removeFirst()
        }
        val snapshot = synchronized(listeners) { listeners.toList() }
        snapshot.forEach { runCatching { it(line) } }
    }

    fun recent(): List<String> = synchronized(ring) { ring.toList() }

    fun addListener(l: (String) -> Unit) {
        synchronized(listeners) { listeners.add(l) }
    }

    fun removeListener(l: (String) -> Unit) {
        synchronized(listeners) { listeners.remove(l) }
    }
}
