package com.azannw.split

import android.app.Activity
import android.content.ComponentName
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.os.Build
import android.view.HapticFeedbackConstants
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
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.facebook.react.uimanager.ViewManager
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.Executors
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream
import kotlin.concurrent.thread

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
  private var pendingPhoto: Promise? = null
  private var pendingReceipt = false

  // Tells the PC Manager screen that the session changed. Declared before init, which hands it to PcHub.
  private val pcListener: () -> Unit = {
    try {
      ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit("pcState", PcHub.state())
    } catch (_: Throwable) {}
  }

  init {
    ctx.addActivityEventListener(this)
    MoneyListener.live = ctx
    PcHub.listener = pcListener
  }

  override fun invalidate() {
    if (MoneyListener.live === ctx) MoneyListener.live = null
    // The app's JavaScript is going away: nothing could answer the computer.
    if (PcHub.listener === pcListener) {
      PcHub.listener = null
      PcHub.stop("closed")
    }
    super.invalidate()
  }

  // ------------------------------------------------------------ PC Manager
  // PcHub (PcService.kt) owns the session so it runs with Potli closed; this
  // module only starts, stops and asks, and passes the app's answers back.

  /** Turns PC Manager on (or answers with the session already on): { on, ip, port, code }, or rejects with "wifi". */
  @ReactMethod
  fun pcStart(promise: Promise) {
    val ip = PcServer.wifiAddress(ctx)
    if (ip == null) {
      promise.reject("wifi", "Not on Wi-Fi")
      return
    }
    try {
      PcHub.start(ctx, ip)
      promise.resolve(PcHub.state())
    } catch (e: Exception) {
      promise.reject("other", e.message ?: "PC Manager did not start")
    }
  }

  @ReactMethod
  fun pcStop() = PcHub.stop(null)

  override fun getConstants(): MutableMap<String, Any> {
    val info = ctx.packageManager.getPackageInfo(ctx.packageName, 0)
    @Suppress("DEPRECATION")
    val build = if (Build.VERSION.SDK_INT >= 28) info.longVersionCode.toInt() else info.versionCode
    // The version this phone ran before, once, on the first start after an update.
    val p = Notifier.prefs(ctx)
    val was = p.getString("lastVersion", null)
    val now = info.versionName ?: ""
    if (was != now) p.edit().putString("lastVersion", now).apply()
    val map = mutableMapOf<String, Any>("version" to now, "build" to build)
    if (was != null && was != now && Updates.newer(now, was)) map["updatedFrom"] = was
    return map
  }

  /**
   * Resolves {version, url} of a newer Potli, or null. On opening the app it asks
   * GitHub when the last check is 25 minutes old; `now` (Check for updates) always
   * asks, and also returns a version whose banner was closed.
   */
  @ReactMethod
  fun updateCheck(now: Boolean, promise: Promise) {
    Updates.ensure(ctx, if (now) 0L else Updates.ON_OPEN) {
      val f = Updates.found(ctx, all = now)
      promise.resolve(
        f?.let { (v, url) ->
          Arguments.createMap().apply {
            putString("version", v)
            putString("url", url)
          }
        },
      )
    }
  }

  @ReactMethod
  fun updateDismiss(version: String) = Updates.dismiss(ctx, version)

  /** From the "updates" push: show the notice for `tag` now. */
  @ReactMethod
  fun updateAnnounce(tag: String, promise: Promise) {
    Updates.announce(ctx, tag)
    promise.resolve(null)
  }

  /** Android's clock picker, in the app's dark dialog style. Resolves {hour, minute}, or null if closed. */
  @ReactMethod
  fun pickTime(hour: Int, minute: Int, promise: Promise) {
    val act = ctx.currentActivity
    if (act == null) {
      promise.resolve(null)
      return
    }
    UiThreadUtil.runOnUiThread {
      var done = false
      val dialog = android.app.TimePickerDialog(
        act,
        { _, h, m ->
          if (!done) {
            done = true
            promise.resolve(Arguments.createMap().apply {
              putInt("hour", h)
              putInt("minute", m)
            })
          }
        },
        hour,
        minute,
        android.text.format.DateFormat.is24HourFormat(act),
      )
      dialog.setOnDismissListener {
        if (!done) {
          done = true
          promise.resolve(null)
        }
      }
      dialog.show()
    }
  }

  /** A photo for an entry: "camera" takes one, "gallery" picks one. Resolves its saved path, or null. */
  @ReactMethod
  fun pickPhoto(from: String, promise: Promise) = askPhoto(from, false, promise)

  /** The same for a receipt, to be read next: resolves where the photo is now, or null. */
  @ReactMethod
  fun pickReceipt(from: String, promise: Promise) = askPhoto(from, true, promise)

  /** Reads the letters on that photo and keeps it for the entry: { path, lines } (Receipts.kt). */
  @ReactMethod
  fun readReceipt(photo: String, promise: Promise) = openPhoto(Uri.parse(photo), Receipts.MAX, promise) { Receipts.scan(ctx, it) }

  /** The picture, to be made into what the promise wants. The camera's own file goes. */
  private fun openPhoto(source: Uri, most: Int, promise: Promise, use: (Bitmap) -> Any) {
    // Not on io: the book is saved there, and must not wait for a photo.
    thread {
      try {
        val photo = try {
          Photos.open(ctx, source, most)
        } finally {
          if (source == Uri.fromFile(shot())) shot().delete()
        }
        promise.resolve(use(photo))
      } catch (e: Throwable) {
        // Not only an Exception: a phone with little memory may have no room for the picture.
        promise.reject("photo", e)
      }
    }
  }

  /** What the camera writes to. */
  private fun shot() = File(File(ctx.cacheDir, "shots").apply { mkdirs() }, "shot.jpg")

  private fun askPhoto(from: String, receipt: Boolean, promise: Promise) {
    val act = ctx.currentActivity
    if (act == null || pendingPhoto != null) {
      promise.resolve(null)
      return
    }
    val intent = if (from == "camera") {
      shot().delete()
      val uri = androidx.core.content.FileProvider.getUriForFile(ctx, "${ctx.packageName}.photos", shot())
      Intent(android.provider.MediaStore.ACTION_IMAGE_CAPTURE)
        .putExtra(android.provider.MediaStore.EXTRA_OUTPUT, uri)
        .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
    } else if (Build.VERSION.SDK_INT >= 33) {
      Intent(android.provider.MediaStore.ACTION_PICK_IMAGES)
    } else {
      Intent(Intent.ACTION_GET_CONTENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE)
    }
    pendingPhoto = promise
    pendingReceipt = receipt
    try {
      act.startActivityForResult(intent, if (from == "camera") REQ_CAMERA else REQ_PHOTO)
    } catch (e: Exception) {
      pendingPhoto = null
      promise.reject("open", e)
    }
  }

  @ReactMethod
  fun deletePhoto(path: String) {
    io.execute { Photos.delete(ctx, path) }
  }

  /** Potli's own text size: 0.9, 1 or 1.1. */
  @ReactMethod
  fun textSize(promise: Promise) = promise.resolve(TextSize.get(ctx).toDouble())

  /** Saves a new text size and opens Potli again, since text is sized when it starts. */
  @ReactMethod
  fun setTextSize(scale: Double) {
    TextSize.save(ctx, scale.toFloat())
    val act = ctx.currentActivity ?: return
    UiThreadUtil.runOnUiThread { RestartActivity.now(act) }
  }

  @ReactMethod
  fun pcStatus(promise: Promise) = promise.resolve(PcHub.state())

  /** The app's answer to one request from the computer. */
  @ReactMethod
  fun pcReply(id: Int, status: Int, body: String) {
    PcHub.server?.reply(id, status, body)
  }

  /** A light tick under the finger, like the keyboard's. Follows the phone's touch feedback setting. */
  @ReactMethod
  fun tick() {
    val view = ctx.currentActivity?.window?.decorView ?: return
    UiThreadUtil.runOnUiThread { view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP) }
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

  /**
   * One file picker for Restore: a Potli backup or a Money Manager backup.
   * Resolves {kind: "mm", text} for a Money Manager file (read into JSON here),
   * {kind: "text", text} for anything else, or null if nothing was picked.
   * Rejects "not-mm" for a database that is not a Money Manager backup.
   */
  @ReactMethod
  fun openBackup(promise: Promise) {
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
      REQ_PHOTO, REQ_CAMERA -> {
        val promise = pendingPhoto ?: return
        pendingPhoto = null
        val source = if (requestCode == REQ_CAMERA) Uri.fromFile(shot()) else uri
        if (resultCode != Activity.RESULT_OK || source == null) {
          promise.resolve(null)
          return
        }
        if (pendingReceipt) promise.resolve(source.toString())
        else openPhoto(source, Photos.MAX, promise) { Photos.write(ctx, it) }
      }
      REQ_OPEN -> {
        val promise = pendingOpen ?: return
        pendingOpen = null
        if (resultCode != Activity.RESULT_OK || uri == null) {
          promise.resolve(null)
          return
        }
        io.execute {
          // SQLite reads a file, not a stream: a copy in the cache, deleted after.
          val copy = File(ctx.cacheDir, "backup-open.db")
          try {
            ctx.contentResolver.openInputStream(uri)!!.use { input ->
              copy.outputStream().use { out ->
                val buf = ByteArray(64 * 1024)
                var total = 0L
                while (true) {
                  val n = input.read(buf)
                  if (n < 0) break
                  total += n
                  if (total > MAX_MM) throw IllegalStateException("too-big")
                  out.write(buf, 0, n)
                }
              }
            }
            val head = ByteArray(16)
            val got = copy.inputStream().use { it.read(head) }
            val out = Arguments.createMap()
            if (got >= 15 && String(head, 0, 15, Charsets.US_ASCII) == "SQLite format 3") {
              out.putString("kind", "mm")
              out.putString("text", MmBackup.read(copy))
            } else {
              if (copy.length() > MAX_OPEN) throw IllegalStateException("too-big")
              out.putString("kind", "text")
              out.putString("text", copy.readText(Charsets.UTF_8))
            }
            promise.resolve(out)
          } catch (e: IllegalArgumentException) {
            promise.reject("not-mm", e)
          } catch (e: Exception) {
            promise.reject("open", e)
          } finally {
            copy.delete()
            File(copy.path + "-journal").delete()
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
    private const val REQ_PHOTO = 7104
    private const val REQ_CAMERA = 7105
    private const val MAX_MM = 200L * 1024 * 1024
    private const val AUTH = BiometricManager.Authenticators.BIOMETRIC_WEAK or
      BiometricManager.Authenticators.DEVICE_CREDENTIAL
  }
}

class HisaabPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(HisaabModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    listOf(WritingBarManager())
}
