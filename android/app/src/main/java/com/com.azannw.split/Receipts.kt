package com.azannw.split

import android.content.Context
import android.graphics.Bitmap
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import java.util.concurrent.TimeUnit

/**
 * A photo of a receipt: kept as an entry's photo, and its letters read by Google's
 * ML Kit. The reader is inside the app and works on the phone, offline too: neither the
 * photo nor its text leaves it. What the letters mean is found in src/book/receipt.ts.
 */
object Receipts {
  // Larger than the photo that is kept: small print needs 16 pixels a letter.
  const val MAX = 2600

  /** { path, lines: [{ t: text, p: its corners from the top left, clockwise: x, y, ... }] } */
  fun scan(ctx: Context, photo: Bitmap): WritableMap {
    val lines = try {
      read(photo)
    } catch (_: Throwable) {
      // Also when the memory was too small. The photo is still good to keep with the entry.
      Arguments.createArray()
    }
    return Arguments.createMap().apply {
      putString("path", Photos.write(ctx, photo))
      putArray("lines", lines)
    }
  }

  private fun read(photo: Bitmap): WritableArray {
    val out = Arguments.createArray()
    val reader = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
    try {
      val text = Tasks.await(reader.process(InputImage.fromBitmap(photo, 0)), 20, TimeUnit.SECONDS)
      for (line in text.textBlocks.flatMap { it.lines }) {
        val corners = line.cornerPoints ?: continue
        val p = Arguments.createArray()
        for (c in corners) {
          p.pushInt(c.x)
          p.pushInt(c.y)
        }
        out.pushMap(Arguments.createMap().apply {
          putString("t", line.text)
          putArray("p", p)
        })
      }
    } finally {
      reader.close()
    }
    return out
  }
}
