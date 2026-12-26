plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "app.lofisons.sloop"
    compileSdk {
        version = release(37) { minorApiLevel = 2 }
    }
    defaultConfig {
        // the same app as the one in ../android, so that it takes its place on a phone that has it (signed with the same key)
        applicationId = "com.lofisons.sloopstation"
        minSdk = 29
        targetSdk = 37
        versionCode = 9
        versionName = "1.1.0"
    }
    signingConfigs {
        create("release") {
            // SLOOP_STATION_KEYSTORE and its passwords, as docs/BUILDING.md says; otherwise the debug key
            val store = System.getenv("SLOOP_STATION_KEYSTORE")
            storeFile = file(store ?: "${System.getProperty("user.home")}/.android/debug.keystore")
            storePassword = System.getenv("SLOOP_STATION_KEYSTORE_PASSWORD") ?: "android"
            keyAlias = System.getenv("SLOOP_STATION_KEY_ALIAS") ?: if (store != null) "sloopstation" else "androiddebugkey"
            keyPassword = System.getenv("SLOOP_STATION_KEY_PASSWORD") ?: System.getenv("SLOOP_STATION_KEYSTORE_PASSWORD") ?: "android"
        }
    }
    buildTypes {
        getByName("release") {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            signingConfig = signingConfigs.getByName("release")
        }
    }
    buildFeatures { compose = true }
}

dependencies {
    implementation(project(":silk"))
    implementation(platform("androidx.compose:compose-bom:2026.11.01"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.activity:activity-compose:1.13.0")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.11.1")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.11.1")
    implementation("androidx.core:core-ktx:1.19.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.11.0")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.jetbrains.kotlinx:kotlinx-coroutines-test:1.11.0")
}
