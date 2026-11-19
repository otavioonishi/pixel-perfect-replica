import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Values come from Gradle properties (-PsupabaseUrl=...) or environment
// variables, so the CI can inject them without touching the repository.
val supabaseUrl = (findProperty("supabaseUrl") as String? ?: System.getenv("SUPABASE_URL") ?: "").trim()
val supabaseKey =
    (findProperty("supabaseKey") as String? ?: System.getenv("SUPABASE_PUBLISHABLE_KEY") ?: "").trim()
val turnUrl = (findProperty("turnUrl") as String? ?: System.getenv("TURN_URL") ?: "").trim()
val turnUsername = (findProperty("turnUsername") as String? ?: System.getenv("TURN_USERNAME") ?: "").trim()
val turnCredential =
    (findProperty("turnCredential") as String? ?: System.getenv("TURN_CREDENTIAL") ?: "").trim()

// FCM is optional: without these values Firebase is never initialized, the app
// keeps working with the Realtime/polling discovery it always used.
val fcmProjectId = (findProperty("fcmProjectId") as String? ?: System.getenv("FCM_PROJECT_ID") ?: "").trim()
val fcmApiKey = (findProperty("fcmApiKey") as String? ?: System.getenv("FCM_API_KEY") ?: "").trim()
val fcmAppId = (findProperty("fcmAppId") as String? ?: System.getenv("FCM_APP_ID") ?: "").trim()
val fcmSenderId = (findProperty("fcmSenderId") as String? ?: System.getenv("FCM_SENDER_ID") ?: "").trim()

fun quoted(value: String): String =
    "\"" + value.replace("\\", "\\\\").replace("\"", "\\\"") + "\""

// Release signing is configured via Gradle properties or environment variables so
// secrets/keystore stay out of the repository. Provide:
//   RELEASE_STORE_FILE, RELEASE_STORE_PASSWORD, RELEASE_KEY_ALIAS, RELEASE_KEY_PASSWORD
// (or the same names as -P Gradle properties). If not provided, release builds remain
// unsigned (useful for local checks) — do not publish/distribute unsigned release APKs.
val releaseStoreFile =
    (findProperty("RELEASE_STORE_FILE") as String? ?: System.getenv("RELEASE_STORE_FILE") ?: "").trim()
val releaseStorePassword =
    (findProperty("RELEASE_STORE_PASSWORD") as String? ?: System.getenv("RELEASE_STORE_PASSWORD") ?: "").trim()
val releaseKeyAlias =
    (findProperty("RELEASE_KEY_ALIAS") as String? ?: System.getenv("RELEASE_KEY_ALIAS") ?: "").trim()
val releaseKeyPassword =
    (findProperty("RELEASE_KEY_PASSWORD") as String? ?: System.getenv("RELEASE_KEY_PASSWORD") ?: "").trim()

val hasReleaseSigning =
    releaseStoreFile.isNotBlank() &&
        releaseStorePassword.isNotBlank() &&
        releaseKeyAlias.isNotBlank() &&
        releaseKeyPassword.isNotBlank() &&
        file(releaseStoreFile).exists()

android {
    namespace = "dev.remotecontrol.agent"
    compileSdk = 36

    defaultConfig {
        applicationId = "dev.remotecontrol.agent"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "1.0.0"

        buildConfigField("String", "SUPABASE_URL", quoted(supabaseUrl))
        buildConfigField("String", "SUPABASE_KEY", quoted(supabaseKey))
        buildConfigField("String", "TURN_URL", quoted(turnUrl))
        buildConfigField("String", "TURN_USERNAME", quoted(turnUsername))
        buildConfigField("String", "TURN_CREDENTIAL", quoted(turnCredential))
        buildConfigField("String", "FCM_PROJECT_ID", quoted(fcmProjectId))
        buildConfigField("String", "FCM_API_KEY", quoted(fcmApiKey))
        buildConfigField("String", "FCM_APP_ID", quoted(fcmAppId))
        buildConfigField("String", "FCM_SENDER_ID", quoted(fcmSenderId))
    }

    signingConfigs {
        if (hasReleaseSigning) {
            create("release") {
                storeFile = file(releaseStoreFile)
                storePassword = releaseStorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
            }
        }
    }

    buildFeatures {
        buildConfig = true
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            // O APK é distribuído por download direto, e as .so do WebRTC somam
            // ~40 MB quando as quatro ABIs vão juntas. Manter só arm64-v8a deixa
            // o arquivo em ~15 MB, abaixo do limite de 25 MiB por arquivo de
            // hospedagens estáticas (Cloudflare). Use -PreleaseAbi=universal para
            // gerar o APK com todas as ABIs (emulador x86, aparelhos antigos).
            if ((findProperty("releaseAbi") as String? ?: "arm64-v8a") != "universal") {
                ndk {
                    abiFilters += listOf("arm64-v8a")
                }
            }
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro",
            )
            if (hasReleaseSigning) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    packaging {
        resources.excludes += setOf("/META-INF/{AL2.0,LGPL2.1}")
    }
}

dependencies {
    implementation("org.jetbrains.kotlin:kotlin-stdlib:2.0.21")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("io.github.webrtc-sdk:android:125.6422.07")
    // Initialized manually in AgentApp only when FCM_* build values are set.
    // No google-services.json/plugin needed (and no secrets in the repository).
    implementation("com.google.firebase:firebase-messaging:24.0.0")
}
