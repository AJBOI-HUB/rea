package ai.ajmovie.assistant.app

import ai.ajmovie.assistant.core.ALog
import ai.ajmovie.assistant.core.Prefs
import ai.ajmovie.assistant.overlay.NotificationHelper
import android.app.Application

class AjApp : Application() {

    override fun onCreate() {
        super.onCreate()
        Prefs.init(this)
        CrashHandler.install(this)
        NotificationHelper.ensureChannels(this)
        ALog.d("App", "AJ Movie AI started · sdk=${android.os.Build.VERSION.SDK_INT}")
    }
}
