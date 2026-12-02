package com.azannw.split

import android.app.Activity
import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.view.WindowManager
import android.provider.Settings
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.uimanager.ViewManager
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.Executors
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

/**
 * The phone-only side of Potli: the personal money file, saving and opening
 * documents through Android's file picker, the quick-add notification, the
 * daily reminder and the app lock. Nothing here talks to the network.
 */
class HisaabModule(private val ctx: ReactApplicationContext) :
  ReactContextBaseJavaModule(ctx), ActivityEventListener {

  // One thread for all file work, so two saves can never interleave.
  private val io = Executors.newSingleThreadExecutor()
  private var pendingSave: Pair<Promise, (Uri) -> Unit>? = null
  private var pendingOpen: Promise? = null

  init {
    ctx.addActivityEventListener(this)
    MoneyListener.live = ctx
  }

  override fun invalidate() {
    if (MoneyListener.live === ctx) MoneyListener.live = null
    stopPc()
    super.invalidate()
  }

  // ------------------------------------------------------------ PC Manager

  private var pc: PcServer? = null

  /** Starts the server on the first free port from 8890: { ip, port, code }, or rejects with "wifi". */
  @ReactMethod
  fun pcStart(promise: Promise) {
    val ip = PcServer.wifiAddress(ctx)
    if (ip == null) {
      promise.reject("wifi", "Not on Wi-Fi")
      return
    }
    stopPc()
    for (port in 8890..8899) {
      try {
        val s = PcServer(ctx, port)
        s.start(fi.iki.elonen.NanoHTTPD.SOCKET_READ_TIMEOUT, true)
        pc = s
        keepScreenOn(true)
        val m = Arguments.createMap()
        m.putString("ip", ip)
        m.putInt("port", port)
        m.putString("code", s.code)
        promise.resolve(m)
        return
      } catch (_: Exception) {
        // port in use: the next one
      }
    }
    promise.reject("port", "No free port")
  }

  @ReactMethod
  fun pcStop() = stopPc()

  /** The app's answer to one request from the computer. */
  @ReactMethod
  fun pcReply(id: Int, status: Int, body: String) {
    pc?.reply(id, status, body)
  }

  private fun stopPc() {
    pc?.stop()
    pc = null
    keepScreenOn(false)
  }

  // The computer can only talk to Potli while the phone is awake with this screen open.
  private fun keepScreenOn(on: Boolean) {
    val act = ctx.currentActivity ?: return
    UiThreadUtil.runOnUiThread {
      if (on) act.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
      else act.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }
  }

  override fun getName() = "Hisaab"

  // ------------------------------------------------------------ app files

  private fun dataFile(name: String): File {
    require(NAME.matches(name)) { "bad file name" }
    return File(ctx.filesDir, name)
  }

  @ReactMethod
  fun load(name: String, promise: Promise) {
    io.execute {
      try {
        val f = dataFile(name)
        promise.resolve(if (f.exists()) f.readText() else null)
      } catch (e: Exception) {
        promise.reject("load", e)
      }
    }
  }

  /** Write to a temp file, flush it to disk, then rename: a crash leaves the old file whole. */
  @ReactMethod
  fun save(name: String, text: String, promise: Promise) {
    io.execute {
      try {
        val f = dataFile(name)
        val tmp = File(ctx.filesDir, "$name.tmp")
        FileOutputStream(tmp).use { out ->
          out.write(text.toByteArray(Charsets.UTF_8))
          out.fd.sync()
        }
        if (!tmp.renameTo(f)) throw IllegalStateException("rename failed")
        promise.resolve(true)
      } catch (e: Exception) {
        promise.reject("save", e)
      }
    }
  }

  // ------------------------------------------------------------ documents

  private fun startSave(fileName: String, mime: String, promise: Promise, write: (Uri) -> Unit) {
    val act = ctx.currentActivity
    if (act == null || pendingSave != null) {
      promise.resolve(false)
      return
    }
    val intent = Intent(Intent.ACTION_CREATE_DOCUMENT)
      .addCategory(Intent.CATEGORY_OPENABLE)
      .setType(mime)
      .putExtra(Intent.EXTRA_TITLE, fileName)
    pendingSave = promise to write
    try {
      act.startActivityForResult(intent, REQ_SAVE)
    } catch (e: Exception) {
      pendingSave = null
      promise.reject("save-as", e)
    }
  }

  /** Android's "save as" screen, then the text goes into the file the person picked. */
  @ReactMethod
  fun saveAs(fileName: String, mime: String, text: String, promise: Promise) {
    startSave(fileName, mime, promise) { uri ->
      ctx.contentResolver.openOutputStream(uri, "wt")!!.use { it.write(text.toByteArray(Charsets.UTF_8)) }
    }
  }

  /** Same, for a zip of text files (an .xlsx is one). */
  @ReactMethod
  fun saveZipAs(fileName: String, mime: String, files: ReadableMap, promise: Promise) {
    val entries = files.toHashMap().mapValues { it.value.toString() }
    startSave(fileName, mime, promise) { uri ->
      ctx.contentResolver.openOutputStream(uri, "wt")!!.use { raw ->
        ZipOutputStream(raw).use { zip ->
          entries.forEach { (path, body) ->
            zip.putNextEntry(ZipEntry(path))
            zip.write(body.toByteArray(Charsets.UTF_8))
            zip.closeEntry()
          }
        }
      }
    }
  }

  /** Android's file picker; resolves with the file's text, or null if nothing was picked. */
  @ReactMethod
  fun openText(promise: Promise) {
    val act = ctx.currentActivity
    if (act == null || pendingOpen != null) {
      promise.resolve(null)
      return
    }
    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT)
      .addCategory(Intent.CATEGORY_OPENABLE)
      .setType("*/*")
    pendingOpen = promise
    try {
      act.startActivityForResult(intent, REQ_OPEN)
    } catch (e: Exception) {
      pendingOpen = null
      promise.reject("open", e)
    }
  }

  override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
    val uri = data?.data
    when (requestCode) {
      REQ_SAVE -> {
        val (promise, write) = pendingSave ?: return
        pendingSave = null
        if (resultCode != Activity.RESULT_OK || uri == null) {
          promise.resolve(false)
          return
        }
        io.execute {
          try {
            write(uri)
            promise.resolve(true)
          } catch (e: Exception) {
            promise.reject("save-as", e)
          }
        }
      }
      REQ_OPEN -> {
        val promise = pendingOpen ?: return
        pendingOpen = null
        if (resultCode != Activity.RESULT_OK || uri == null) {
          promise.resolve(null)
          return
        }
        io.execute {
          try {
            ctx.contentResolver.openInputStream(uri)!!.use { input ->
              val bytes = input.readBytes()
              if (bytes.size > MAX_OPEN) throw IllegalStateException("too-big")
              promise.resolve(String(bytes, Charsets.UTF_8))
            }
          } catch (e: Exception) {
            promise.reject("open", e)
          }
        }
      }
    }
  }

  override fun onNewIntent(intent: Intent) {}

  // ------------------------------------------------------------ notifications

  /**
   * Stores what the notifications need (switches, the reminder time, the last day
   * something was added) and redraws them. Called whenever entries or settings change.
   */
  @ReactMethod
  fun sync(info: ReadableMap) {
    val e = Notifier.prefs(ctx).edit()
    fun str(k: String) = if (info.hasKey(k) && !info.isNull(k)) info.getString(k) else null
    fun bool(k: String) = info.hasKey(k) && !info.isNull(k) && info.getBoolean(k)
    fun int(k: String, d: Int) = if (info.hasKey(k) && !info.isNull(k)) info.getInt(k) else d
    e.putBoolean("quickAdd", bool("quickAdd"))
    e.putBoolean("capture", bool("capture"))
    e.putBoolean("place", bool("place"))
    e.putString("lastLogged", str("lastLogged"))
    e.putBoolean("reminder", bool("reminder"))
    e.putInt("hour", int("hour", 21))
    e.putInt("minute", int("minute", 30))
    e.apply()
    Notifier.refresh(ctx)
  }

  // ------------------------------------------------------------ record from notifications

  /** The queue MoneyListener keeps: one JSON object per line. */
  @ReactMethod
  fun takeCaptures(promise: Promise) {
    io.execute {
      try {
        promise.resolve(MoneyListener.read(ctx))
      } catch (e: Exception) {
        promise.reject("captures", e)
      }
    }
  }

  @ReactMethod
  fun dropCaptures(ids: ReadableArray) {
    val set = (0 until ids.size()).mapNotNull { ids.getString(it) }.toSet()
    io.execute {
      try {
        MoneyListener.drop(ctx, set)
      } catch (_: Exception) {}
    }
  }

  @ReactMethod
  fun captureAccess(promise: Promise) {
    promise.resolve(NotificationManagerCompat.getEnabledListenerPackages(ctx).contains(ctx.packageName))
  }

  /** Straight to Potli's own switch on Android 11+, the list of apps before that. */
  @ReactMethod
  fun openCaptureAccess() {
    val component = ComponentName(ctx, MoneyListener::class.java).flattenToString()
    val direct = Intent("android.settings.NOTIFICATION_LISTENER_DETAIL_SETTINGS")
      .putExtra("android.provider.extra.NOTIFICATION_LISTENER_COMPONENT_NAME", component)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    val list = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    try {
      if (Build.VERSION.SDK_INT >= 30) ctx.startActivity(direct) else ctx.startActivity(list)
    } catch (_: Exception) {
      ctx.startActivity(list)
    }
  }

  // ------------------------------------------------------------ save where I spend

  /** Where the phone is now, with a short name when the geocoder finds one; null without permission or a fix. */
  @ReactMethod
  fun placeNow(promise: Promise) {
    Place.get(ctx, 9_000) { loc ->
      if (loc == null) {
        promise.resolve(null)
        return@get
      }
      Place.name(ctx, loc.latitude, loc.longitude) { name ->
        val m = Arguments.createMap()
        m.putDouble("lat", loc.latitude)
        m.putDouble("lng", loc.longitude)
        if (name != null) m.putString("name", name)
        promise.resolve(m)
      }
    }
  }

  /** A short name for a saved place (bank alerts save the spot first, the name later). */
  @ReactMethod
  fun placeName(lat: Double, lng: Double, promise: Promise) {
    Place.name(ctx, lat, lng) { promise.resolve(it) }
  }

  /** "none", "foreground" (while Potli is open) or "always" (bank alerts too). */
  @ReactMethod
  fun locationAccess(promise: Promise) {
    promise.resolve(if (!Place.allowed(ctx)) "none" else if (Place.always(ctx)) "always" else "foreground")
  }

  /** App info, where "Allow restricted settings" lives for an app installed from a file. */
  @ReactMethod
  fun openAppInfo() {
    val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${ctx.packageName}"))
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    ctx.startActivity(intent)
  }

  @ReactMethod
  fun notificationsAllowed(promise: Promise) {
    promise.resolve(NotificationManagerCompat.from(ctx).areNotificationsEnabled())
  }

  @ReactMethod
  fun openNotificationSettings() {
    val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
      .putExtra(Settings.EXTRA_APP_PACKAGE, ctx.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    ctx.startActivity(intent)
  }

  // ------------------------------------------------------------ app lock

  /**
   * With app lock on, Recents shows no picture of the app. Android 13+ can do that
   * alone; older versions need FLAG_SECURE, which also blocks screenshots.
   */
  @ReactMethod
  fun setPrivate(on: Boolean) {
    val act = ctx.currentActivity ?: return
    UiThreadUtil.runOnUiThread {
      if (Build.VERSION.SDK_INT >= 33) {
        act.setRecentsScreenshotEnabled(!on)
      } else if (on) {
        act.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
      } else {
        act.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
      }
    }
  }

  @ReactMethod
  fun canLock(promise: Promise) {
    promise.resolve(BiometricManager.from(ctx).canAuthenticate(AUTH) == BiometricManager.BIOMETRIC_SUCCESS)
  }

  /** Fingerprint, face or the phone's PIN. Resolves true only on success. */
  @ReactMethod
  fun unlock(title: String, promise: Promise) {
    val act = ctx.currentActivity as? FragmentActivity
    if (act == null) {
      promise.resolve(false)
      return
    }
    UiThreadUtil.runOnUiThread {
      var done = false
      fun finish(ok: Boolean) {
        if (done) return
        done = true
        promise.resolve(ok)
      }
      try {
        val prompt = BiometricPrompt(
          act,
          ContextCompat.getMainExecutor(act),
          object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) = finish(true)
            override fun onAuthenticationError(errorCode: Int, errString: CharSequence) = finish(false)
          },
        )
        prompt.authenticate(
          BiometricPrompt.PromptInfo.Builder()
            .setTitle(title)
            .setAllowedAuthenticators(AUTH)
            .build(),
        )
      } catch (e: Exception) {
        finish(false)
      }
    }
  }

  companion object {
    private val NAME = Regex("^[a-z0-9-]{1,48}\\.json$")
    private const val REQ_SAVE = 7101
    private const val REQ_OPEN = 7102
    private const val MAX_OPEN = 30 * 1024 * 1024
    private const val AUTH = BiometricManager.Authenticators.BIOMETRIC_WEAK or
      BiometricManager.Authenticators.DEVICE_CREDENTIAL
  }
}

class HisaabPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(HisaabModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
