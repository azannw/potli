package com.azannw.split

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.modules.core.DeviceEventManagerModule
import fi.iki.elonen.NanoHTTPD
import org.json.JSONObject
import java.net.Inet4Address
import java.net.NetworkInterface
import java.security.SecureRandom
import java.util.Collections
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

/**
 * PC Manager: a small web server inside Potli while its screen is open. A
 * browser on the same Wi-Fi opens the page, types the code the phone shows,
 * and then reads and changes entries through the app itself (every /api call is
 * answered by the JavaScript side, src/pc.ts), so the phone stays the only copy
 * of the money. Five wrong codes in a row change the code and pause logins.
 */
class PcServer(private val ctx: ReactApplicationContext, port: Int) : NanoHTTPD(port) {

  @Volatile var code: String = newCode()
    private set

  private val tokens = Collections.synchronizedSet(HashSet<String>())
  private val waiting = ConcurrentHashMap<Int, Reply>()
  private val next = AtomicInteger(1)
  private var wrong = 0
  private var pausedUntil = 0L

  private class Reply {
    val latch = CountDownLatch(1)
    @Volatile var status = 503
    @Volatile var body = """{"error":"The phone did not answer"}"""
  }

  override fun serve(s: IHTTPSession): Response =
    try {
      val uri = s.uri
      when {
        s.method == Method.GET && (uri == "/" || uri == "/index.html") -> page()
        s.method == Method.POST && uri == "/api/login" -> login(s)
        uri.startsWith("/api/") -> if (signedIn(s)) bridge(s) else json(401, """{"error":"Type the code first"}""")
        else -> newFixedLengthResponse(Response.Status.NOT_FOUND, "text/plain", "Not found")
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
      it.addHeader("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' data:")
    }
  }

  private fun login(s: IHTTPSession): Response {
    val now = System.currentTimeMillis()
    if (now < pausedUntil) return json(429, """{"error":"Too many wrong codes. Wait a moment and use the new code on the phone."}""")
    val typed = try {
      JSONObject(body(s)).optString("code")
    } catch (_: Throwable) {
      ""
    }
    if (typed.isNotEmpty() && typed == code) {
      wrong = 0
      val token = hex(24)
      tokens.add(token)
      emit("pcClient", s.headers["user-agent"] ?: "")
      return json(200, """{"ok":true}""").also {
        it.addHeader("Set-Cookie", "potli=$token; Path=/; HttpOnly; SameSite=Strict")
      }
    }
    wrong += 1
    if (wrong >= 5) {
      wrong = 0
      code = newCode()
      pausedUntil = now + 30_000
      emit("pcCode", code)
    }
    return json(401, """{"error":"That code is not the one on the phone"}""")
  }

  private fun signedIn(s: IHTTPSession): Boolean {
    val token = s.cookies.read("potli") ?: return false
    return tokens.contains(token)
  }

  private fun bridge(s: IHTTPSession): Response {
    val id = next.getAndIncrement()
    val r = Reply()
    waiting[id] = r
    try {
      val m = Arguments.createMap()
      m.putInt("rid", id)
      m.putString("method", s.method.name)
      m.putString("path", s.uri)
      m.putString("body", if (s.method == Method.POST || s.method == Method.PUT) body(s) else "")
      ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit("pcRequest", m)
      r.latch.await(8, TimeUnit.SECONDS)
      return json(r.status, r.body)
    } finally {
      waiting.remove(id)
    }
  }

  private fun body(s: IHTTPSession): String {
    val len = s.headers["content-length"]?.toIntOrNull() ?: 0
    if (len <= 0) return ""
    require(len <= 200_000) { "too big" }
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

  private fun emit(event: String, value: String) {
    try {
      ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit(event, value)
    } catch (_: Throwable) {}
  }

  companion object {
    private val random = SecureRandom()

    fun newCode(): String = (0 until 4).joinToString("") { random.nextInt(10).toString() }

    fun hex(bytes: Int): String {
      val b = ByteArray(bytes)
      random.nextBytes(b)
      return b.joinToString("") { "%02x".format(it) }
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
  }
}
