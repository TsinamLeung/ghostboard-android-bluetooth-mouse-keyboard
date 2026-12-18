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
        fun onScroll(amount: Int)
        fun onPinchZoom(zoomIn: Boolean)
        fun onDragStart()
        fun onDragEnd()
        fun onThreeFingerSwipe(direction: String)
    }

    companion object {
        private const val TAP_MAX_DURATION_MS = 230L
        private const val DOUBLE_TAP_WINDOW_MS = 300L
        private const val LONG_PRESS_DRAG_MS = 360L
        private const val LABEL_HIDE_DELAY_MS = 650L
    }

    private enum class TwoFingerMode {
        UNDECIDED,
        SCROLL,
        PINCH
    }

    var listener: TrackpadListener? = null
    var sensitivity: Float = 1.5f
    var naturalScroll: Boolean = true
    var magicPadMode: Boolean = true
    var threeFingerGestures: Boolean = true

    private val density = resources.displayMetrics.density
    private val tapMaxDistPx = 10f * density
    private val doubleTapMaxDistPx = 36f * density
    private val twoFingerLockPx = 10f * density
    private val pinchStepPx = 20f * density
    private val threeFingerSwipePx = 42f * density

    private val handler = Handler(Looper.getMainLooper())

    // Pointer tracking
    private var maxPointerCount = 0
    private var activePointerId = MotionEvent.INVALID_POINTER_ID
    private var lastX = 0f
    private var lastY = 0f
    private var accumMoveX = 0f
    private var accumMoveY = 0f
    private var touchStartX = 0f
    private var touchStartY = 0f
    private var touchStartTime = 0L
    private var isMoving = false

    // Tap + Hold Drag state (supports BOTH double-tap-and-hold AND long-press-still drag)
    private var isDragging = false
    private var lastTapTime = 0L
    private var lastTapX = 0f
    private var lastTapY = 0f

    // Two-finger state (pinch zoom + smooth scroll)
    private var twoFingerMode = TwoFingerMode.UNDECIDED
    private var twoStartDist = 0f
    private var twoLastDist = 0f
    private var twoStartMidX = 0f
    private var twoStartMidY = 0f
    private var twoLastMidY = 0f
    private var scrollAccumY = 0f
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
        if (maxPointerCount == 1 && !isMoving && !isDragging) {
            beginDrag()
        }
    }

    private val clearLabelRunnable = Runnable {
        if (!isDragging) {
            gestureLabel = null
            invalidate()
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

    fun applyTheme(theme: AppTheme) {
        accentColor = theme.accent
        borderColor = theme.trackpadBorder
        bgPaint.color = theme.trackpadBg
        borderPaint.color = if (isDragging) accentColor else borderColor
        labelPaint.color = theme.textSecondary
        hintPaint.color = theme.textSecondary
        hintPaint.alpha = 145
        activeLabelPaint.color = accentColor
        invalidate()
    }

    private val bounds = RectF()
    private val cornerRadius = 12f * density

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
        performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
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

        val currentLabel = gestureLabel
        if (currentLabel != null) {
            canvas.drawText(
                currentLabel,
                width / 2f,
                height / 2f + activeLabelPaint.textSize / 3f,
                activeLabelPaint
            )
        } else if (!isMoving) {
            val title = if (magicPadMode) "Magic Pad" else "Trackpad"
            val hint = if (magicPadMode) {
                "Tap+Hold drag · 2-finger scroll & zoom · 3-finger Spaces"
            } else {
                "Tap+Hold drag · 2-finger scroll & pinch zoom"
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
        pinchAccum = 0f
    }

    private fun initThreeFingerTracking(event: MotionEvent) {
        if (event.pointerCount < 3) return
        threeStartMidX = (event.getX(0) + event.getX(1) + event.getX(2)) / 3f
        threeStartMidY = (event.getY(0) + event.getY(1) + event.getY(2)) / 3f
        threeTriggered = false
    }

    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(event: MotionEvent): Boolean {
        val pointerCount = event.pointerCount

        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                activePointerId = event.getPointerId(0)
                maxPointerCount = 1
                lastX = event.x
                lastY = event.y
                accumMoveX = 0f
                accumMoveY = 0f
                touchStartX = event.x
                touchStartY = event.y
                touchStartTime = System.currentTimeMillis()
                isMoving = false
                twoFingerMode = TwoFingerMode.UNDECIDED
                threeTriggered = false

                // Double-tap + hold to drag
                val now = System.currentTimeMillis()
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
                return true
            }

            MotionEvent.ACTION_POINTER_DOWN -> {
                handler.removeCallbacks(longPressRunnable)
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
                return true
            }

            MotionEvent.ACTION_MOVE -> {
                if (pointerCount == 1 && maxPointerCount == 1) {
                    val idx = event.findPointerIndex(activePointerId)
                    if (idx < 0) return true
                    val x = event.getX(idx)
                    val y = event.getY(idx)
                    val rawDx = x - lastX
                    val rawDy = y - lastY
                    lastX = x
                    lastY = y

                    val totalDist = hypot(x - touchStartX, y - touchStartY)
                    if (totalDist > tapMaxDistPx) {
                        isMoving = true
                        handler.removeCallbacks(longPressRunnable)
                    }

                    val speed = hypot(rawDx, rawDy)
                    val accel = if (magicPadMode) 1f + (speed / (35f * density)).coerceAtMost(0.75f) else 1f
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
                    val dist = pointerDist(event)
                    val midX = (event.getX(0) + event.getX(1)) / 2f
                    val midY = (event.getY(0) + event.getY(1)) / 2f

                    if (twoFingerMode == TwoFingerMode.UNDECIDED) {
                        val deltaDist = abs(dist - twoStartDist)
                        val deltaMid = hypot(midX - twoStartMidX, midY - twoStartMidY)
                        if (deltaDist >= twoFingerLockPx || deltaMid >= twoFingerLockPx) {
                            twoFingerMode = if (deltaDist > deltaMid * 1.1f) {
                                twoLastDist = dist
                                pinchAccum = 0f
                                TwoFingerMode.PINCH
                            } else {
                                twoLastMidY = midY
                                scrollAccumY = 0f
                                TwoFingerMode.SCROLL
                            }
                            isMoving = true
                        }
                    }

                    when (twoFingerMode) {
                        TwoFingerMode.PINCH -> {
                            pinchAccum += (dist - twoLastDist)
                            twoLastDist = dist
                            while (abs(pinchAccum) >= pinchStepPx) {
                                val zoomIn = pinchAccum > 0f
                                pinchAccum += if (zoomIn) -pinchStepPx else pinchStepPx
                                listener?.onPinchZoom(zoomIn)
                                flashLabel(if (zoomIn) "Zoom In" else "Zoom Out")
                            }
                        }
                        TwoFingerMode.SCROLL -> {
                            val dy = midY - twoLastMidY
                            twoLastMidY = midY
                            val direction = if (naturalScroll) -1f else 1f
                            scrollAccumY += (dy / density) * 0.14f * direction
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
                        isMoving = true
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
                return true
            }

            MotionEvent.ACTION_POINTER_UP -> {
                // Keep remaining pointer tracking clean if a finger lifts early
                val liftedIdx = event.actionIndex
                if (event.getPointerId(liftedIdx) == activePointerId && pointerCount > 1) {
                    val nextIdx = if (liftedIdx == 0) 1 else 0
                    activePointerId = event.getPointerId(nextIdx)
                    lastX = event.getX(nextIdx)
                    lastY = event.getY(nextIdx)
                }
                return true
            }

            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                handler.removeCallbacks(longPressRunnable)

                if (isDragging) {
                    endDrag()
                } else if (event.actionMasked == MotionEvent.ACTION_UP) {
                    val elapsed = System.currentTimeMillis() - touchStartTime
                    val dist = hypot(event.x - touchStartX, event.y - touchStartY)

                    if (elapsed < TAP_MAX_DURATION_MS && dist < tapMaxDistPx && !isMoving) {
                        if (maxPointerCount == 2) {
                            listener?.onTwoFingerTap()
                            flashLabel("Right Click")
                        } else if (maxPointerCount == 1) {
                            listener?.onTap()
                            flashLabel("Left Click")
                            lastTapTime = System.currentTimeMillis()
                            lastTapX = event.x
                            lastTapY = event.y
                        }
                    }
                }

                activePointerId = MotionEvent.INVALID_POINTER_ID
                maxPointerCount = 0
                isMoving = false
                twoFingerMode = TwoFingerMode.UNDECIDED
                threeTriggered = false
                invalidate()
                return true
            }
        }
        return super.onTouchEvent(event)
    }
}
