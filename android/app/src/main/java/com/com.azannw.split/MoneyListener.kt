package com.azannw.split

import android.Manifest
import android.app.Notification
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.modules.core.DeviceEventManagerModule
import org.json.JSONObject
import java.io.File
import java.security.MessageDigest
import kotlin.math.abs

/**
 * "Record from notifications". Android hands every notification to this service
 * once the person turns on notification access for Potli. A notification is kept
 * only when it shows an amount with a currency AND a money word, or comes from a
 * bank or wallet app; everything else is dropped here, unread and unsaved.
 *
 * What is kept goes into a small queue file in the app's private storage. The app
 * reads the queue when it opens (or at once, if it is already open) and decides
 * what each one is (src/book/capture.ts). Nothing leaves the phone.
 */
class MoneyListener : NotificationListenerService() {

  /**
   * Connected (turned on, Potli updated, the phone restarted): read what is still in
   * the shade from the last six hours, so a payment that came while Potli was not
   * listening is not lost. One already read is skipped here and in the app.
   */
  override fun onListenerConnected() {
    try {
      val now = System.currentTimeMillis()
      activeNotifications?.filter { now - it.postTime < SIX_HOURS }?.forEach { sbn ->
        try {
          handle(sbn)
        } catch (_: Throwable) {
        }
      }
    } catch (_: Throwable) {
      // No access to the shade yet: the next posts still come through.
    }
  }

  override fun onNotificationPosted(sbn: StatusBarNotification) {
    try {
      handle(sbn)
    } catch (_: Throwable) {
      // A notification we cannot read is one we skip, never a crash in the shade.
    }
  }

  private fun handle(sbn: StatusBarNotification) {
    if (!Notifier.prefs(this).getBoolean("capture", false)) return
    val pkg = sbn.packageName
    if (pkg == packageName || pkg in CHAT) return
    // With SMS access, texts come whole from SmsReceiver. Android hides a text
    // thread's notification from us as soon as it holds an OTP, so that copy is
    // the one that can go missing.
    if (pkg in SMS_APPS && canReadSms(this)) return
    val n = sbn.notification
    if (n.flags and (Notification.FLAG_GROUP_SUMMARY or Notification.FLAG_ONGOING_EVENT or Notification.FLAG_FOREGROUND_SERVICE) != 0) return
    val ex = n.extras ?: return
    val title = ex.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty().trim()
    // The notification's own time stays the same when it is posted again (an
    // update, a restart), so the same payment gets the same id.
    val post = sbn.postTime
    val at = if (n.`when` > 0 && abs(n.`when` - post) < SIX_HOURS) n.`when` else post
    for ((text, time) in bodies(ex, at)) keep(this, pkg, title, text, time) { wake() }
  }

  /**
   * The texts in a notification, each with its time. An SMS app shows a whole
   * conversation, and two texts that arrive a second apart can reach us in one
   * post: every recent message counts, not just the newest. Older ones (already
   * read, or from before) and your own replies are left out.
   */
  private fun bodies(ex: Bundle, at: Long): List<Pair<String, Long>> {
    @Suppress("DEPRECATION")
    val msgs = ex.getParcelableArray(Notification.EXTRA_MESSAGES)
    if (msgs != null && msgs.isNotEmpty()) {
      return msgs.mapNotNull { it as? Bundle }
        .filter { it.getCharSequence("sender") != null || it.containsKey("sender_person") }
        .mapNotNull { b ->
          val text = b.getCharSequence("text")?.toString()?.trim()
          val time = b.getLong("time", at)
          if (text.isNullOrEmpty() || abs(at - time) > TWO_HOURS) null else text to time
        }
        .takeLast(5)
    }
    val big = ex.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim()
    val text = if (!big.isNullOrEmpty()) big else ex.getCharSequence(Notification.EXTRA_TEXT)?.toString().orEmpty().trim()
    return if (text.isEmpty()) emptyList() else listOf(text to at)
  }

