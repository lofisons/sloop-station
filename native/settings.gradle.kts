// SLOOP Station for Android, native: Kotlin and Jetpack Compose, printed in Silk.
pluginManagement {
    repositories {
        google()
        // Maven Central as Google serves it, for networks that refuse repo.maven.apache.org
        maven("https://maven-central.storage-download.googleapis.com/maven2/")
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        maven("https://maven-central.storage-download.googleapis.com/maven2/")
        mavenCentral()
    }
}
rootProject.name = "sloop-station"
include(":app", ":silk")
