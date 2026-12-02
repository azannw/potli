package com.azannw.split

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import fi.iki.elonen.NanoHTTPD
import org.json.JSONObject
import java.net.Inet4Address
import java.net.InetAddress
import java.net.NetworkInterface
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Collections
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

/**
 * PC Manager's web server. A browser on the same Wi-Fi opens the page, types
 * the code the phone shows, and then reads and changes entries through the app
 * itself: every /api call is answered by the JavaScript side (src/pc.ts) via
 * [Host], so the phone stays the only copy of the money.
 *
 * Locked down because it runs with Potli closed:
 * - It listens on the phone's Wi-Fi address only, never on mobile data.
 * - It answers only a browser that asked for exactly that address, so a web
 *   page cannot point a name of its own at the phone (DNS rebinding).
 * - Callers must be on a private network (192.168.x.x, 10.x.x.x, ...).
 * - The code is 5 letters, capital and small, from letters that cannot be
 *   misread. 5 wrong in a row: a new code and a 30 second pause. 15 wrong in
 *   one session: PC Manager turns itself off ([Host.attacked]).
 * - One browser at a time: a new sign-in ends the one before.
 * - At most 8 connections are served at once; bodies are capped at 64 KB.
 */
class PcServer(
  private val ctx: Context,
  val ip: String,
  port: Int,
  private val host: Host,
) : NanoHTTPD(ip, port) {

  /** What the server needs from the session around it (PcHub). */
  interface Host {
    /** Hands one request to the app; false when the app cannot take it now. */
    fun ask(rid: Int, method: String, path: String, body: String): Boolean
    /** The code changed or a browser signed in: the phone screen and the notification redraw. */
    fun changed()
    /** Too many wrong codes in one session. */
    fun attacked()
    /** Any request at all: keeps PC Manager from turning off for being unused. */
    fun touched()
  }

  @Volatile var code: String = newCode()
    private set
  /** The browser signed in now (its user agent), or null. */
  @Volatile var client: String? = null
    private set

  @Volatile private var token: String? = null
  private val waiting = ConcurrentHashMap<Int, Reply>()
  private val next = AtomicInteger(1)
  private val lock = Any()
  private var wrong = 0
  private var wrongTotal = 0
  private var pausedUntil = 0L
  private val pool: ExecutorService = Executors.newFixedThreadPool(MAX_CONNECTIONS)

  init {
    setAsyncRunner(Bounded(pool))
  }

  private class Reply {
    val latch = CountDownLatch(1)
    @Volatile var status = 503
    @Volatile var body = """{"error":"The phone did not answer"}"""
  }

  /** NanoHTTPD's default starts a thread per connection; this serves at most MAX_CONNECTIONS at once. */
  private class Bounded(private val pool: ExecutorService) : AsyncRunner {
    private val running = Collections.synchronizedList(ArrayList<ClientHandler>())
    override fun closeAll() {
      synchronized(running) { ArrayList(running) }.forEach { it.close() }
    }
    override fun closed(clientHandler: ClientHandler) {
      running.remove(clientHandler)
    }
    override fun exec(code: ClientHandler) {
      running.add(code)
      pool.execute(code)
    }
  }

  override fun stop() {
    super.stop()
    pool.shutdownNow()
    waiting.values.forEach { it.latch.countDown() }
  }

  override fun serve(s: IHTTPSession): Response =
    try {
      host.touched()
      val uri = s.uri
      when {
        s.headers["host"] != "$ip:$listeningPort" -> text(Response.Status.FORBIDDEN, "Open http://$ip:$listeningPort")
        !isPrivate(s.remoteIpAddress) -> text(Response.Status.FORBIDDEN, "Same Wi-Fi only")
        s.method == Method.GET && (uri == "/" || uri == "/index.html") -> page()
        s.method == Method.POST && uri == "/api/login" -> login(s)
        uri.startsWith("/api/") -> if (signedIn(s)) bridge(s) else json(401, """{"error":"Type the code first"}""")
        else -> text(Response.Status.NOT_FOUND, "Not found")
      }
    } catch (_: Throwable) {
      json(500, """{"error":"Something went wrong on the phone"}""")
    }

  /** Called by the app with its answer to one request. */
  fun reply(id: Int, status: Int, body: String) {
    val r = waiting[id] ?: return
    r.status = status
    r.body = body
    r.latch.countDown()
  }

  private fun page(): Response {
    val html = ctx.assets.open("pc/index.html").bufferedReader(Charsets.UTF_8).use { it.readText() }
    return newFixedLengthResponse(Response.Status.OK, "text/html; charset=utf-8", html).also {
      it.addHeader("Cache-Control", "no-store")
      it.addHeader("X-Frame-Options", "DENY")
      it.addHeader("X-Content-Type-Options", "nosniff")
      it.addHeader("Referrer-Policy", "no-referrer")
      it.addHeader("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'")
    }
  }

  private fun login(s: IHTTPSession): Response {
    val typed = try {
      JSONObject(body(s)).optString("code")
    } catch (_: Throwable) {
      ""
    }
    synchronized(lock) {
      val now = System.currentTimeMillis()
      if (now < pausedUntil) return json(429, """{"error":"Too many wrong codes. Wait a moment, then type the new code on the phone."}""")
      if (typed.length == CODE_LENGTH && MessageDigest.isEqual(typed.toByteArray(), code.toByteArray())) {
        wrong = 0
        val t = hex(32)
        // One browser at a time: signing in here signs the last one out.
        token = t
        client = s.headers["user-agent"] ?: ""
        host.changed()
        return json(200, """{"ok":true}""").also {
          it.addHeader("Set-Cookie", "potli=$t; Path=/; HttpOnly; SameSite=Strict")
        }
      }
      wrong += 1
      wrongTotal += 1
      if (wrongTotal >= MAX_WRONG) {
        host.attacked()
        return json(403, """{"error":"Too many wrong codes. PC Manager is off. Turn it on again on the phone."}""")
      }
      if (wrong >= 5) {
        wrong = 0
        code = newCode()
        pausedUntil = now + 30_000
        host.changed()
      }
      return json(401, """{"error":"That code is not the one on the phone. Capital and small letters count."}""")
    }
  }

  private fun signedIn(s: IHTTPSession): Boolean {
    val have = token ?: return false
    val sent = s.cookies.read("potli") ?: return false
    return MessageDigest.isEqual(sent.toByteArray(), have.toByteArray())
  }

  private fun bridge(s: IHTTPSession): Response {
    val id = next.getAndIncrement()
    val r = Reply()
    waiting[id] = r
    try {
      val body = if (s.method == Method.POST || s.method == Method.PUT) body(s) else ""
      if (!host.ask(id, s.method.name, s.uri, body)) {
        return json(503, """{"error":"Potli is not running on the phone. Open it, then turn PC Manager on again."}""")
      }
      r.latch.await(10, TimeUnit.SECONDS)
      return json(r.status, r.body)
    } finally {
      waiting.remove(id)
    }
  }

  private fun body(s: IHTTPSession): String {
    val len = s.headers["content-length"]?.toIntOrNull() ?: 0
    if (len <= 0) return ""
    require(len <= MAX_BODY) { "too big" }
    val buf = ByteArray(len)
    var read = 0
    while (read < len) {
      val n = s.inputStream.read(buf, read, len - read)
      if (n < 0) break
      read += n
    }
    return String(buf, 0, read, Charsets.UTF_8)
  }

  private fun json(status: Int, body: String): Response {
    val st = Response.Status.lookup(status) ?: Response.Status.INTERNAL_ERROR
    return newFixedLengthResponse(st, "application/json; charset=utf-8", body).also { it.addHeader("Cache-Control", "no-store") }
  }

  private fun text(status: Response.Status, body: String): Response =
    newFixedLengthResponse(status, "text/plain; charset=utf-8", body).also { it.addHeader("Cache-Control", "no-store") }

  companion object {
    const val CODE_LENGTH = 5
    private const val MAX_WRONG = 15
    private const val MAX_BODY = 64_000
    private const val MAX_CONNECTIONS = 8

    // Capital and small letters, without the ones that are easy to misread:
    // I and l, and letters that look the same in both sizes (c, o, s, u, v, w, x, z).
    private const val LETTERS = "ABDEFGHJKLMNPQRTYabdefghijkmnpqrty"
    private val random = SecureRandom()

    /** 5 letters with at least one capital and one small: 34^5, about 45 million codes. */
    fun newCode(): String {
      while (true) {
        val c = String(CharArray(CODE_LENGTH) { LETTERS[random.nextInt(LETTERS.length)] })
        if (c.any { it.isUpperCase() } && c.any { it.isLowerCase() }) return c
      }
    }

    fun hex(bytes: Int): String {
      val b = ByteArray(bytes)
      random.nextBytes(b)
      return b.joinToString("") { "%02x".format(it) }
    }

    /** 10.x, 172.16-31.x, 192.168.x and 169.254.x: addresses that only exist inside a home or office network. */
    fun isPrivate(address: String?): Boolean {
      val a = try {
        InetAddress.getByName(address ?: return false)
      } catch (_: Throwable) {
        return false
      }
      return a is Inet4Address && (a.isSiteLocalAddress || a.isLinkLocalAddress)
    }

    /** The phone's address on its Wi-Fi (or on its own hotspot), or null with no Wi-Fi. */
    fun wifiAddress(ctx: Context): String? {
      try {
        val cm = ctx.getSystemService(ConnectivityManager::class.java)
        @Suppress("DEPRECATION")
        for (n in cm.allNetworks) {
          val caps = cm.getNetworkCapabilities(n) ?: continue
          if (!caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) continue
          val lp = cm.getLinkProperties(n) ?: continue
          lp.linkAddresses.map { it.address }.firstOrNull { it is Inet4Address && !it.isLoopbackAddress }?.let { return it.hostAddress }
        }
      } catch (_: Throwable) {}
      // Sharing the phone's hotspot with the computer: the hotspot's own address.
      try {
        for (i in NetworkInterface.getNetworkInterfaces()) {
          if (!i.isUp || i.isLoopback) continue
          val name = i.name.lowercase()
          if (!(name.startsWith("wlan") || name.startsWith("ap") || name.startsWith("swlan"))) continue
          i.inetAddresses.toList().firstOrNull { it is Inet4Address && it.isSiteLocalAddress }?.let { return it.hostAddress }
        }
      } catch (_: Throwable) {}
      return null
    }

    /** "Chrome on Windows" from a browser's user agent. */
    fun browserName(ua: String?): String {
      val u = ua ?: ""
      val b = when {
        "Edg/" in u -> "Edge"
        "Firefox/" in u -> "Firefox"
        "Chrome/" in u -> "Chrome"
        "Safari/" in u -> "Safari"
        else -> "A browser"
      }
      val os = when {
        "Windows" in u -> "Windows"
        "Mac OS X" in u || "Macintosh" in u -> "a Mac"
        "Android" in u -> "Android"
        "iPhone" in u || "iPad" in u -> "an iPhone"
        "Linux" in u -> "Linux"
        else -> ""
      }
      return if (os.isEmpty()) b else "$b on $os"
    }
  }
}
