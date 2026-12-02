package com.azannw.split

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.os.Process

/**
 * Opens Potli again in a fresh process (for a new text size). It runs in its own
 * small process: it ends the old one, starts Potli, then ends itself.
 */
class RestartActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    Process.killProcess(intent.getIntExtra(PID, -1))
    packageManager.getLaunchIntentForPackage(packageName)?.let {
      startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK))
    }
    finish()
    Runtime.getRuntime().exit(0)
  }

  companion object {
    private const val PID = "pid"

    fun now(from: Activity) {
      from.startActivity(
        Intent(from, RestartActivity::class.java).putExtra(PID, Process.myPid()).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      )
      from.finish()
      Runtime.getRuntime().exit(0)
    }
  }
}
