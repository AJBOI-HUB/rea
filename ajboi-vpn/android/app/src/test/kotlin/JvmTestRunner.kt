import org.junit.Test

/**
 * Standalone runner for the app's JVM unit tests.
 *
 * The Android Gradle plugin normally provides a JUnit4 runner; this file exists so the same
 * test classes can also be exercised by a plain JVM with no Android SDK present, which is how
 * they were verified in a container without Gradle. Not part of the APK.
 */
fun main(args: Array<String>) {
    var run = 0
    var failed = 0
    for (name in args) {
        val cls = Class.forName(name)
        for (m in cls.declaredMethods.sortedBy { it.name }) {
            if (m.getAnnotation(Test::class.java) == null) continue
            run++
            val expected = m.getAnnotation(Test::class.java).expected.java
            val instance = cls.getDeclaredConstructor().newInstance()
            try {
                m.invoke(instance)
                if (expected != Throwable::class.java) {
                    failed++
                    println("FAIL  $name.${m.name}: expected ${expected.simpleName} but nothing was thrown")
                } else {
                    println("PASS  $name.${m.name}")
                }
            } catch (e: java.lang.reflect.InvocationTargetException) {
                val thrown = e.targetException
                if (expected != Throwable::class.java && expected.isInstance(thrown)) {
                    println("PASS  $name.${m.name} (threw ${thrown.javaClass.simpleName})")
                } else {
                    failed++
                    println("FAIL  $name.${m.name}: $thrown")
                }
            }
        }
    }
    println("---")
    println("$run run, $failed failed")
    if (failed > 0) kotlin.system.exitProcess(1)
}
