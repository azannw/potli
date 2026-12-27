package com.azannw.split

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.os.SystemClock
import android.text.Spannable
import android.text.SpannableString
import android.text.Spanned
import android.text.TextPaint
import android.text.style.CharacterStyle
import android.text.style.LineBackgroundSpan
import android.text.style.ScaleXSpan
import android.text.style.UpdateAppearance
import android.view.View
import android.view.ViewGroup
import android.view.ViewTreeObserver
import android.view.animation.PathInterpolator
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsAnimationCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsCompat.Type
import com.facebook.react.bridge.ReactContext
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.uimanager.ViewGroupManager
import com.facebook.react.uimanager.annotations.ReactProp
import com.facebook.react.uimanager.events.Event
import com.facebook.react.views.view.ReactViewGroup
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min

/**
 * The bar on the home page where an entry is typed as a sentence (src/writing.tsx). It does what
 * has to be done on the phone's side to be smooth: it moves with the keyboard frame by frame,
 * darkens the page behind it, grows when the text needs one more line, and lights up words
 * while they are typed. The text itself is never touched.
 *
 * It is always as high as its most lines. What is not needed stays behind the keyboard, so a
 * new line only has to slide up.
 */
class WritingBar(context: Context) : ReactViewGroup(context) {
  private val px = resources.displayMetrics.density

  /** How high it is with one line. */
  var row = 50 * px

  // ------------------------------------------------------------ where it is

  // The keyboard's top, from the bottom of the window, and how much of the bar is out: 0 to 1.
  private var ime = 0
  private var out = 0f
  private var came = false
  // While the keyboard is on its way its own frames move the bar.
  private var rides = 0
  private var rideAt = 0L
  private var full = 0
  private var whole = false
  // Up without a keyboard: a phone or a tablet with real keys.
  private var alone = false
  private var walk: ValueAnimator? = null
  // The page behind gets dark at once, before the keyboard comes, and light again as it goes.
  private var shade = 0f
  private var shading: ValueAnimator? = null
  // The part that is seen: as high as its lines.
  private var tall = 0f
  private var tallTo = 0f
  private var grow: ValueAnimator? = null
  private var trees: ViewTreeObserver? = null

  /** False: it goes, and says so once it is gone. */
  var open = true
    set(v) {
      if (field == v) return
      field = v
      if (v) askKeys() else leave()
    }

  private val noKeyboard = Runnable {
    if (open && ime == 0 && hasWindowFocus()) {
      alone = true
      walkTo(1f)
    }
  }
  private val again = Runnable { if (open && ime == 0) askKeys() }
  private val gone = Runnable {
    // Another app or the notifications took the keyboard: it comes again with this page.
    if (out > 0f || ime > 0 || open && !hasWindowFocus()) return@Runnable
    val c = context as? ReactContext ?: return@Runnable
    UIManagerHelper.getEventDispatcherForReactTag(c, id)?.dispatchEvent(Gone(UIManagerHelper.getSurfaceId(this), id))
  }

  private val settle = ViewTreeObserver.OnPreDrawListener {
    if (input == null || stale) light()
    input?.text?.let(::spread)
    countLines()
    rest()
    true
  }

  init {
    ViewCompat.setWindowInsetsAnimationCallback(
      this,
      object : WindowInsetsAnimationCompat.Callback(DISPATCH_MODE_CONTINUE_ON_SUBTREE) {
        // The window already says where the keyboard will be: the bar must not jump there.
        override fun onPrepare(animation: WindowInsetsAnimationCompat) {
          if (!ofKeyboard(animation)) return
          rides++
          rideAt = SystemClock.uptimeMillis()
        }

        override fun onStart(
          animation: WindowInsetsAnimationCompat,
          bounds: WindowInsetsAnimationCompat.BoundsCompat,
        ): WindowInsetsAnimationCompat.BoundsCompat {
          if (ofKeyboard(animation)) {
            full = bounds.upperBound.bottom
            // It comes or goes. Else it only gets higher or lower, and the bar stays out.
            whole = bounds.lowerBound.bottom == 0
          }
          return bounds
        }

        override fun onProgress(
          insets: WindowInsetsCompat,
          running: MutableList<WindowInsetsAnimationCompat>,
        ): WindowInsetsCompat {
          if (running.any(::ofKeyboard)) {
            rideAt = SystemClock.uptimeMillis()
            ime = insets.getInsets(Type.ime()).bottom
            out = if (alone || !whole || full == 0) 1f else (ime.toFloat() / full).coerceIn(0f, 1f)
            place()
          }
          return insets
        }

        override fun onEnd(animation: WindowInsetsAnimationCompat) {
          if (!ofKeyboard(animation)) return
          rides = max(0, rides - 1)
          rest()
        }
      },
    )
  }

