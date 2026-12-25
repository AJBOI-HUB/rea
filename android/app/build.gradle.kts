plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "ai.ajmovie.assistant"
    compileSdk = 34

    defaultConfig {
        applicationId = "ai.ajmovie.assistant"
        minSdk = 26
        targetSdk = 34
        versionCode = 1
        versionName = "1.0.0"
    }

    sourceSets {
        getByName("main") {
            manifest.srcFile("AndroidManifest.xml")
            res.srcDirs("res")
            java.srcDirs("src/main/kotlin")
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = false
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            // The published release APK uses the project keystore (see BUILD.md). Supply your
            // own keystore through ~/.gradle/gradle.properties or the environment instead of
            // hard-coding secrets here.
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_1_8
        targetCompatibility = JavaVersion.VERSION_1_8
    }

    kotlinOptions {
        jvmTarget = "1.8"
    }

    // No AndroidX, no Compose: the UI is framework-only, exactly as in the script build.
    buildFeatures {
        buildConfig = false
        viewBinding = false
    }

    packaging {
        resources.excludes += setOf("META-INF/*.kotlin_module", "kotlin/**", "META-INF/*.version")
    }
}

dependencies {
    // Intentionally empty — the app depends on the Android framework and the Kotlin stdlib only.
    implementation(kotlin("stdlib"))
}
