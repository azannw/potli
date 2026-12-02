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
      // A long text arrives in parts: put each sender's parts back together.
      val texts = parts.filterNotNull().groupBy { it.displayOriginatingAddress ?: it.originatingAddress ?: "" }.mapNotNull { (from, msgs) ->
        val text = msgs.joinToString("") { it.displayMessageBody ?: it.messageBody ?: "" }.trim()
        if (text.isEmpty()) return@mapNotNull null
        val sent = msgs.maxOf { it.timestampMillis }
        Triple(from, text, if (sent > 0 && abs(sent - now) < 6L * 60 * 60 * 1000) sent else now)
      }
      // The place can take a few seconds: keep the receiver alive until each text is queued.
      val pending = goAsync()
      var left = texts.size
      fun one() {
        left -= 1
        if (left <= 0) {
          MoneyListener.wake()
          pending.finish()
        }
      }
      if (texts.isEmpty()) pending.finish()
      for ((from, text, at) in texts) {
        if (!MoneyListener.keep(ctx, "sms", from, text, at) { one() }) one()
      }
    } catch (_: Throwable) {
      // A text we cannot read is skipped, never a crash.
    }
  }
}