  private fun ofKeyboard(a: WindowInsetsAnimationCompat) = (a.typeMask and Type.ime()) != 0

  /** Where the bar is when nothing moves: on the keyboard, on its own, or under the edge of the screen. */
  private fun rest() {
    if (rides > 0 && SystemClock.uptimeMillis() - rideAt < 600) return
    rides = 0
    val now = ViewCompat.getRootWindowInsets(this)?.getInsets(Type.ime())?.bottom ?: return
    if (now > 0) alone = false
    val to = if (now > 0 || alone) 1f else 0f
    if (now == ime && (out == to || walk != null)) return
    ime = now
    if (walk == null) out = to
    place()
  }

  private fun place() {
    val page = parent as? ViewGroup ?: return
    val nav = ViewCompat.getRootWindowInsets(this)?.getInsets(Type.systemBars())?.bottom ?: 0
    translationY = (page.height - bottom) + height - max(ime.toFloat(), nav * out) - out * tall
    if (out == 1f) {
      came = true
      shading?.cancel()
      shade = 0f
    }
    page.getChildAt(0)?.let { if (it !== this) it.alpha = max(shade, out) }
    removeCallbacks(gone)
    if (out == 0f && ime == 0 && shade == 0f && (came || !open)) postDelayed(gone, if (open) 140L else 0L)
  }

  /** From where it is to `to`, with a soft stop. */
  private fun glide(from: Float, to: Float, ms: Long, step: (Float) -> Unit) =
    ValueAnimator.ofFloat(from, to).apply {
      duration = ms
      interpolator = SOFT
      addUpdateListener { step(it.animatedValue as Float) }
      start()
    }

  private fun walkTo(to: Float) {
    walk?.cancel()
    walk = glide(out, to, 240) {
      out = it
      if (it == to) walk = null
      place()
    }
  }

  private fun shadeTo(to: Float) {
    shading?.cancel()
    shading = glide(shade, to, 180) {
      shade = it
      place()
    }
  }

  private fun countLines() {
    val v = input ?: return
    val layout = v.layout ?: return
    if (v.paddingTop != edge) fit(v)
    val n = layout.lineCount
    val to = max(row, 2 * edge + if (n > MOST_LINES) most else layout.getLineBottom(n - 1).toFloat())
    if (to == tallTo) return
    val first = tallTo == 0f
    tallTo = to
    grow?.cancel()
    if (first || out == 0f) {
      tall = to
      place()
    } else {
      grow = glide(tall, to, 170) {
        tall = it
        place()
      }
    }
  }

  private fun keys() = context.getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager

  /** Asks for the keyboard. If none comes, the bar comes up without one. */
  private fun askKeys() {
    input?.let {
      it.requestFocus()
      keys()?.showSoftInput(it, 0)
    }
    removeCallbacks(noKeyboard)
    postDelayed(noKeyboard, 700)
  }

  private fun leave() {
    removeCallbacks(noKeyboard)
    removeCallbacks(again)
    keys()?.hideSoftInputFromWindow(windowToken, 0)
    if (alone) {
      alone = false
      walkTo(0f)
    }
    if (shade > 0f) shadeTo(0f)
    place()
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    trees = viewTreeObserver.also { it.addOnPreDrawListener(settle) }
    shadeTo(1f)
    postDelayed(noKeyboard, 700)
  }

