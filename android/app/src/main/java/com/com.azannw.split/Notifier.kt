package com.azannw.split

import android.app.ActivityOptions
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.net.Uri
import android.os.Build
import android.widget.RemoteViews
import android.window.SplashScreen
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/**
 * Two local notifications, both drawn from what the app last stored:
 *  - Quick add: always in the shade, four icons (Activity, Search, Groups, Add)
 *    and no amounts, so nothing about your money shows in the shade.
 *  - Daily reminder: once a day at the chosen time, only if nothing was added that day.
 */
object Notifier {
  const val CH_QUICK = "quickadd"
  const val CH_DAILY = "daily"
  const val CH_REMINDERS = "reminders"
  const val CH_PC = "pc"
  const val CH_UPDATES = "updates"
  private const val ID_QUICK = 71
  private const val ID_DAILY = 72
  const val ACTION_DAILY = "com.azannw.split.DAILY"
  /** The quick-add bar was swiped away: it comes back, as Money Manager's does. */
  const val ACTION_QUICK_GONE = "com.azannw.split.QUICK_GONE"

  fun prefs(ctx: Context): SharedPreferences = ctx.getSharedPreferences("hisaab", Context.MODE_PRIVATE)

  fun channels(ctx: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = ctx.getSystemService(NotificationManager::class.java)
    nm.createNotificationChannel(NotificationChannel(CH_REMINDERS, "Reminders from groups", NotificationManager.IMPORTANCE_HIGH))
    nm.createNotificationChannel(
      NotificationChannel(CH_UPDATES, "App updates", NotificationManager.IMPORTANCE_DEFAULT).apply {
        description = "When a new Potli is out"
      },
    )
    nm.createNotificationChannel(
      NotificationChannel(CH_QUICK, "Quick add", NotificationManager.IMPORTANCE_LOW).apply {
        setShowBadge(false)
        description = "Add an entry from the notification shade"
      },
    )
    nm.createNotificationChannel(
      NotificationChannel(CH_DAILY, "Daily reminder", NotificationManager.IMPORTANCE_DEFAULT).apply {
        description = "A reminder to add the day's entries"
      },
    )
    nm.createNotificationChannel(
      NotificationChannel(CH_PC, "PC Manager", NotificationManager.IMPORTANCE_LOW).apply {
        setShowBadge(false)
        description = "Shows while a computer on your Wi-Fi can open Potli"
      },
    )
  }

  private fun today(): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

