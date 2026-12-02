package com.azannw.split

import android.app.Application
import android.content.Context
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          add(HisaabPackage())
        },
    )
  }

  // Potli's text size (More > Text size), before React Native reads the display settings.
  override fun attachBaseContext(base: Context) {
    super.attachBaseContext(TextSize.wrap(base))
  }

  override fun onCreate() {
    super.onCreate()
    loadReactNative(this)
    // "reminders" is the channel the Worker sends group reminders on.
    Notifier.channels(this)
  }
}
