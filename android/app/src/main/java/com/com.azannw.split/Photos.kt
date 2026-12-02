package com.azannw.split

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import kotlin.math.max

/**
 * An entry's photo (a receipt): copied from the camera or the gallery into the
 * app's own storage, turned upright and made small (1600 px on the long side,
 * JPEG), so a few hundred receipts take little room. Nothing leaves the phone.
 */
object Photos {
  private const val MAX = 1600

  fun dir(ctx: Context): File = File(ctx.filesDir, "photos").apply { mkdirs() }

  fun save(ctx: Context, uri: Uri): String {
    val cr = ctx.contentResolver
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    cr.openInputStream(uri)!!.use { BitmapFactory.decodeStream(it, null, bounds) }
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) throw IllegalArgumentException("not-image")
    var sample = 1
    while (max(bounds.outWidth, bounds.outHeight) / (sample * 2) >= MAX) sample *= 2
    val opts = BitmapFactory.Options().apply { inSampleSize = sample }
    var bmp = cr.openInputStream(uri)!!.use { BitmapFactory.decodeStream(it, null, opts) } ?: throw IllegalArgumentException("not-image")
    val turn = cr.openInputStream(uri)?.use { degrees(it) } ?: 0
    val big = max(bmp.width, bmp.height)
    if (big > MAX) {
      val k = MAX.toFloat() / big
      bmp = Bitmap.createScaledBitmap(bmp, (bmp.width * k).toInt(), (bmp.height * k).toInt(), true)
    }
    if (turn != 0) {
      val m = Matrix().apply { postRotate(turn.toFloat()) }
      bmp = Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, m, true)
    }
    val file = File(dir(ctx), "p${System.currentTimeMillis()}.jpg")
    FileOutputStream(file).use { bmp.compress(Bitmap.CompressFormat.JPEG, 82, it) }
    return file.absolutePath
  }

  /** Deletes a photo, only ever one inside the photos folder. */
  fun delete(ctx: Context, path: String) {
    val f = File(path)
    if (f.parentFile?.canonicalPath == dir(ctx).canonicalPath) f.delete()
  }

  private fun degrees(s: InputStream): Int = try {
    when (ExifInterface(s).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
      ExifInterface.ORIENTATION_ROTATE_90 -> 90
      ExifInterface.ORIENTATION_ROTATE_180 -> 180
      ExifInterface.ORIENTATION_ROTATE_270 -> 270
      else -> 0
    }
  } catch (_: Exception) {
    0
  }
}
