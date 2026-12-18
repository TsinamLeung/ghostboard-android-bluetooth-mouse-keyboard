package com.example.remoteinput.ui

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.os.Handler
import android.os.Looper
import android.util.AttributeSet
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import com.example.remoteinput.R
import com.example.remoteinput.settings.AppTheme
import kotlin.math.abs
import kotlin.math.hypot

class TrackpadView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
    defStyleAttr: Int = 0
) : View(context, attrs, defStyleAttr) {

    interface TrackpadListener {
        fun onMove(dx: Int, dy: Int)
        fun onTap()
        fun onTwoFingerTap()
        fun onThreeFingerTap()
        fun onScroll(amount: Int)
        fun onPinchZoom(zoomIn: Boolean)
        fun onDragStart()
        fun onDragEnd()
        fun onThreeFingerSwipe(direction: String)
    }

    companion object {
        private const val TAP_MAX_DURATION_MS = 240L
        private const val MULTI_TAP_MAX_DURATION_MS = 320L
        private const val SECONDARY_TAP_MAX_DURATION_MS = 260L
        private const val DOUBLE_TAP_WINDOW_MS = 300L
        private const val LONG_PRESS_DRAG_MS = 360L
        private const val LABEL_HIDE_DELAY_MS = 650L
        private const val MOMENTUM_FRAME_MS = 16L
    }

    private enum class TwoFingerMode {
        UNDECIDED,
        SCROLL,
        PINCH
    }

    private data class PointerOrigin(
        val startX: Float,
        val startY: Float,
        val downTime: Long,
        var maxMoved: Float = 0f
    )

    private data class ActiveFinger(
        var x: Float,
        var y: Float
    )

    var listener: TrackpadListener? = null
    var sensitivity: Float = 1.5f
    var scrollSpeed: Float = 1.0f
    var naturalScroll: Boolean = true
    var momentumScroll: Boolean = true
    var hapticFeedbackEnabled: Boolean = true
    var magicPadMode: Boolean = true
    var threeFingerGestures: Boolean = true

    private val density = resources.displayMetrics.density
    private val tapMaxDistPx = 12f * density
    private val multiTapMaxDistPx = 22f * density
    private val doubleTapMaxDistPx = 38f * density
    private val twoFingerLockPx = 11f * density
    private val pinchStepPx = 18f * density
    private val threeFingerSwipePx = 42f * density

    private val handler = Handler(Looper.getMainLooper())

    // Per-pointer tracking so multi-finger taps and secondary taps are 100% accurate
    private val pointerOrigins = mutableMapOf<Int, PointerOrigin>()
    private val activeFingers = mutableMapOf<Int, ActiveFinger>()

    private var maxPointerCount = 0
    private var primaryPointerId = MotionEvent.INVALID_POINTER_ID
    private var lastX = 0f
    private var lastY = 0f
    private var accumMoveX = 0f
    private var accumMoveY = 0f
    private var touchStartTime = 0L
    private var primaryHasMoved = false
    private var gestureConsumed = false

    // Secondary finger tap while moving primary finger -> Left Click!
    private var secondaryTapPointerId = MotionEvent.INVALID_POINTER_ID
    private var secondaryTapDownTime = 0L
    private var secondaryTapStartX = 0f
    private var secondaryTapStartY = 0f
    private var secondaryTapMaxMove = 0f

    // Tap + Hold Drag state (supports BOTH double-tap-and-hold AND long-press-still drag)
    private var isDragging = false
    private var lastTapTime = 0L
    private var lastTapX = 0f
    private var lastTapY = 0f

    // Two-finger state (pinch zoom + smooth scroll + momentum)
    private var twoFingerMode = TwoFingerMode.UNDECIDED
    private var twoStartDist = 0f
    private var twoLastDist = 0f
    private var twoStartMidX = 0f
    private var twoStartMidY = 0f
    private var twoLastMidY = 0f
    private var scrollAccumY = 0f
    private var scrollVelocity = 0f
    private var lastScrollEventTime = 0L
    private var pinchAccum = 0f

    // Three-finger swipe state (Magic Pad Mission Control / Spaces)
    private var threeStartMidX = 0f
    private var threeStartMidY = 0f
    private var threeTriggered = false

    // Transient HUD label
    private var gestureLabel: String? = null
    private var accentColor = context.getColor(R.color.accent)
    private var borderColor = context.getColor(R.color.trackpad_border)

    private val longPressRunnable = Runnable {
        if (maxPointerCount == 1 && !primaryHasMoved && !isDragging && activeFingers.size == 1) {
            beginDrag()
        }
    }

    private val clearLabelRunnable = Runnable {
        if (!isDragging) {
            gestureLabel = null
            invalidate()
        }
    }

    private val momentumRunnable = object : Runnable {
        override fun run() {
            if (activeFingers.isNotEmpty() || abs(scrollVelocity) < 0.08f) {
                scrollVelocity = 0f
                return
            }
            scrollAccumY += scrollVelocity
            val ticks = scrollAccumY.toInt()
            if (ticks != 0) {
                scrollAccumY -= ticks
                listener?.onScroll(ticks)
            }
            scrollVelocity *= 0.88f
            handler.postDelayed(this, MOMENTUM_FRAME_MS)
        }
    }

    private val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = context.getColor(R.color.trackpad_bg)
        style = Paint.Style.FILL
    }

    private val borderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = borderColor
        style = Paint.Style.STROKE
        strokeWidth = 2f * density
    }

    private val labelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = context.getColor(R.color.text_secondary)
        textSize = 14f * density
        textAlign = Paint.Align.CENTER
    }

    private val hintPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = context.getColor(R.color.text_secondary)
        alpha = 145
        textSize = 11f * density
        textAlign = Paint.Align.CENTER
    }

    private val activeLabelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = accentColor
        textSize = 14f * density
        textAlign = Paint.Align.CENTER
    }

    private val fingerFillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = accentColor
        alpha = 38
        style = Paint.Style.FILL
    }

    private val fingerRingPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = accentColor
        alpha = 120
        style = Paint.Style.STROKE
        strokeWidth = 1.5f * density
    }

    fun applyTheme(theme: AppTheme) {
        accentColor = theme.accent
        borderColor = theme.trackpadBorder
        bgPaint.color = theme.trackpadBg
        borderPaint.color = if (isDragging) accentColor else borderColor
        labelPaint.color = theme.textSecondary
        hintPaint.color = theme.textSecondary
        hintPaint.alpha = 145
        activeLabelPaint.color = accentColor
        fingerFillPaint.color = accentColor
        fingerFillPaint.alpha = 38
        fingerRingPaint.color = accentColor
        fingerRingPaint.alpha = 120
        invalidate()
    }

    private val bounds = RectF()
    private val cornerRadius = 12f * density

    private fun triggerHaptic(constant: Int) {
        if (hapticFeedbackEnabled) {
            performHapticFeedback(constant)
        }
    }

    private fun stopMomentum() {
        scrollVelocity = 0f
        handler.removeCallbacks(momentumRunnable)
    }

    private fun flashLabel(label: String, persist: Boolean = false) {
        handler.removeCallbacks(clearLabelRunnable)
        gestureLabel = label
        invalidate()
        if (!persist) {
            handler.postDelayed(clearLabelRunnable, LABEL_HIDE_DELAY_MS)
        }
    }

    private fun beginDrag() {
        if (isDragging) return
        isDragging = true
        borderPaint.color = accentColor
        triggerHaptic(HapticFeedbackConstants.LONG_PRESS)
        listener?.onDragStart()
        flashLabel("Dragging", persist = true)
    }

    private fun endDrag() {
        if (!isDragging) return
        isDragging = false
        borderPaint.color = borderColor
        listener?.onDragEnd()
        gestureLabel = null
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        val inset = borderPaint.strokeWidth / 2f
        bounds.set(inset, inset, width - inset, height - inset)
        canvas.drawRoundRect(bounds, cornerRadius, cornerRadius, bgPaint)
        canvas.drawRoundRect(bounds, cornerRadius, cornerRadius, borderPaint)

        // Subtle Magic Pad touch indicators under active fingertips
        val baseRadius = if (isDragging) 24f * density else 18f * density
        fingerFillPaint.alpha = if (isDragging) 64 else 36
        fingerRingPaint.alpha = if (isDragging) 190 else 110
        for (finger in activeFingers.values) {
            canvas.drawCircle(finger.x, finger.y, baseRadius, fingerFillPaint)
            canvas.drawCircle(finger.x, finger.y, baseRadius, fingerRingPaint)
        }

        val currentLabel = gestureLabel
        if (currentLabel != null) {
            canvas.drawText(
                currentLabel,
                width / 2f,
                height / 2f + activeLabelPaint.textSize / 3f,
                activeLabelPaint
            )
        } else if (activeFingers.isEmpty()) {
            val title = if (magicPadMode) "Magic Pad" else "Trackpad"
            val hint = if (magicPadMode) {
                "2-finger tap right-click · scroll & pinch zoom · 3-finger Spaces"
            } else {
                "Tap+Hold drag · 2-finger tap right-click · scroll & zoom"
            }
            canvas.drawText(title, width / 2f, height / 2f - 4f * density, labelPaint)
            canvas.drawText(hint, width / 2f, height / 2f + 16f * density, hintPaint)
        }
    }

    private fun pointerDist(event: MotionEvent): Float {
        return hypot(event.getX(1) - event.getX(0), event.getY(1) - event.getY(0))
    }

    private fun initTwoFingerTracking(event: MotionEvent) {
        if (event.pointerCount < 2) return
        twoFingerMode = TwoFingerMode.UNDECIDED
        val dist = pointerDist(event)
        twoStartDist = dist
        twoLastDist = dist
        twoStartMidX = (event.getX(0) + event.getX(1)) / 2f
        twoStartMidY = (event.getY(0) + event.getY(1)) / 2f
        twoLastMidY = twoStartMidY
        scrollAccumY = 0f
        scrollVelocity = 0f
        pinchAccum = 0f
    }

    private fun initThreeFingerTracking(event: MotionEvent) {
        if (event.pointerCount < 3) return
        threeStartMidX = (event.getX(0) + event.getX(1) + event.getX(2)) / 3f
        threeStartMidY = (event.getY(0) + event.getY(1) + event.getY(2)) / 3f
        threeTriggered = false
    }

    private fun updateActiveFingers(event: MotionEvent) {
        for (i in 0 until event.pointerCount) {
            val id = event.getPointerId(i)
            val x = event.getX(i)
            val y = event.getY(i)
            val existing = activeFingers[id]
            if (existing != null) {
                existing.x = x
                existing.y = y
            } else {
                activeFingers[id] = ActiveFinger(x, y)
            }
            val origin = pointerOrigins[id]
            if (origin != null) {
                val moved = hypot(x - origin.startX, y - origin.startY)
                if (moved > origin.maxMoved) {
                    origin.maxMoved = moved
                }
            }
        }
    }

    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(event: MotionEvent): Boolean {
        val pointerCount = event.pointerCount
        val now = System.currentTimeMillis()

        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                stopMomentum()
                pointerOrigins.clear()
                activeFingers.clear()

                val id = event.getPointerId(0)
                primaryPointerId = id
                secondaryTapPointerId = MotionEvent.INVALID_POINTER_ID
                maxPointerCount = 1
                lastX = event.x
                lastY = event.y
                accumMoveX = 0f
                accumMoveY = 0f
                touchStartTime = now
                primaryHasMoved = false
                gestureConsumed = false
                twoFingerMode = TwoFingerMode.UNDECIDED
                threeTriggered = false

                pointerOrigins[id] = PointerOrigin(event.x, event.y, now)
                activeFingers[id] = ActiveFinger(event.x, event.y)

                // Double-tap + hold to drag
                val sinceTap = now - lastTapTime
                val distFromTap = hypot(event.x - lastTapX, event.y - lastTapY)
                if (sinceTap <= DOUBLE_TAP_WINDOW_MS && distFromTap <= doubleTapMaxDistPx) {
                    lastTapTime = 0L
                    beginDrag()
                } else {
                    // Hold-still (360ms) to grab & drag
                    handler.removeCallbacks(longPressRunnable)
                    handler.postDelayed(longPressRunnable, LONG_PRESS_DRAG_MS)
                }
                invalidate()
                return true
            }

            MotionEvent.ACTION_POINTER_DOWN -> {
                handler.removeCallbacks(longPressRunnable)
                val idx = event.actionIndex
                val id = event.getPointerId(idx)
                val px = event.getX(idx)
                val py = event.getY(idx)
                pointerOrigins[id] = PointerOrigin(px, py, now)
                activeFingers[id] = ActiveFinger(px, py)

                if (pointerCount == 2 && primaryHasMoved && !isDragging && twoFingerMode == TwoFingerMode.UNDECIDED) {
                    // Primary finger was already moving the cursor -> track second finger as potential Left-Click tap!
                    secondaryTapPointerId = id
                    secondaryTapDownTime = now
                    secondaryTapStartX = px
                    secondaryTapStartY = py
                    secondaryTapMaxMove = 0f
                    initTwoFingerTracking(event)
                } else {
                    secondaryTapPointerId = MotionEvent.INVALID_POINTER_ID
                    if (isDragging) {
                        endDrag()
                    }
                    if (pointerCount > maxPointerCount) {
                        maxPointerCount = pointerCount
                    }
                    if (pointerCount == 2) {
                        initTwoFingerTracking(event)
                    } else if (pointerCount == 3) {
                        initThreeFingerTracking(event)
                    }
                }
                invalidate()
                return true
            }

            MotionEvent.ACTION_MOVE -> {
                updateActiveFingers(event)

                if (pointerCount == 1 && (maxPointerCount == 1 || isDragging)) {
                    val idx = event.findPointerIndex(primaryPointerId)
                    if (idx < 0) return true
                    val x = event.getX(idx)
                    val y = event.getY(idx)
                    val rawDx = x - lastX
                    val rawDy = y - lastY
                    lastX = x
                    lastY = y

                    val origin = pointerOrigins[primaryPointerId]
                    if (origin != null && origin.maxMoved > tapMaxDistPx) {
                        primaryHasMoved = true
                        handler.removeCallbacks(longPressRunnable)
                    }

                    val speed = hypot(rawDx, rawDy)
                    val accel = if (magicPadMode) 1f + (speed / (32f * density)).coerceAtMost(0.85f) else 1f
                    accumMoveX += rawDx * sensitivity * accel
                    accumMoveY += rawDy * sensitivity * accel

                    val dx = accumMoveX.toInt()
                    val dy = accumMoveY.toInt()
                    if (dx != 0 || dy != 0) {
                        accumMoveX -= dx
                        accumMoveY -= dy
                        listener?.onMove(dx, dy)
                    }
                } else if (pointerCount == 2) {
                    // Track how far the secondary tap finger moved (if active)
                    if (secondaryTapPointerId != MotionEvent.INVALID_POINTER_ID) {
                        val secIdx = event.findPointerIndex(secondaryTapPointerId)
                        if (secIdx >= 0) {
                            val secMove = hypot(
                                event.getX(secIdx) - secondaryTapStartX,
                                event.getY(secIdx) - secondaryTapStartY
                            )
                            if (secMove > secondaryTapMaxMove) {
                                secondaryTapMaxMove = secMove
                            }
                            // If secondary finger stays still while primary finger glides briefly, keep cursor moving
                            if (secMove < multiTapMaxDistPx && (now - secondaryTapDownTime) < SECONDARY_TAP_MAX_DURATION_MS) {
                                val primIdx = event.findPointerIndex(primaryPointerId)
                                if (primIdx >= 0) {
                                    val px = event.getX(primIdx)
                                    val py = event.getY(primIdx)
                                    val rawDx = px - lastX
                                    val rawDy = py - lastY
                                    lastX = px
                                    lastY = py
                                    accumMoveX += rawDx * sensitivity
                                    accumMoveY += rawDy * sensitivity
                                    val dx = accumMoveX.toInt()
                                    val dy = accumMoveY.toInt()
                                    if (dx != 0 || dy != 0) {
                                        accumMoveX -= dx
                                        accumMoveY -= dy
                                        listener?.onMove(dx, dy)
                                    }
                                }
                                invalidate()
                                return true
                            } else {
                                // Secondary finger moved significantly -> switch to normal 2-finger scroll/pinch
                                secondaryTapPointerId = MotionEvent.INVALID_POINTER_ID
                                maxPointerCount = 2
                                initTwoFingerTracking(event)
                            }
                        }
                    }

                    val dist = pointerDist(event)
                    val midX = (event.getX(0) + event.getX(1)) / 2f
                    val midY = (event.getY(0) + event.getY(1)) / 2f

                    if (twoFingerMode == TwoFingerMode.UNDECIDED) {
                        val deltaDist = abs(dist - twoStartDist)
                        val deltaMid = hypot(midX - twoStartMidX, midY - twoStartMidY)
                        if (deltaDist >= twoFingerLockPx || deltaMid >= twoFingerLockPx) {
                            twoFingerMode = if (deltaDist > deltaMid * 1.15f) {
                                twoLastDist = dist
                                pinchAccum = 0f
                                TwoFingerMode.PINCH
                            } else {
                                twoLastMidY = midY
                                scrollAccumY = 0f
                                lastScrollEventTime = now
                                TwoFingerMode.SCROLL
                            }
                            gestureConsumed = true
                        }
                    }

                    when (twoFingerMode) {
                        TwoFingerMode.PINCH -> {
                            pinchAccum += (dist - twoLastDist)
                            twoLastDist = dist
                            while (abs(pinchAccum) >= pinchStepPx) {
                                val zoomIn = pinchAccum > 0f
                                pinchAccum += if (zoomIn) -pinchStepPx else pinchStepPx
                                triggerHaptic(HapticFeedbackConstants.CLOCK_TICK)
                                listener?.onPinchZoom(zoomIn)
                                flashLabel(if (zoomIn) "Zoom In" else "Zoom Out")
                            }
                        }
                        TwoFingerMode.SCROLL -> {
                            val dy = midY - twoLastMidY
                            twoLastMidY = midY
                            val direction = if (naturalScroll) -1f else 1f
                            val step = (dy / density) * 0.24f * scrollSpeed * direction
                            scrollAccumY += step
                            scrollVelocity = scrollVelocity * 0.55f + step * 0.45f
                            lastScrollEventTime = now

                            val ticks = scrollAccumY.toInt()
                            if (ticks != 0) {
                                scrollAccumY -= ticks
                                listener?.onScroll(ticks)
                                flashLabel(if (ticks > 0) "Scroll ↑" else "Scroll ↓")
                            }
                        }
                        TwoFingerMode.UNDECIDED -> Unit
                    }
                } else if (pointerCount == 3 && magicPadMode && threeFingerGestures && !threeTriggered) {
                    val midX = (event.getX(0) + event.getX(1) + event.getX(2)) / 3f
                    val midY = (event.getY(0) + event.getY(1) + event.getY(2)) / 3f
                    val dx = midX - threeStartMidX
                    val dy = midY - threeStartMidY
                    if (hypot(dx, dy) >= threeFingerSwipePx) {
                        threeTriggered = true
                        gestureConsumed = true
                        triggerHaptic(HapticFeedbackConstants.CLOCK_TICK)
                        if (abs(dy) >= abs(dx)) {
                            val dir = if (dy < 0f) "up" else "down"
                            listener?.onThreeFingerSwipe(dir)
                            flashLabel(if (dir == "up") "Mission Control" else "App Exposé")
                        } else {
                            val dir = if (dx < 0f) "left" else "right"
                            listener?.onThreeFingerSwipe(dir)
                            flashLabel(if (dir == "left") "Next Space" else "Prev Space")
                        }
                    }
                }
                invalidate()
                return true
            }

            MotionEvent.ACTION_POINTER_UP -> {
                val liftedIdx = event.actionIndex
                val liftedId = event.getPointerId(liftedIdx)
                activeFingers.remove(liftedId)

                // Check if the user tapped a second finger while moving the mouse with finger 1 -> Left Click!
                if (liftedId == secondaryTapPointerId) {
                    val elapsed = now - secondaryTapDownTime
                    if (elapsed <= SECONDARY_TAP_MAX_DURATION_MS && secondaryTapMaxMove <= multiTapMaxDistPx) {
                        triggerHaptic(HapticFeedbackConstants.CLOCK_TICK)
                        listener?.onTap()
                        flashLabel("Left Click")
                    }
                    secondaryTapPointerId = MotionEvent.INVALID_POINTER_ID
                    // Seamlessly resume cursor movement on the remaining primary finger
                    val primIdx = event.findPointerIndex(primaryPointerId)
                    if (primIdx >= 0) {
                        lastX = event.getX(primIdx)
                        lastY = event.getY(primIdx)
                    }
                    twoFingerMode = TwoFingerMode.UNDECIDED
                    invalidate()
                    return true
                }

                // If primary pointer lifted early, hand off tracking cleanly
                if (liftedId == primaryPointerId && pointerCount > 1) {
                    val nextIdx = if (liftedIdx == 0) 1 else 0
                    primaryPointerId = event.getPointerId(nextIdx)
                    lastX = event.getX(nextIdx)
                    lastY = event.getY(nextIdx)
                }
                invalidate()
                return true
            }

            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                handler.removeCallbacks(longPressRunnable)
                val lastId = event.getPointerId(event.actionIndex)
                val origin = pointerOrigins[lastId]
                if (origin != null) {
                    val moved = hypot(event.x - origin.startX, event.y - origin.startY)
                    if (moved > origin.maxMoved) origin.maxMoved = moved
                }
                activeFingers.clear()

                if (isDragging) {
                    endDrag()
                } else if (event.actionMasked == MotionEvent.ACTION_UP) {
                    val elapsed = now - touchStartTime

                    // Launch momentum coasting if the user just finished a brisk two-finger scroll
                    if (twoFingerMode == TwoFingerMode.SCROLL && momentumScroll) {
                        if (now - lastScrollEventTime < 90L && abs(scrollVelocity) > 0.25f) {
                            handler.postDelayed(momentumRunnable, MOMENTUM_FRAME_MS)
                        } else {
                            scrollVelocity = 0f
                        }
                    }

                    if (!gestureConsumed && twoFingerMode == TwoFingerMode.UNDECIDED) {
                        if (maxPointerCount == 2) {
                            // Two-finger tap -> Right Click (check EACH finger's own movement, not cross-finger distance!)
                            val allStill = pointerOrigins.values.all { it.maxMoved <= multiTapMaxDistPx }
                            if (elapsed <= MULTI_TAP_MAX_DURATION_MS && allStill) {
                                triggerHaptic(HapticFeedbackConstants.CLOCK_TICK)
                                listener?.onTwoFingerTap()
                                flashLabel("Right Click")
                            }
                        } else if (maxPointerCount == 3 && magicPadMode && threeFingerGestures) {
                            // Three-finger tap -> Middle Click (open link in new tab on macOS)
                            val allStill = pointerOrigins.values.all { it.maxMoved <= multiTapMaxDistPx }
                            if (elapsed <= MULTI_TAP_MAX_DURATION_MS && allStill) {
                                triggerHaptic(HapticFeedbackConstants.CLOCK_TICK)
                                listener?.onThreeFingerTap()
                                flashLabel("Middle Click")
                            }
                        } else if (maxPointerCount == 1) {
                            val singleOrigin = pointerOrigins[primaryPointerId]
                            val moved = singleOrigin?.maxMoved ?: Float.MAX_VALUE
                            if (elapsed <= TAP_MAX_DURATION_MS && moved <= tapMaxDistPx && !primaryHasMoved) {
                                triggerHaptic(HapticFeedbackConstants.CLOCK_TICK)
                                listener?.onTap()
                                flashLabel("Left Click")
                                lastTapTime = now
                                lastTapX = event.x
                                lastTapY = event.y
                            }
                        }
                    }
                }

                primaryPointerId = MotionEvent.INVALID_POINTER_ID
                secondaryTapPointerId = MotionEvent.INVALID_POINTER_ID
                maxPointerCount = 0
                primaryHasMoved = false
                gestureConsumed = false
                twoFingerMode = TwoFingerMode.UNDECIDED
                threeTriggered = false
                pointerOrigins.clear()
                invalidate()
                return true
            }
        }
        return super.onTouchEvent(event)
    }
}