  companion object {
    /** Set while the app's JavaScript is running (HisaabModule), so a new one can be read at once. */
    @Volatile var live: ReactApplicationContext? = null

    private const val QUEUE = "captures.jsonl"
    private const val MAX_LINES = 300
    private const val SIX_HOURS = 6L * 60 * 60 * 1000
    private const val TWO_HOURS = 2L * 60 * 60 * 1000
    private val lock = Any()

    // Chats and email: money talk there is people talking, not a payment.
    private val CHAT = setOf(
      "com.whatsapp", "com.whatsapp.w4b", "org.telegram.messenger", "org.thoughtcrime.securesms",
      "com.facebook.orca", "com.facebook.katana", "com.facebook.lite", "com.facebook.mlite",
      "com.instagram.android", "com.snapchat.android", "com.discord", "com.Slack",
      "com.google.android.apps.dynamite", "com.microsoft.teams", "com.viber.voip", "com.imo.android.imoim",
      "com.twitter.android", "com.linkedin.android", "com.zhiliaoapp.musically", "com.google.android.youtube",
      "com.google.android.gm", "com.microsoft.office.outlook", "com.samsung.android.email.provider",
    )

    // Bank and wallet apps (src/book/capture.ts SOURCES): kept even without a money word.
    private val BANKS = setOf(
      "com.hbl.android.hblmobilebanking", "com.base.bankalfalah", "invo8.meezan.mb", "app.com.brd",
      "com.mcb.mcblive", "com.ofss.digx.mobile.android.allied", "com.finja.abl.wallet", "com.avanza.ambitwizfbl",
      "com.wallet.bankislami", "com.JSBL.bank", "com.wallet.zindigi", "pk.com.telenor.phoenix",
      "com.techlogix.mobilinkcustomer", "com.sadapay.app", "com.nayapay.app",
      // Google Wallet after a tap: "KFC" over "PKR 1,399 with Meezan Bank", no money word in it.
      "com.google.android.apps.walletnfcrel",
    )

    private val AMOUNT = Regex("""(?i)(?<![a-z])(pkr|rs\.?|rupees?|usd|\$|₨)\s*[0-9]|[0-9]\s*(pkr|rs)\b""")
    private val MONEY = Regex(
      """(?i)\b(debited|credited|debit|credit|sent|received|paid|payment|purchase|spent|withdrawn|withdrawal|transfer|transferred|deposited|charged|refund|refunded|transaction|txn|trx|cashout|cash out|cash in|cashin|used for)\b""",
    )

    private val SMS_APPS = setOf(
      "com.samsung.android.messaging", "com.google.android.apps.messaging", "com.android.mms", "com.android.messaging",
    )

    fun canReadSms(ctx: Context) =
      ctx.checkSelfPermission(Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED

    // Ids handled lately: a notification posted again (an update, a restart) is not read twice,
    // and does not ask for the location again.
    private val recent = LinkedHashSet<String>()

    /**
     * Queues one text if it shows an amount and a money word (or comes from a bank
     * app), with the place of this moment when "Save where I spend" is on. `after`
     * runs once it is in the queue. False when it was not kept.
     */
    fun keep(ctx: Context, pkg: String, title: String, text: String, at: Long, after: () -> Unit = {}): Boolean {
      val all = "$title $text"
      if (!AMOUNT.containsMatchIn(all)) return false
      if (pkg !in BANKS && !MONEY.containsMatchIn(all)) return false
      val id = hash("$pkg|${at / 60_000}|$text")
      synchronized(recent) {
        if (!recent.add(id)) return false
        if (recent.size > 300) recent.remove(recent.first())
      }
      fun write(loc: Location?) {
        val o = JSONObject()
          .put("id", id)
          .put("pkg", pkg)
          .put("title", title.take(120))
          .put("text", text.take(2000))
          .put("at", at)
        // Only a place from the time of the alert: one taken much later would be somewhere else.
        if (loc != null && Math.abs(System.currentTimeMillis() - at) < 10 * 60 * 1000) {
          o.put("lat", loc.latitude).put("lng", loc.longitude)
        }
        append(ctx, id, o.toString())
        after()
      }
      if (Notifier.prefs(ctx).getBoolean("place", false) && Place.allowed(ctx)) Place.get(ctx, 8_000) { write(it) } else write(null)
      return true
    }

    /** The app is open: it reads the queue now instead of on its next start. */
    fun wake() {
      live?.let { ctx ->
        try {
          ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit("potliCapture", null)
        } catch (_: Throwable) {}
      }
    }

    private fun file(ctx: Context) = File(ctx.filesDir, QUEUE)

    private fun hash(s: String): String =
      MessageDigest.getInstance("SHA-1").digest(s.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }.take(20)

    fun append(ctx: Context, id: String, line: String) = synchronized(lock) {
      val f = file(ctx)
      val lines = if (f.exists()) f.readLines().filter { it.isNotBlank() } else emptyList()
      if (lines.any { it.contains("\"id\":\"$id\"") }) return@synchronized
      // A phone that never opens the app keeps only the newest ones.
      f.writeText((lines + line).takeLast(MAX_LINES).joinToString("\n", postfix = "\n"))
    }

    fun read(ctx: Context): String? = synchronized(lock) {
      val f = file(ctx)
      if (f.exists()) f.readText() else null
    }

    fun drop(ctx: Context, ids: Set<String>) = synchronized(lock) {
      val f = file(ctx)
      if (!f.exists()) return@synchronized
      val keep = f.readLines().filter { line ->
        line.isNotBlank() && ids.none { line.contains("\"id\":\"$it\"") }
      }
      if (keep.isEmpty()) f.delete() else f.writeText(keep.joinToString("\n", postfix = "\n"))
    }
  }
}
