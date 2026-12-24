// The Air Clock app for Android: phones, tablets, Google TV, Android TV and
// Fire TV, from one package. It shows airclock.net (see README.md here).
plugins {
    id("com.android.application")
}

android {
    namespace = "net.airclock.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "net.airclock.app"
        // Android 5.1: the oldest Fire TV sticks still in use.
        minSdk = 22
        targetSdk = 36
        versionCode = 1
        versionName = "1.0"
        // The site the app shows; -Pairclock.url=… points a build elsewhere.
        resValue("string", "base_url", providers.gradleProperty("airclock.url").getOrElse("https://airclock.net/"))
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }

    buildFeatures {
        resValues = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        abortOnError = true
        checkDependencies = true
    }
}

dependencies {
    testImplementation("junit:junit:4.13.2")
    androidTestImplementation("androidx.test:core:1.7.0")
    androidTestImplementation("androidx.test:runner:1.7.0")
    androidTestImplementation("androidx.test.ext:junit:1.3.0")
}
