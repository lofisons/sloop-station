// Silk's parts for Compose, as a library module. The app's root build gives the
// versions of both plugins.
plugins {
    id("com.android.library")
    id("org.jetbrains.kotlin.plugin.compose")
}
android {
    namespace = "app.lofisons.silk"
    compileSdk {
        version = release(37) { minorApiLevel = 2 }
    }
    defaultConfig { minSdk = 26 }
    buildFeatures { compose = true }
}
dependencies {
    api(platform("androidx.compose:compose-bom:2026.11.01"))
    api("androidx.compose.ui:ui")
    api("androidx.compose.foundation:foundation")
    testImplementation("junit:junit:4.13.2")
}