  override fun onDetachedFromWindow() {
    trees?.let { if (it.isAlive) it.removeOnPreDrawListener(settle) }
    viewTreeObserver.removeOnPreDrawListener(settle)
    listOf(noKeyboard, again, gone).forEach(::removeCallbacks)
    listOf(walk, shading, grow).forEach { it?.cancel() }
    super.onDetachedFromWindow()
  }

  override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
    super.onLayout(changed, left, top, right, bottom)
    place()
  }

  // Back from the notifications or from another app: the keyboard comes again.
  override fun onWindowFocusChanged(has: Boolean) {
    super.onWindowFocusChanged(has)
    removeCallbacks(again)
    if (has && open && came) postDelayed(again, 250)
  }

  // ------------------------------------------------------------ the text

  private var input: EditText? = null
  // Over the first line and under the last one, and how high the most lines are.
  private var edge = 0
  private var most = 0f
  // How much wider a space is than the font's own, so there is room for a chip on each side of it.
  private var wide = 1f
  // How far a chip goes beyond its word, and beyond one that has a lit word beside it.
  private var room = 0f
  private var tight = 0f
  // The length of the text they are for, then for each: from, to, the colour of the word, the colour behind it.
  private var lights = IntArray(0)
  private var stale = true

  fun setLights(a: ReadableArray?) {
    lights = IntArray(a?.size() ?: 0) { a!!.getInt(it) }
    stale = true
    light()
  }

  private fun find(v: View): EditText? {
    if (v is EditText) return v
    if (v is ViewGroup) for (i in 0 until v.childCount) find(v.getChildAt(i))?.let { return it }
    return null
  }

  private fun begin(v: EditText) {
    input = v
    // A text view cuts off what is further out than its shadow: this one is not seen, and leaves room around the letters.
    v.setShadowLayer(10 * px, 0f, 0f, 0)
    // Room for the chips: between two words, and between two lines.
    v.setLineSpacing(v.textSize * 0.4f, 1f)
    val own = v.paint.measureText(" ")
    val space = own + v.textSize * 0.15f
    wide = space / own
    v.hint = SpannableString(v.hint ?: "").also(::spread)
    room = min(3.5f * px, space - 1.5f * px)
    tight = max(0f, (space - 2.4f * px) / 2)
    fit(v)
    v.setSelection(v.length())
  }

  /** Makes every space wider that is not yet. The paint's own word spacing would not do: a line is broken without it. */
  private fun spread(text: Spannable) {
    for (i in text.indices) {
      if (text[i] == ' ' && text.getSpans(i, i + 1, ScaleXSpan::class.java).none { text.getSpanStart(it) == i }) {
        text.setSpan(ScaleXSpan(wide), i, i + 1, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
      }
    }
  }

  /** The first line in the middle of the row, and no more lines in sight than the bar can show. */
  private fun fit(v: EditText) {
    val line = v.lineHeight - v.lineSpacingExtra
    edge = ((row - line) / 2).toInt()
    most = line * MOST_LINES + v.lineSpacingExtra * (MOST_LINES - 1)
    v.setPadding(v.paddingLeft, edge, v.paddingRight, max(0, v.height - edge - ceil(most).toInt()))
    v.measure(MeasureSpec.makeMeasureSpec(v.width, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(v.height, MeasureSpec.EXACTLY))
  }

  private fun light() {
    if (input == null) find(this)?.let { if (it.height > 0) begin(it) }
    val v = input ?: return
    val text = v.text ?: return
    // For a text that has changed since: the lights of the new one are on their way.
    if (lights.isNotEmpty() && lights[0] != text.length) return
    stale = false
    val old = text.getSpans(0, text.length, Lit::class.java).toMutableList()
    val now = SystemClock.uptimeMillis()
    var i = 1
    while (i + 3 < lights.size) {
      val at = lights[i]
      val end = min(lights[i + 1], text.length)
      val ink = lights[i + 2]
      val chip = lights[i + 3]
      // One space between two lit words: they share it.
      val near = i > 1 && lights[i - 3] == at - 1
      val next = i + 5 < lights.size && lights[i + 4] == end + 1
      i += 4
      if (at >= end) continue
      // The same word, a letter longer: it is lit already.
      val was = old.find { text.getSpanStart(it) < end && text.getSpanEnd(it) > at }
      old.remove(was)
      if (was != null && was.ink == ink && was.near == near && was.next == next && text.getSpanStart(was) == at && text.getSpanEnd(was) == end) continue
      was?.let(text::removeSpan)
      // The letter that is typed next belongs to the word until the text is read again.
      text.setSpan(Lit(ink, chip, near, next, was?.born ?: now), at, end, Spanned.SPAN_EXCLUSIVE_INCLUSIVE)
    }
    old.forEach(text::removeSpan)
    v.invalidate()
  }

  private val path = Path()
  private val box = RectF()
  private val fill = Paint(Paint.ANTI_ALIAS_FLAG)

  /** A lit word: its colour, and a rounded chip behind it that fades in. */
  private inner class Lit(val ink: Int, val chip: Int, val near: Boolean, val next: Boolean, val born: Long) :
    CharacterStyle(), UpdateAppearance, LineBackgroundSpan {
    override fun updateDrawState(p: TextPaint) {
      p.color = ink
    }

    override fun drawBackground(
      canvas: Canvas, paint: Paint, left: Int, right: Int, top: Int, baseline: Int, bottom: Int,
      text: CharSequence, start: Int, end: Int, lineNumber: Int,
    ) {
      val v = input ?: return
      val layout = v.layout ?: return
      val s = text as? Spanned ?: return
      val from = max(s.getSpanStart(this), start)
      var to = min(s.getSpanEnd(this), end)
      while (to > from && s[to - 1].isWhitespace()) to--
      if (from >= to || lineNumber >= layout.lineCount) return
      if (to == end && lineNumber < layout.lineCount - 1) {
        // A word too long for one line goes on in the next.
        box.set(layout.getPrimaryHorizontal(from), 0f, layout.getLineRight(lineNumber), 0f)
      } else {
        layout.getSelectionPath(from, to, path)
        path.computeBounds(box, true)
      }
      val rtl = layout.isRtlCharAt(from)
      val l = box.left - if (if (rtl) next else near) tight else room
      val r = box.right + if (if (rtl) near else next) tight else room
      val age = min(1f, (SystemClock.uptimeMillis() - born) / FADE_MS)
      fill.color = chip
      fill.alpha = (Color.alpha(chip) * age).toInt()
      // Around the letters, not around the line: the line has more room under it than over it.
      canvas.drawRoundRect(l, baseline - v.textSize * 0.97f, r, baseline + v.textSize * 0.4f, 6.5f * px, 6.5f * px, fill)
      if (age < 1f) v.postInvalidateOnAnimation()
    }
  }

  private class Gone(surface: Int, view: Int) : Event<Gone>(surface, view) {
    override fun getEventName() = "topGone"
  }

  private companion object {
    const val MOST_LINES = 3
    const val FADE_MS = 160f
    val SOFT = PathInterpolator(0.2f, 0.8f, 0.2f, 1f)
  }
}

class WritingBarManager : ViewGroupManager<WritingBar>() {
  override fun getName() = "PotliWritingBar"

  override fun createViewInstance(c: ThemedReactContext) = WritingBar(c)

  override fun getExportedCustomDirectEventTypeConstants(): MutableMap<String, Any> =
    (super.getExportedCustomDirectEventTypeConstants() ?: HashMap()).apply { put("topGone", mapOf("registrationName" to "onGone")) }

  @ReactProp(name = "open", defaultBoolean = true)
  fun setOpen(v: WritingBar, open: Boolean) {
    v.open = open
  }

  @ReactProp(name = "row", defaultFloat = 50f)
  fun setRow(v: WritingBar, row: Float) {
    v.row = row * v.resources.displayMetrics.density
  }

  @ReactProp(name = "lights")
  fun setLights(v: WritingBar, lights: ReadableArray?) = v.setLights(lights)
}
