import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

/*
 * Optional signing configuration. AJBOI VPN release builds are signed only when the
 * operator supplies real signing material. Credentials never enter the repository:
 * they are read from ~/.gradle/gradle.properties, the environment, or a local
 * (git-ignored) signing.properties file at the project root.
 */
val signingProps = Properties().apply {
    val localFile = rootProject.file("signing.properties")
    if (localFile.exists()) localFile.inputStream().use { load(it) }
    fun envOrProp(key: String): String? =
        System.getenv(key) ?: (project.findProperty(key) as String?)
    for (key in listOf("AJBOI_STORE_FILE", "AJBOI_STORE_PASSWORD", "AJBOI_KEY_ALIAS", "AJBOI_KEY_PASSWORD")) {
        envOrProp(key)?.let { setProperty(key, it) }
    }
}
val hasSigning = signingProps.getProperty("AJBOI_STORE_FILE") != null &&
    rootProject.file(signingProps.getProperty("AJBOI_STORE_FILE")).exists()

android {
    namespace = "com.ajboi.vpn"
    compileSdk = (project.findProperty("ajboiCompileSdk") as String?)?.toInt() ?: 35

    defaultConfig {
        applicationId = "com.ajboi.vpn"
        minSdk = 24
        targetSdk = (project.findProperty("ajboiTargetSdk") as String?)?.toInt() ?: 35
        versionCode = 1
        versionName = "1.0.0"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        vectorDrawables.useSupportLibrary = true

        // Base URL of the AJBOI control-plane API. Override per build:
        //   ./gradlew assembleDebug -PajboiApiBaseUrl=https://api.example.com/
        // A trailing slash is required (retrofit-style base URL semantics).
        val apiBaseUrl = (project.findProperty("ajboiApiBaseUrl") as String?) ?: "https://api.ajboi.vpn/"
        buildConfigField("String", "API_BASE_URL", "\"$apiBaseUrl\"")
        buildConfigField("String", "APP_VERSION_NAME", "\"$versionName\"")
    }

    if (hasSigning) {
        signingConfigs {
            create("release") {
                storeFile = rootProject.file(signingProps.getProperty("AJBOI_STORE_FILE"))
                storePassword = signingProps.getProperty("AJBOI_STORE_PASSWORD")
                keyAlias = signingProps.getProperty("AJBOI_KEY_ALIAS")
                keyPassword = signingProps.getProperty("AJBOI_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
            isMinifyEnabled = false
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (hasSigning) signingConfig = signingConfigs.getByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
        freeCompilerArgs += "-Xjvm-default=all"
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    packaging {
        resources.excludes += setOf("/META-INF/{AL2.0,LGPL2.1}", "/META-INF/DEPENDENCIES")
    }
    testOptions {
        unitTests.isReturnDefaultValues = true
    }
    lint {
        // MissingTranslation is reported but does not fail the build: AJBOI ships en + pidgin (naija) copy.
        disable += setOf("MissingTranslation", "ExtraTranslation")
        abortOnError = false
    }
}

dependencies {
    // WireGuard: the official upstream userspace library (wg-go + wg-tools).
    // Version strategy is documented in docs/BUILD.md:
    //   Pin a version that is actually PUBLISHED to Maven Central, not merely tagged upstream.
    //   upstream git tags and Maven artifacts do not line up (1.0.20231018 is a tag only and
    //   never reached Maven, which fails the build with ModuleVersionNotFoundException), so
    //   verify a candidate against
    //     https://repo1.maven.org/maven2/com/wireguard/android/tunnel/maven-metadata.xml
    //   before changing it. 1.0.20230706 is the newest published release built against
    //   compileSdk 34, which is what this compileSdk 35 / AGP 8.7 toolchain can consume;
    //   the 2025+ artifacts declare compileSdk 36 and need compileSdk/targetSdk 36 plus
    //   AGP 8.10+/Gradle 8.14.
    implementation("com.wireguard.android:tunnel:${project.findProperty("ajboiWireGuardVersion") ?: "1.0.20230706"}")

    val composeBom = platform("androidx.compose:compose-bom:2024.12.01")
    implementation(composeBom)
    androidTestImplementation(composeBom)

    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    implementation("androidx.lifecycle:lifecycle-service:2.8.7")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3:1.3.1")
    // Only Icons.Filled.Refresh is used; the extended icon set (thousands of vectors) is not.
    implementation("androidx.compose.material:material-icons-core")

    // Deliberately small surface for a component that holds a tunnel open:
    //  - no kotlinx.serialization: the control-plane schema is four flat DTOs, parsed by
    //    net/Json.kt, so a codegen plugin and its reflective runtime are not needed.
    //  - no androidx.security:security-crypto: profiles and the device identity are sealed with
    //    AES-256-GCM under a non-exportable Keystore key (data/DeviceKeyBox.kt). Two keystore
    //    layers protect the same bytes and only add failure modes.
    //  - no androidx.datastore: ten scalars of preferences live in SharedPreferences behind
    //    data/SettingsStore.kt.
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")

    testImplementation("junit:junit:4.13.2")

    androidTestImplementation("androidx.test.ext:junit:1.2.1")
    androidTestImplementation("androidx.test:runner:1.6.2")
    androidTestImplementation("androidx.test:rules:1.6.1")
    debugImplementation("androidx.compose.ui:ui-tooling")
}
