package com.aj.videoplayer;

import android.app.Activity;
import android.app.Application;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;

import com.aj.videoplayer.vault.VaultManager;

/** Application singleton with global auto-lock for the encrypted private vault. */
public class App extends Application {
    private static App sInstance;
    private int startedCount;
    private final Handler handler = new Handler(Looper.getMainLooper());

    public static App get() {
        return sInstance;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        sInstance = this;
        registerActivityLifecycleCallbacks(new ActivityLifecycleCallbacks() {
            @Override
            public void onActivityStarted(Activity activity) {
                startedCount++;
                handler.removeCallbacks(backgroundLock);
            }

            @Override
            public void onActivityStopped(Activity activity) {
                startedCount = Math.max(0, startedCount - 1);
                if (startedCount == 0) {
                    // Delayed so normal Activity-to-Activity transitions do not lock the vault.
                    handler.postDelayed(backgroundLock, 400);
                }
            }

            @Override
            public void onActivityCreated(Activity a, Bundle s) {
            }

            @Override
            public void onActivityResumed(Activity a) {
            }

            @Override
            public void onActivityPaused(Activity a) {
            }

            @Override
            public void onActivitySaveInstanceState(Activity a, Bundle s) {
            }

            @Override
            public void onActivityDestroyed(Activity a) {
            }
        });
    }

    private final Runnable backgroundLock = () -> {
        if (startedCount == 0) VaultManager.get().lock();
    };
}
