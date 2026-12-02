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
 * Tells you when a newer Potli is on GitHub, however the app was installed. It
 * reads the latest release (one small request, nothing about you is sent) when
 * the app opens and every 25 minutes in the background, keeps what it found for
 * the banner in the app, and posts one notification per new version.
 */
object Updates {
  const val ACTION = "com.azannw.split.UPDATE_CHECK"
  private const val CODE = 3
  private const val ID = 73
  private const val MIN = 60L * 1000
  /** On opening the app: fresh enough if checked in the last 25 minutes. */
  const val ON_OPEN = 25 * MIN
  /** In the background: every 25 minutes (inexact; Android may batch it while the phone sleeps). */
  private const val EVERY = 25 * MIN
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

  /** The newer version and the page to get it, or null. `all` also returns one the banner was closed for. */
  fun found(ctx: Context, all: Boolean = false): Pair<String, String>? {
    val p = Notifier.prefs(ctx)
    val tag = p.getString("updTag", null) ?: return null
    if (!newer(tag, mine(ctx)) || (!all && p.getString("updDismissed", null) == tag)) return null
    // The latest release, not this tag's page: a newer one may be out by the time it is tapped.
    return tag.removePrefix("v") to PAGE
  }

  /**
   * The server's push said `tag` is out: keep it for the banner and show the notice now,
   * once per version (the same notice a check would show, so never two).
   */
  fun announce(ctx: Context, tag: String) {
    if (!Regex("""^v?\d+(\.\d+){0,3}$""").matches(tag)) return
    val p = Notifier.prefs(ctx)
    val known = p.getString("updTag", null)
    if (known == null || newer(tag, known)) p.edit().putString("updTag", tag).apply()
    if (newer(tag, mine(ctx)) && p.getString("updNotified", null) != tag && notify(ctx, tag.removePrefix("v"))) {
      p.edit().putString("updNotified", tag).apply()
    }
  }

  fun dismiss(ctx: Context, version: String) {
    Notifier.prefs(ctx).edit().putString("updDismissed", "v" + version.removePrefix("v")).apply()
  }

  /** Checks now when the last check is older than `maxAge` (0: always), and books the next background one. */
  fun ensure(ctx: Context, maxAge: Long = EVERY - 5 * MIN, done: (() -> Unit)? = null) {
    schedule(ctx)
    val last = Notifier.prefs(ctx).getLong("updCheckedAt", 0)
    if (System.currentTimeMillis() - last >= maxAge) check(ctx, done) else done?.invoke()
  }

  fun schedule(ctx: Context) {
    val am = ctx.getSystemService(AlarmManager::class.java) ?: return
    val intent = Intent(ctx, AlarmReceiver::class.java).setAction(ACTION)
    val pi = PendingIntent.getBroadcast(ctx, CODE, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    // Inexact: an update a few hours late is fine, and it needs no exact-alarm permission.
    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + EVERY, pi)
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
          val p = Notifier.prefs(app)
          p.edit().putString("updTag", tag).putLong("updCheckedAt", System.currentTimeMillis()).apply()
          // Told only once it showed: with notifications off, the next check tries again.
          if (tag.isNotEmpty() && newer(tag, mine(app)) && p.getString("updNotified", null) != tag && notify(app, tag.removePrefix("v"))) {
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

  /** True when the notification was posted. */
  private fun notify(ctx: Context, version: String): Boolean {
    val nm = NotificationManagerCompat.from(ctx)
    if (!nm.areNotificationsEnabled()) return false
    val open = PendingIntent.getActivity(
      ctx,
      CODE,
      Intent(Intent.ACTION_VIEW, Uri.parse(PAGE)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
    val n = NotificationCompat.Builder(ctx, Notifier.CH_UPDATES)
      .setSmallIcon(R.drawable.ic_notification)
      .setContentTitle("Potli $version is out")
      .setContentText("Tap to download it.")
      .setContentIntent(open)
      .setAutoCancel(true)
      .build()
    return try {
      nm.notify(ID, n)
      true
    } catch (e: SecurityException) {
      false
    }
  }
}
