package com.azannw.split

import android.app.Notification
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.ConnectivityManager
import android.net.LinkProperties
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.facebook.react.ReactApplication
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import fi.iki.elonen.NanoHTTPD

/**
 * PC Manager's one session. It lives as long as PC Manager is on, with Potli on
 * screen or not: the server, why it last turned off, and the way to the app's
 * JavaScript, which answers every request (src/pc.ts). The app's module only
 * starts, stops and asks; [PcService] keeps the process and the Wi-Fi awake.
 */
object PcHub : PcServer.Host {
  @Volatile var server: PcServer? = null
    private set
  /** Why PC Manager last turned itself off (idle, wifi, codes, closed); null when it was turned off by hand. */
  @Volatile var offReason: String? = null
    private set
  @Volatile var lastUse = 0L
    private set
  /** Set by the app's module, so the PC Manager screen redraws. */
  @Volatile var listener: (() -> Unit)? = null
  @Volatile private var app: Context? = null

  /** Starts the server on the first free port from 8890, and the service that keeps it alive. */
  @Synchronized
  fun start(ctx: Context, ip: String): PcServer {
    val a = ctx.applicationContext
    app = a
    server?.let { if (it.ip == ip && it.isAlive) return it }
    server?.let { old -> server = null; Thread { old.stop() }.start() }
    var bound: PcServer? = null
    for (port in 8890..8899) {
      val s = PcServer(a, ip, port, this)
      try {
        s.start(NanoHTTPD.SOCKET_READ_TIMEOUT, true)
        bound = s
        break
      } catch (_: Exception) {
        s.stop() // port in use: the next one
      }
    }
    val s = bound ?: throw IllegalStateException("No free port")
    server = s
    offReason = null
    lastUse = System.currentTimeMillis()
    try {
      ContextCompat.startForegroundService(a, Intent(a, PcService::class.java))
    } catch (e: Exception) {
      server = null
      Thread { s.stop() }.start()
      throw e
    }
    NotificationManagerCompat.from(a).cancel(PcService.OFF_ID)
    listener?.invoke()
    return s
  }

  /** Turns PC Manager off. [reason] says why it turned itself off; null when the person turned it off. */
  fun stop(reason: String?) {
    val was = synchronized(this) {
      val s = server
      server = null
      s
    } ?: return
    offReason = reason
    // stop() waits for the server's thread to end: never on the main thread.
    Thread { try { was.stop() } catch (_: Throwable) {} }.start()
    app?.let { a ->
      a.stopService(Intent(a, PcService::class.java))
      if (reason != null) PcService.postOff(a, reason)
    }
    listener?.invoke()
  }

  /** What the PC Manager screen shows: { on, ip, port, code, client, off }. */
  fun state(): WritableMap {
    val m = Arguments.createMap()
    val s = server
    m.putBoolean("on", s != null)
    if (s != null) {
      m.putString("ip", s.ip)
      m.putInt("port", s.listeningPort)
      m.putString("code", s.code)
      s.client?.let { m.putString("client", PcServer.browserName(it)) }
    }
    offReason?.let { m.putString("off", it) }
    return m
  }

  // ------------------------------------------------------------ PcServer.Host

  override fun ask(rid: Int, method: String, path: String, body: String): Boolean {
    val rc = try {
      (app as? ReactApplication)?.reactHost?.currentReactContext
    } catch (_: Throwable) {
      null
    } ?: return false
    if (!rc.hasActiveReactInstance()) return false
    val m = Arguments.createMap()
    m.putInt("rid", rid)
    m.putString("method", method)
    m.putString("path", path)
    m.putString("body", body)
    return try {
      rc.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit("pcRequest", m)
      true
    } catch (_: Throwable) {
      false
    }
  }

  override fun changed() {
    listener?.invoke()
    app?.let { PcService.refresh(it) }
  }

  override fun attacked() = stop("codes")

  override fun touched() {
    lastUse = System.currentTimeMillis()
  }
}

/**
 * Keeps PC Manager running with Potli closed and the screen off: a foreground
 * service (with its notification and a Turn off button), a CPU wake lock, a
 * watch on the Wi-Fi, and a check that turns it off after 20 minutes with no
 * computer. Not sticky: if Android ends the process, PC Manager stays off
 * rather than coming back by itself.
 */
