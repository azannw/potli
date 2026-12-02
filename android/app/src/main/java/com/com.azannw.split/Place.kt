package com.azannw.split

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Address
import android.location.Geocoder
import android.location.Location
import android.os.Build
import android.os.Handler
import android.os.Looper
import com.google.android.gms.location.CurrentLocationRequest
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import java.util.Locale
import java.util.concurrent.Executors

/**
 * "Save where I spend": where the phone is when an entry is added or a bank
 * alert arrives, and a short name for it ("Main Market, Lahore") from
 * Android's own geocoder. The place is kept in the book on the phone; nothing
 * here sends it anywhere.
 */
object Place {
  private val io = Executors.newSingleThreadExecutor()
  private val main = Handler(Looper.getMainLooper())

  fun allowed(ctx: Context) =
    ctx.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
      ctx.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

  /** Also while Potli is closed: needed for bank alerts that arrive then. */
  fun always(ctx: Context) =
    Build.VERSION.SDK_INT < 29 ||
      ctx.checkSelfPermission(Manifest.permission.ACCESS_BACKGROUND_LOCATION) == PackageManager.PERMISSION_GRANTED

  /**
   * One location, or null, on the main thread, within `timeoutMs`. A fix up to a
   * minute old is good enough; otherwise a fresh one, as accurate as the phone
   * can give in the time.
   */
  @SuppressLint("MissingPermission")
  fun get(ctx: Context, timeoutMs: Long, cb: (Location?) -> Unit) {
    if (!allowed(ctx)) {
      cb(null)
      return
    }
    var done = false
    fun finish(l: Location?) {
      if (done) return
      done = true
      cb(l)
    }
    try {
      val cts = CancellationTokenSource()
      main.postDelayed({
        cts.cancel()
        finish(null)
      }, timeoutMs)
      val req = CurrentLocationRequest.Builder()
        .setPriority(Priority.PRIORITY_HIGH_ACCURACY)
        .setMaxUpdateAgeMillis(60_000)
        .setDurationMillis(timeoutMs)
        .build()
      LocationServices.getFusedLocationProviderClient(ctx)
        .getCurrentLocation(req, cts.token)
        .addOnCompleteListener { t -> main.post { finish(if (t.isSuccessful) t.result else null) } }
    } catch (_: Throwable) {
      finish(null)
    }
  }

  /** A short name for a place, or null (no geocoder, no internet, nothing found) within 5 seconds. */
  fun name(ctx: Context, lat: Double, lng: Double, cb: (String?) -> Unit) {
    var done = false
    fun finish(s: String?) {
      synchronized(this) {
        if (done) return
        done = true
      }
      cb(s)
    }
    main.postDelayed({ finish(null) }, 5_000)
    try {
      if (!Geocoder.isPresent()) return finish(null)
      val g = Geocoder(ctx, Locale.ENGLISH)
      if (Build.VERSION.SDK_INT >= 33) {
        g.getFromLocation(lat, lng, 1, object : Geocoder.GeocodeListener {
          override fun onGeocode(list: MutableList<Address>) = finish(short(list.firstOrNull()))
          override fun onError(errorMessage: String?) = finish(null)
        })
      } else {
        io.execute {
          val a = try {
            @Suppress("DEPRECATION")
            g.getFromLocation(lat, lng, 1)?.firstOrNull()
          } catch (_: Throwable) {
            null
          }
          finish(short(a))
        }
      }
    } catch (_: Throwable) {
      finish(null)
    }
  }

  // A plus code ("7RRV+QX") or a house number is not a name anyone says.
  private val CODE = Regex("^[0-9A-Z+]{4,}( .*)?$|^[0-9]+[A-Za-z]?$")

  /** "Main Market, Lahore": the neighbourhood or street, then the city. */
  fun short(a: Address?): String? {
    if (a == null) return null
    val near = listOf(a.subLocality, a.thoroughfare, a.featureName)
      .firstOrNull { !it.isNullOrBlank() && !CODE.matches(it.trim()) && it != a.locality }
    val city = listOf(a.locality, a.subAdminArea, a.adminArea).firstOrNull { !it.isNullOrBlank() }
    val text = listOfNotNull(near?.trim(), city?.trim()).distinct().joinToString(", ")
    return text.ifBlank { null }?.take(80)
  }
}
