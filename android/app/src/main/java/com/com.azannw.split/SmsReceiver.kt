package com.azannw.split

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import kotlin.math.abs

/**
 * Bank texts, straight from the SMS that arrived (with SMS access), for "Record
 * from notifications". The notification of a text thread can be hidden from
 * Potli by Android when the thread holds an OTP; the SMS itself never is.
 * Kept only if it shows an amount and a money word; queued like a notification
 * (MoneyListener), with "sms" as its app and the sender as its title.
 */
class SmsReceiver : BroadcastReceiver() {
  override fun onReceive(ctx: Context, intent: Intent) {
    if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
    try {
      if (!Notifier.prefs(ctx).getBoolean("capture", false)) return
      val parts = Telephony.Sms.Intents.getMessagesFromIntent(intent) ?: return
      val now = System.currentTimeMillis()
      var kept = false
      // A long text arrives in parts: put each sender's parts back together.
      for ((from, msgs) in parts.filterNotNull().groupBy { it.displayOriginatingAddress ?: it.originatingAddress ?: "" }) {
        val text = msgs.joinToString("") { it.displayMessageBody ?: it.messageBody ?: "" }.trim()
        if (text.isEmpty()) continue
        val sent = msgs.maxOf { it.timestampMillis }
        val at = if (sent > 0 && abs(sent - now) < 6L * 60 * 60 * 1000) sent else now
        kept = MoneyListener.keep(ctx, "sms", from, text, at) || kept
      }
      if (kept) MoneyListener.wake()
    } catch (_: Throwable) {
      // A text we cannot read is skipped, never a crash.
    }
  }
}