class PcService : Service() {
  private var wake: PowerManager.WakeLock? = null
  private var net: ConnectivityManager.NetworkCallback? = null
  private val main = Handler(Looper.getMainLooper())
  private val idleCheck = object : Runnable {
    override fun run() {
      if (PcHub.server == null) return
      if (System.currentTimeMillis() - PcHub.lastUse > IDLE_MS) PcHub.stop("idle") else main.postDelayed(this, 60_000)
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_OFF) {
      // The notification's Turn off.
      PcHub.stop(null)
      stopSelf()
      return START_NOT_STICKY
    }
    val s = PcHub.server
    // Started with startForegroundService: Android wants startForeground within seconds, even with nothing to run.
    val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE else 0
    try {
      ServiceCompat.startForeground(this, NOTE_ID, note(this, s), type)
    } catch (_: Throwable) {
      PcHub.stop("closed")
      stopSelf()
      return START_NOT_STICKY
    }
    if (s == null) {
      stopSelf()
      return START_NOT_STICKY
    }
    hold()
    watchWifi()
    main.removeCallbacks(idleCheck)
    main.postDelayed(idleCheck, 60_000)
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    main.removeCallbacksAndMessages(null)
    net?.let { cb -> try { getSystemService(ConnectivityManager::class.java).unregisterNetworkCallback(cb) } catch (_: Throwable) {} }
    net = null
    wake?.let { if (it.isHeld) it.release() }
    wake = null
    // Ended by Android rather than by PcHub: the server goes with it.
    if (PcHub.server != null) PcHub.stop("closed")
    super.onDestroy()
  }

  /** The CPU stays awake for the server while it is on; 4 hours at most, and the idle check ends it sooner. */
  private fun hold() {
    if (wake?.isHeld == true) return
    wake = getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "potli:pc").apply {
      setReferenceCounted(false)
      acquire(4 * 60 * 60_000L)
    }
  }

  /** Another Wi-Fi, or none: the address the computer has is not this phone's any more, so it turns off. */
  private fun watchWifi() {
    if (net != null) return
    val cm = getSystemService(ConnectivityManager::class.java)
    val cb = object : ConnectivityManager.NetworkCallback() {
      override fun onLost(network: Network) = check()
      override fun onLinkPropertiesChanged(network: Network, linkProperties: LinkProperties) = check()
      private fun check() {
        val s = PcHub.server ?: return
        // A moment later, once Android has settled what changed.
        main.postDelayed({ if (PcHub.server === s && PcServer.wifiAddress(this@PcService) != s.ip) PcHub.stop("wifi") }, 1500)
      }
    }
    try {
      cm.registerNetworkCallback(NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_WIFI).build(), cb)
      net = cb
    } catch (_: Throwable) {}
  }

  companion object {
    const val ACTION_OFF = "com.azannw.split.PC_OFF"
    const val NOTE_ID = 4101
    const val OFF_ID = 4102
    private const val IDLE_MS = 20 * 60_000L

    private fun openApp(ctx: Context): PendingIntent =
      PendingIntent.getActivity(
        ctx,
        41,
        Intent(Intent.ACTION_VIEW, Uri.parse("hisaab://pc"), ctx, MainActivity::class.java)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
      )

    /** The notification while it is on. No code in it: other apps that read notifications could see it. */
    fun note(ctx: Context, s: PcServer?): Notification {
      val off = PendingIntent.getService(
        ctx,
        42,
        Intent(ctx, PcService::class.java).setAction(ACTION_OFF),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
      )
      val where = if (s != null) "${s.ip}:${s.listeningPort}" else ""
      val who = s?.client?.let { PcServer.browserName(it) }
      val text = if (who != null) "$who is connected · $where" else "On your computer, open $where"
      val locked = NotificationCompat.Builder(ctx, Notifier.CH_PC)
        .setSmallIcon(R.drawable.ic_notification)
        .setContentTitle("PC Manager is on")
        .build()
      return NotificationCompat.Builder(ctx, Notifier.CH_PC)
        .setSmallIcon(R.drawable.ic_notification)
        .setContentTitle("PC Manager is on")
        .setContentText(text)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setShowWhen(false)
        .setCategory(NotificationCompat.CATEGORY_SERVICE)
        .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
        .setPublicVersion(locked)
        .setContentIntent(openApp(ctx))
        // Its own group: Android would otherwise fold it in with the quick-add notification, Turn off and all.
        .setGroup("pc")
        .addAction(0, "Turn off", off)
        .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
        .build()
    }

    /** Redraws the notification: a browser signed in, or the code changed. */
    fun refresh(ctx: Context) {
      val s = PcHub.server ?: return
      try {
        NotificationManagerCompat.from(ctx).notify(NOTE_ID, note(ctx, s))
      } catch (_: SecurityException) {}
    }

    /** It turned itself off: say why, once. */
    fun postOff(ctx: Context, reason: String) {
      val why = when (reason) {
        "idle" -> "No computer used it for 20 minutes."
        "wifi" -> "The phone left the Wi-Fi it was on."
        "codes" -> "A wrong code was typed 15 times."
        else -> "Potli was closed."
      }
      val n = NotificationCompat.Builder(ctx, Notifier.CH_PC)
        .setSmallIcon(R.drawable.ic_notification)
        .setContentTitle("PC Manager is off")
        .setContentText(why)
        .setGroup("pc-off")
        .setAutoCancel(true)
        .setContentIntent(openApp(ctx))
        .build()
      try {
        NotificationManagerCompat.from(ctx).notify(OFF_ID, n)
      } catch (_: SecurityException) {}
    }
  }
}
