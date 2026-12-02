package com.azannw.split

import android.content.Context
import android.content.res.Configuration

/**
 * Potli's own text size, on top of the phone's. React Native sizes text from the
 * application's display settings, so the factor goes into the application's
 * configuration before React Native starts; a change needs Potli to open again.
 */
object TextSize {
  private const val PREFS = "potli_text"
  private const val KEY = "scale"

  fun get(ctx: Context): Float = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getFloat(KEY, 1f)

  fun save(ctx: Context, scale: Float) {
    val safe = scale.coerceIn(0.8f, 1.2f)
    // commit, not apply: the process ends right after this.
    ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putFloat(KEY, safe).commit()
  }

  fun wrap(base: Context): Context {
    val k = get(base)
    if (k == 1f) return base
    val conf = Configuration(base.resources.configuration)
    conf.fontScale = conf.fontScale * k
    return base.createConfigurationContext(conf)
  }
}
