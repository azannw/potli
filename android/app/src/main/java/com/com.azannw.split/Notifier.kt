package com.azannw.split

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
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/**
 * Two local notifications, both drawn from what the app last stored:
 *  - Quick add: always in the shade, today's and this month's spending, and
 *    buttons that open the Add screen. Redrawn just after midnight so "today"
 *    never shows yesterday's number.
 *  - Daily reminder: once a day at the chosen time, only if nothing was added that day.
 */
object Notifier {
  const val CH_QUICK = "quickadd"
  const val CH_DAILY = "daily"
  const val CH_REMINDERS = "reminders"
  private const val ID_QUICK = 71
  private const val ID_DAILY = 72
  const val ACTION_MIDNIGHT = "com.azannw.split.MIDNIGHT"
  const val ACTION_DAILY = "com.azannw.split.DAILY"

  fun prefs(ctx: Context): SharedPreferences = ctx.getSharedPreferences("hisaab", Context.MODE_PRIVATE)

  fun channels(ctx: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = ctx.getSystemService(NotificationManager::class.java)
    nm.createNotificationChannel(NotificationChannel(CH_REMINDERS, "Reminders from groups", NotificationManager.IMPORTANCE_HIGH))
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
  }

  private fun today(): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

  /** Opens the app at a hisaab:// address; the app routes it (for example to Add). */
  private fun open(ctx: Context, url: String, code: Int): PendingIntent {
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url), ctx, MainActivity::class.java)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    return PendingIntent.getActivity(ctx, code, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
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
      schedule(ctx, ACTION_MIDNIGHT, 1, nextAt(0, 1))
    } else {
      NotificationManagerCompat.from(ctx).cancel(ID_QUICK)
      cancel(ctx, ACTION_MIDNIGHT, 1)
    }
    if (p.getBoolean("reminder", false)) {
      schedule(ctx, ACTION_DAILY, 2, nextAt(p.getInt("hour", 21), p.getInt("minute", 30)))
    } else {
      cancel(ctx, ACTION_DAILY, 2)
    }
  }

  /** The texts for today. A later day than the app last wrote means nothing was spent yet that day. */
  private fun texts(p: SharedPreferences): Pair<String, String?> {
    val title = p.getString("title", null) ?: "Hisaab"
    val text = p.getString("text", null)
    val date = p.getString("date", null) ?: return title to text
    val now = today()
    if (now <= date) return title to text
    val zero = p.getString("zeroTitle", null) ?: title
    val periodEnd = p.getString("periodEnd", null)
    val nextEnd = p.getString("nextEnd", null)
    return when {
      periodEnd != null && now <= periodEnd -> zero to text
      nextEnd != null && now <= nextEnd -> zero to p.getString("nextText", null)
      else -> zero to null
    }
  }

  fun postQuick(ctx: Context) {
    val nm = NotificationManagerCompat.from(ctx)
    if (!nm.areNotificationsEnabled()) return
    val (title, text) = texts(prefs(ctx))
    val pkg = ctx.packageName

    val small = RemoteViews(pkg, R.layout.notif_quick)
    small.setTextViewText(R.id.title, title)
    small.setTextViewText(R.id.text, text ?: "")
    small.setViewVisibility(R.id.text, if (text.isNullOrEmpty()) android.view.View.GONE else android.view.View.VISIBLE)
    small.setOnClickPendingIntent(R.id.add, open(ctx, "hisaab://add/expense", 11))

    val big = RemoteViews(pkg, R.layout.notif_quick_big)
    big.setTextViewText(R.id.title, title)
    big.setTextViewText(R.id.text, text ?: "")
    big.setViewVisibility(R.id.text, if (text.isNullOrEmpty()) android.view.View.GONE else android.view.View.VISIBLE)
    big.setOnClickPendingIntent(R.id.expense, open(ctx, "hisaab://add/expense", 11))
    big.setOnClickPendingIntent(R.id.income, open(ctx, "hisaab://add/income", 12))
    big.setOnClickPendingIntent(R.id.transfer, open(ctx, "hisaab://add/transfer", 13))

    // On a locked screen with private content hidden, only this shows: no amounts.
    val public = NotificationCompat.Builder(ctx, CH_QUICK)
      .setSmallIcon(R.drawable.ic_notification)
      .setContentTitle("Hisaab")
      .setContentText("Add an entry")
      .build()

    val n = NotificationCompat.Builder(ctx, CH_QUICK)
      .setSmallIcon(R.drawable.ic_notification)
      .setStyle(NotificationCompat.DecoratedCustomViewStyle())
      .setCustomContentView(small)
      .setCustomBigContentView(big)
      .setContentTitle(title)
      .setContentText(text)
      .setContentIntent(open(ctx, "hisaab://home", 10))
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setShowWhen(false)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
      .setPublicVersion(public)
      // Gone at midnight exactly, so "today" never shows yesterday's number while
      // the (inexact) midnight alarm is still on its way to post the new day's.
      .setTimeoutAfter(msUntilMidnight())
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

  private fun msUntilMidnight(): Long {
    val c = Calendar.getInstance()
    c.add(Calendar.DAY_OF_YEAR, 1)
    c.set(Calendar.HOUR_OF_DAY, 0)
    c.set(Calendar.MINUTE, 0)
    c.set(Calendar.SECOND, 0)
    c.set(Calendar.MILLISECOND, 0)
    return (c.timeInMillis - System.currentTimeMillis()).coerceAtLeast(1000L)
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

  // Inexact on purpose: no exact-alarm permission, and a few minutes late is fine for both.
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
      ACTION_MIDNIGHT -> refresh(ctx)
      ACTION_DAILY -> {
        postDaily(ctx)
        refresh(ctx)
      }
      // Boot clears notifications and alarms; an app update clears alarms.
      Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED -> refresh(ctx)
    }
  }
}

class AlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    Notifier.onAlarm(context, intent.action)
  }
}
