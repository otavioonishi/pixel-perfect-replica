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

fun quoted(value: String): String =
    "\"" + value.replace("\\", "\\\\").replace("\"", "\\\"") + "\""

android {
    namespace = "dev.remotecontrol.agent"
    compileSdk = 35

    defaultConfig {
        applicationId = "dev.remotecontrol.agent"
        minSdk = 26
        targetSdk = 34
        versionCode = 1
        versionName = "1.0.0"

        buildConfigField("String", "SUPABASE_URL", quoted(supabaseUrl))
        buildConfigField("String", "SUPABASE_KEY", quoted(supabaseKey))
        buildConfigField("String", "TURN_URL", quoted(turnUrl))
        buildConfigField("String", "TURN_USERNAME", quoted(turnUsername))
        buildConfigField("String", "TURN_CREDENTIAL", quoted(turnCredential))
    }

    buildFeatures {
        buildConfig = true
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro",
            )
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
}