  /** Opens the app at a hisaab:// address; the app routes it (for example to Add). */
  private fun open(ctx: Context, url: String, code: Int): PendingIntent {
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url), ctx, MainActivity::class.java)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    // Android 13+: open on the plain dark ground, not the potli. A tap here asks for
    // one screen (Add, Search), and an opening screen in front of it only slows it.
    val opts = if (Build.VERSION.SDK_INT >= 33) {
      ActivityOptions.makeBasic().setSplashScreenStyle(SplashScreen.SPLASH_SCREEN_STYLE_SOLID_COLOR).toBundle()
    } else {
      null
    }
    return PendingIntent.getActivity(ctx, code, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT, opts)
  }

  private fun broadcast(ctx: Context, action: String, code: Int): PendingIntent {
    val intent = Intent(ctx, AlarmReceiver::class.java).setAction(action)
    return PendingIntent.getBroadcast(ctx, code, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
  }

  fun refresh(ctx: Context) {
    channels(ctx)
    val p = prefs(ctx)
    if (p.getBoolean("quickAdd", false)) {
      postQuick(ctx)
    } else {
      NotificationManagerCompat.from(ctx).cancel(ID_QUICK)
    }
    if (p.getBoolean("reminder", false)) {
      schedule(ctx, ACTION_DAILY, 2, nextAt(p.getInt("hour", 21), p.getInt("minute", 30)))
    } else {
      cancel(ctx, ACTION_DAILY, 2)
    }
  }

  /** The same row of icons collapsed and expanded; Android adds the name above it when expanded. */
  private fun quickRow(ctx: Context): RemoteViews {
    val row = RemoteViews(ctx.packageName, R.layout.notif_quick)
    row.setOnClickPendingIntent(R.id.activity, open(ctx, "hisaab://activity", 15))
    row.setOnClickPendingIntent(R.id.search, open(ctx, "hisaab://search", 16))
    row.setOnClickPendingIntent(R.id.groups, open(ctx, "hisaab://groups", 17))
    row.setOnClickPendingIntent(R.id.add, open(ctx, "hisaab://add/expense", 11))
    return row
  }

  fun postQuick(ctx: Context) {
    val nm = NotificationManagerCompat.from(ctx)
    if (!nm.areNotificationsEnabled()) return
    val n = NotificationCompat.Builder(ctx, CH_QUICK)
      .setSmallIcon(R.drawable.ic_notification)
      .setStyle(NotificationCompat.DecoratedCustomViewStyle())
      .setCustomContentView(quickRow(ctx))
      .setCustomBigContentView(quickRow(ctx))
      .setContentTitle("Potli")
      .setContentIntent(open(ctx, "hisaab://home", 10))
      .setOngoing(true)
      // Android 14+ lets an ongoing notice be swiped away; this puts it straight back.
      .setDeleteIntent(broadcast(ctx, ACTION_QUICK_GONE, 4))
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setShowWhen(false)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      // Not on the lock screen: it is a shortcut for when the phone is in use.
      .setVisibility(NotificationCompat.VISIBILITY_SECRET)
      .build()
    try {
      nm.notify(ID_QUICK, n)
    } catch (e: SecurityException) {
      // Notifications were turned off between the check and here.
    }
  }

  fun postDaily(ctx: Context) {
    val p = prefs(ctx)
    if (!p.getBoolean("reminder", false)) return
    if (p.getString("lastLogged", null) == today()) return
    // An alarm that arrived after midnight belongs to yesterday: say nothing.
    val c = Calendar.getInstance()
    val nowMin = c.get(Calendar.HOUR_OF_DAY) * 60 + c.get(Calendar.MINUTE)
    if (nowMin < p.getInt("hour", 21) * 60 + p.getInt("minute", 30)) return
    val nm = NotificationManagerCompat.from(ctx)
    if (!nm.areNotificationsEnabled()) return
    val n = NotificationCompat.Builder(ctx, CH_DAILY)
      .setSmallIcon(R.drawable.ic_notification)
      .setContentTitle("Nothing added today")
      .setContentText("Add today's spending")
      .setContentIntent(open(ctx, "hisaab://add/expense", 14))
      .setAutoCancel(true)
      .build()
    try {
      nm.notify(ID_DAILY, n)
    } catch (e: SecurityException) {
    }
  }

  /** The next time the clock shows hour:minute (today if still ahead, else tomorrow). */
  private fun nextAt(hour: Int, minute: Int): Long {
    val c = Calendar.getInstance()
    c.set(Calendar.HOUR_OF_DAY, hour)
    c.set(Calendar.MINUTE, minute)
    c.set(Calendar.SECOND, 0)
    c.set(Calendar.MILLISECOND, 0)
    if (c.timeInMillis <= System.currentTimeMillis() + 1000) c.add(Calendar.DAY_OF_YEAR, 1)
    return c.timeInMillis
  }

  // Inexact on purpose: no exact-alarm permission, and a few minutes late is fine for a reminder.
  private fun schedule(ctx: Context, action: String, code: Int, at: Long) {
    val am = ctx.getSystemService(AlarmManager::class.java) ?: return
    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, broadcast(ctx, action, code))
  }

  private fun cancel(ctx: Context, action: String, code: Int) {
    val am = ctx.getSystemService(AlarmManager::class.java) ?: return
    am.cancel(broadcast(ctx, action, code))
  }

  fun onAlarm(ctx: Context, action: String?) {
    when (action) {
      ACTION_DAILY -> {
        postDaily(ctx)
        refresh(ctx)
      }
      // Boot clears notifications and alarms; an app update clears alarms.
      ACTION_QUICK_GONE -> if (prefs(ctx).getBoolean("quickAdd", false)) postQuick(ctx)
      Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED -> refresh(ctx)
    }
  }
}

class AlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    Notifier.onAlarm(context, intent.action)
    // The daily update check, and one after a restart or an install, without opening the app.
    if (intent.action == Updates.ACTION || intent.action == Intent.ACTION_BOOT_COMPLETED || intent.action == Intent.ACTION_MY_PACKAGE_REPLACED) {
      // The check goes over the network: keep the receiver alive until it ends.
      val pending = goAsync()
      Updates.ensure(context) { pending.finish() }
    }
  }
}
