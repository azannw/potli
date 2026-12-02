package com.azannw.split

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * Tells you when a newer Potli is on GitHub. Once a day it reads the latest
 * release (one request, nothing about you is sent), keeps what it found for the
 * banner in the app, and posts one notification per new version.
 */
object Updates {
  const val ACTION = "com.azannw.split.UPDATE_CHECK"
  private const val CODE = 3
  private const val ID = 73
  private const val DAY = 24L * 60 * 60 * 1000
  private const val API = "https://api.github.com/repos/azannw/potli/releases/latest"
  const val PAGE = "https://github.com/azannw/potli/releases/latest"

  private fun mine(ctx: Context): String =
    ctx.packageManager.getPackageInfo(ctx.packageName, 0).versionName ?: "0"

  /** "1.0.2" > "1.0.1", "1.1" > "1.0.9", "v1.2" reads as "1.2". */
  fun newer(theirs: String, ours: String): Boolean {
    fun nums(v: String) = v.trim().removePrefix("v").split('.').map { it.takeWhile(Char::isDigit).toIntOrNull() ?: 0 }
    val a = nums(theirs)
    val b = nums(ours)
    for (i in 0 until maxOf(a.size, b.size)) {
      val x = a.getOrElse(i) { 0 }
      val y = b.getOrElse(i) { 0 }
      if (x != y) return x > y
    }
    return false
  }

  /** What the banner shows: the newer version and its page, or null. */
  fun found(ctx: Context): Pair<String, String>? {
    val p = Notifier.prefs(ctx)
    val tag = p.getString("updTag", null) ?: return null
    if (!newer(tag, mine(ctx)) || p.getString("updDismissed", null) == tag) return null
    return tag.removePrefix("v") to (p.getString("updUrl", null) ?: PAGE)
  }

  fun dismiss(ctx: Context, version: String) {
    Notifier.prefs(ctx).edit().putString("updDismissed", "v" + version.removePrefix("v")).apply()
  }

  /** Checks now when the last check is about a day old, and books the next one. */
  fun ensure(ctx: Context, done: (() -> Unit)? = null) {
    schedule(ctx)
    val last = Notifier.prefs(ctx).getLong("updCheckedAt", 0)
    if (System.currentTimeMillis() - last > DAY - 60 * 60 * 1000) check(ctx, done) else done?.invoke()
  }

  fun schedule(ctx: Context) {
    val am = ctx.getSystemService(AlarmManager::class.java) ?: return
    val intent = Intent(ctx, AlarmReceiver::class.java).setAction(ACTION)
    val pi = PendingIntent.getBroadcast(ctx, CODE, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    // Inexact: an update a few hours late is fine, and it needs no exact-alarm permission.
    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + DAY, pi)
  }

  fun check(ctx: Context, done: (() -> Unit)? = null) {
    val app = ctx.applicationContext
    Thread {
      try {
        val c = URL(API).openConnection() as HttpURLConnection
        c.connectTimeout = 10_000
        c.readTimeout = 10_000
        c.setRequestProperty("Accept", "application/vnd.github+json")
        c.setRequestProperty("User-Agent", "Potli")
        if (c.responseCode == 200) {
          val json = JSONObject(c.inputStream.bufferedReader().use { it.readText() })
          val tag = json.optString("tag_name")
          val url = json.optString("html_url").ifEmpty { PAGE }
          val p = Notifier.prefs(app)
          p.edit().putString("updTag", tag).putString("updUrl", url).putLong("updCheckedAt", System.currentTimeMillis()).apply()
          if (tag.isNotEmpty() && newer(tag, mine(app)) && p.getString("updNotified", null) != tag) {
            notify(app, tag.removePrefix("v"), url)
            p.edit().putString("updNotified", tag).apply()
          }
        }
        c.disconnect()
      } catch (e: Exception) {
        // No network or GitHub is down: try again at the next check.
      } finally {
        done?.invoke()
      }
    }.start()
  }

  private fun notify(ctx: Context, version: String, url: String) {
    val nm = NotificationManagerCompat.from(ctx)
    if (!nm.areNotificationsEnabled()) return
    val open = PendingIntent.getActivity(
      ctx,
      CODE,
      Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
    val n = NotificationCompat.Builder(ctx, Notifier.CH_UPDATES)
      .setSmallIcon(R.drawable.ic_notification)
      .setContentTitle("Potli $version is out")
      .setContentText("Tap to download it.")
      .setContentIntent(open)
      .setAutoCancel(true)
      .build()
    try {
      nm.notify(ID, n)
    } catch (e: SecurityException) {
    }
  }
}
