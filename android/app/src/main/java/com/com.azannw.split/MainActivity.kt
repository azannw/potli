package com.azannw.split

import android.content.Intent
import android.graphics.drawable.ColorDrawable
import android.os.Bundle
import androidx.core.content.ContextCompat
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

class MainActivity : ReactActivity() {

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "Split"

  /**
   * react-native-screens cannot restore its screens after Android recreates the
   * activity (for example when the system kills and restores it), so the saved
   * state is not handed on: the app starts fresh instead of crashing.
   *
   * Opened from a notification (a quick-add icon, a reminder), the window behind the
   * app is the plain dark ground, without the potli: the app opens straight on the
   * screen that was asked for, with no opening screen first.
   */
  override fun onCreate(savedInstanceState: Bundle?) {
    if (fromNotification(intent)) {
      window.setBackgroundDrawable(ColorDrawable(ContextCompat.getColor(this, R.color.app_bg)))
    }
    super.onCreate(null)
  }

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   *
   * The app is told at once how it was opened (`url`, `push`), so its first frame is
   * already the right screen, with no wait for Linking to answer.
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate =
      object : DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled) {
        override fun getLaunchOptions(): Bundle {
          val out = Bundle()
          val i = plainActivity.intent
          link(i)?.let { out.putString("url", it) }
          if (isPush(i)) out.putBoolean("push", true)
          return out
        }
      }

  companion object {
    private fun link(i: Intent?): String? = i?.dataString?.takeIf { it.startsWith("hisaab://") }

    /** A group reminder tapped in the shade: Firebase puts its message id in the extras. */
    private fun isPush(i: Intent?): Boolean = i?.extras?.containsKey("google.message_id") == true

    fun fromNotification(i: Intent?): Boolean = link(i) != null || isPush(i)
  }
}
