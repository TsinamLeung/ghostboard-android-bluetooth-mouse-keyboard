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
        private const val DOUBLE_TAP_WINDOW_MS = 360L
        private const val DRAG_HOLD_MS = 220L
        private const val LABEL_HIDE_DELAY_MS = 650L
        private const val MOMENTUM_FRAME_MS = 16L
    }

    private enum class TwoFingerMode {
        UNDECIDED,
        SCROLL,
        PINCH
    }

    private enum class DragArmSource {
        NONE,
        AFTER_TAP,      // Single tap -> touch down again and hold inside the circle
        SECONDARY_CLICK // Moving with finger 1 -> press & hold finger 2 inside the circle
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
    var hapticsEnabled: Boolean = true
    var magicPadMode: Boolean = true
    var threeFingerGestures: Boolean = true

    private val density = resources.displayMetrics.density
    private val tapMaxDistPx = 12f * density
    private val dragHoldSlopPx = 14f * density
    private val multiTapMaxDistPx = 22f * density
    private val doubleTapMaxDistPx = 44f * density
    private val twoFingerLockPx = 11f * density
    private val pinchStepPx = 18f * density
    private val threeFingerSwipePx = 42f * density

    private val handler = Handler(Looper.getMainLooper())

    // Per-pointer tracking so we always know WHICH finger triggered click/drag vs cursor movement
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

    // Drag arming & active drag holder (tracks the EXACT finger that holds left-click!)
    private var dragArmSource = DragArmSource.NONE
    private var dragArmPointerId = MotionEvent.INVALID_POINTER_ID
    private var dragArmStartTime = 0L
    private var dragArmStartX = 0f
    private var dragArmStartY = 0f
    private var dragArmMaxMove = 0f

    private var isDragging = false
    private var dragHolderPointerId = MotionEvent.INVALID_POINTER_ID

    // Previous single tap info (for tap -> hold-on-circle -> drag)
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

    private val dragHoldRunnable = Runnable {
        val armId = dragArmPointerId
        if (armId != MotionEvent.INVALID_POINTER_ID &&
            activeFingers.containsKey(armId) &&
            dragArmMaxMove <= dragHoldSlopPx &&
            !isDragging
        ) {
            beginDrag(armId)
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
        alpha = 36
        style = Paint.Style.FILL
    }

    private val fingerRingPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = accentColor
        alpha = 110
        style = Paint.Style.STROKE
        strokeWidth = 1.5f * density
    }

    private val dragArcPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = accentColor
        alpha = 240
        style = Paint.Style.STROKE
        strokeWidth = 3.5f * density
        strokeCap = Paint.Cap.ROUND
    }

    private val dragArcRect = RectF()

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
        fingerRingPaint.color = accentColor
        dragArcPaint.color = accentColor
        invalidate()
    }

    private val bounds = RectF()
    private val cornerRadius = 12f * density

    private fun triggerHaptic(constant: Int) {
        if (hapticsEnabled) {
            performHapticFeedback(constant)
        }
    }

    private fun stopMomentum() {
        scrollVelocity = 0f
        handler.removeCallbacks(momentumRunnable)
    }

    private fun cancelDragArm() {
        handler.removeCallbacks(dragHoldRunnable)
        dragArmSource = DragArmSource.NONE
        dragArmPointerId = MotionEvent.INVALID_POINTER_ID
        dragArmMaxMove = 0f
    }

    private fun armDrag(pointerId: Int, x: Float, y: Float, now: Long, source: DragArmSource) {
        cancelDragArm()
        dragArmSource = source
        dragArmPointerId = pointerId
        dragArmStartTime = now
        dragArmStartX = x
        dragArmStartY = y
        dragArmMaxMove = 0f
        handler.postDelayed(dragHoldRunnable, DRAG_HOLD_MS)
        postInvalidateOnAnimation()
    }

    private fun flashLabel(label: String, persist: Boolean = false) {
        handler.removeCallbacks(clearLabelRunnable)
        gestureLabel = label
        invalidate()
        if (!persist) {
            handler.postDelayed(clearLabelRunnable, LABEL_HIDE_DELAY_MS)
        }
    }

    private fun beginDrag(holderId: Int) {
        if (isDragging) return
        cancelDragArm()
        isDragging = true
        dragHolderPointerId = holderId
        gestureConsumed = true
        borderPaint.color = accentColor
        triggerHaptic(HapticFeedbackConstants.LONG_PRESS)
        listener?.onDragStart()
        flashLabel("Dragging", persist = true)
    }

    private fun endDrag() {
        if (!isDragging) return
        isDragging = false
        dragHolderPointerId = MotionEvent.INVALID_POINTER_ID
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

        // Draw fingertip indicators, highlighting the exact finger arming or holding drag
        val now = System.currentTimeMillis()
        var needsNextFrame = false

        for ((id, finger) in activeFingers) {
            val isDragHolder = isDragging && id == dragHolderPointerId
            val isDragArming = !isDragging && id == dragArmPointerId

            val radius = when {
                isDragHolder -> 26f * density
                isDragArming -> 24f * density
                else -> 18f * density
            }

            fingerFillPaint.alpha = if (isDragHolder) 85 else 36
            fingerRingPaint.alpha = if (isDragHolder) 220 else 110
            canvas.drawCircle(finger.x, finger.y, radius, fingerFillPaint)
            canvas.drawCircle(finger.x, finger.y, radius, fingerRingPaint)

            if (isDragArming) {
                val progress = ((now - dragArmStartTime).toFloat() / DRAG_HOLD_MS).coerceIn(0f, 1f)
                dragArcRect.set(
                    finger.x - radius,
                    finger.y - radius,
                    finger.x + radius,
                    finger.y + radius
                )
                canvas.drawArc(dragArcRect, -90f, 360f * progress, false, dragArcPaint)
                if (progress < 1f) {
                    needsNextFrame = true
                }
            }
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
                "Tap + hold circle to drag · 2-finger tap right-click · scroll & zoom"
            } else {
                "Tap + hold circle to drag · 2-finger tap right-click · scroll & zoom"
            }
            canvas.drawText(title, width / 2f, height / 2f - 4f * density, labelPaint)
            canvas.drawText(hint, width / 2f, height / 2f + 16f * density, hintPaint)
        }

        if (needsNextFrame) {
            postInvalidateOnAnimation()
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

    private fun moveCursorFromPointer(event: MotionEvent, pointerId: Int) {
        val idx = event.findPointerIndex(pointerId)
        if (idx < 0) return
        val x = event.getX(idx)
        val y = event.getY(idx)
        val rawDx = x - lastX
        val rawDy = y - lastY
        lastX = x
        lastY = y

        val speed = hypot(rawDx, rawDy)
        val accel = if (magicPadMode && !isDragging) {
            1f + (speed / (32f * density)).coerceAtMost(0.85f)
        } else {
            1f
        }
        accumMoveX += rawDx * sensitivity * accel
        accumMoveY += rawDy * sensitivity * accel

        val dx = accumMoveX.toInt()
        val dy = accumMoveY.toInt()
        if (dx != 0 || dy != 0) {
            accumMoveX -= dx
            accumMoveY -= dy
            listener?.onMove(dx, dy)
        }
    }

    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(event: MotionEvent): Boolean {
        val pointerCount = event.pointerCount
        val now = System.currentTimeMillis()

        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                stopMomentum()
                cancelDragArm()
                pointerOrigins.clear()
                activeFingers.clear()

                val id = event.getPointerId(0)
                primaryPointerId = id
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

                // ONLY arm drag if this touch follows a recent single click (tap -> hold on circle = drag).
                // Regular touch-and-move NEVER turns into dragging!
                val sinceTap = now - lastTapTime
                val distFromTap = hypot(event.x - lastTapX, event.y - lastTapY)
                if (sinceTap <= DOUBLE_TAP_WINDOW_MS && distFromTap <= doubleTapMaxDistPx) {
                    lastTapTime = 0L
                    armDrag(id, event.x, event.y, now, DragArmSource.AFTER_TAP)
                }

                invalidate()
                return true
            }

            MotionEvent.ACTION_POINTER_DOWN -> {
                val idx = event.actionIndex
                val id = event.getPointerId(idx)
                val px = event.getX(idx)
                val py = event.getY(idx)
                pointerOrigins[id] = PointerOrigin(px, py, now)
                activeFingers[id] = ActiveFinger(px, py)

                // If drag is already locked by another finger (e.g. thumb holding click),
                // let the newly placed finger steer the cursor smoothly!
                if (isDragging) {
                    if (primaryPointerId == dragHolderPointerId || primaryPointerId == MotionEvent.INVALID_POINTER_ID) {
                        primaryPointerId = id
                        lastX = px
                        lastY = py
                        accumMoveX = 0f
                        accumMoveY = 0f
                    }
                    invalidate()
                    return true
                }

                if (pointerCount == 2 && primaryHasMoved && twoFingerMode == TwoFingerMode.UNDECIDED) {
                    // Finger 1 was already moving -> Finger 2 is the Left-Click / Hold-to-Drag finger!
                    // Quick tap on Finger 2 = Left Click; Hold Finger 2 still on its circle = Drag!
                    armDrag(id, px, py, now, DragArmSource.SECONDARY_CLICK)
                    initTwoFingerTracking(event)
                } else {
                    cancelDragArm()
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

                // Active drag: whichever non-holder finger (or single holder finger) is designated primary moves the item
                if (isDragging) {
                    val moverId = if (pointerCount >= 2 && primaryPointerId != dragHolderPointerId && event.findPointerIndex(primaryPointerId) >= 0) {
                        primaryPointerId
                    } else if (pointerCount == 1 && event.findPointerIndex(dragHolderPointerId) >= 0) {
                        // Single-finger drag (after tap+hold)
                        dragHolderPointerId
                    } else {
                        // Fallback to first non-holder finger if available
                        var found = MotionEvent.INVALID_POINTER_ID
                        for (i in 0 until pointerCount) {
                            val pid = event.getPointerId(i)
                            if (pid != dragHolderPointerId) {
                                found = pid
                                break
                            }
                        }
                        if (found != MotionEvent.INVALID_POINTER_ID) {
                            if (primaryPointerId != found) {
                                primaryPointerId = found
                                val fIdx = event.findPointerIndex(found)
                                lastX = event.getX(fIdx)
                                lastY = event.getY(fIdx)
                            }
                            found
                        } else {
                            dragHolderPointerId
                        }
                    }
                    moveCursorFromPointer(event, moverId)
                    invalidate()
                    return true
                }

                // Check if the finger currently arming drag moved outside the hold circle
                if (dragArmPointerId != MotionEvent.INVALID_POINTER_ID) {
                    val armIdx = event.findPointerIndex(dragArmPointerId)
                    if (armIdx >= 0) {
                        val moved = hypot(
                            event.getX(armIdx) - dragArmStartX,
                            event.getY(armIdx) - dragArmStartY
                        )
                        if (moved > dragArmMaxMove) {
                            dragArmMaxMove = moved
                        }
                        if (moved > dragHoldSlopPx) {
                            val wasSecondary = dragArmSource == DragArmSource.SECONDARY_CLICK
                            cancelDragArm()
                            if (wasSecondary && pointerCount == 2) {
                                // Secondary finger started moving instead of holding -> transition to 2-finger scroll/pinch
                                maxPointerCount = 2
                                initTwoFingerTracking(event)
                            }
                        }
                    }
                }

                if (pointerCount == 1 && maxPointerCount == 1) {
                    val origin = pointerOrigins[primaryPointerId]
                    if (origin != null && origin.maxMoved > tapMaxDistPx) {
                        primaryHasMoved = true
                    }
                    moveCursorFromPointer(event, primaryPointerId)
                } else if (pointerCount == 2) {
                    // While finger 2 is arming click/drag on its circle, finger 1 can keep gliding slightly
                    if (dragArmSource == DragArmSource.SECONDARY_CLICK && dragArmPointerId != MotionEvent.INVALID_POINTER_ID) {
                        moveCursorFromPointer(event, primaryPointerId)
                        invalidate()
                        return true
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
                val origin = pointerOrigins[liftedId]
                if (origin != null) {
                    val moved = hypot(event.getX(liftedIdx) - origin.startX, event.getY(liftedIdx) - origin.startY)
                    if (moved > origin.maxMoved) origin.maxMoved = moved
                }
                activeFingers.remove(liftedId)

                // If the EXACT finger that holds Left Click (drag) lifts -> release drag immediately!
                if (isDragging && liftedId == dragHolderPointerId) {
                    endDrag()
                    // Keep remaining finger moving smoothly as normal cursor
                    val nextIdx = if (liftedIdx == 0) 1 else 0
                    if (nextIdx < pointerCount) {
                        primaryPointerId = event.getPointerId(nextIdx)
                        lastX = event.getX(nextIdx)
                        lastY = event.getY(nextIdx)
                        maxPointerCount = 1
                        primaryHasMoved = true
                    }
                    invalidate()
                    return true
                }

                // If a steering finger lifts while dragHolderPointerId is STILL down -> keep drag locked!
                if (isDragging && liftedId != dragHolderPointerId) {
                    if (liftedId == primaryPointerId) {
                        primaryPointerId = dragHolderPointerId
                        val holderIdx = event.findPointerIndex(dragHolderPointerId)
                        if (holderIdx >= 0) {
                            lastX = event.getX(holderIdx)
                            lastY = event.getY(holderIdx)
                        }
                    }
                    invalidate()
                    return true
                }

                // If the secondary click finger tapped quickly (before drag hold completed) -> Left Click!
                if (dragArmSource == DragArmSource.SECONDARY_CLICK && liftedId == dragArmPointerId) {
                    val elapsed = now - dragArmStartTime
                    val moved = dragArmMaxMove
                    cancelDragArm()
                    if (elapsed < DRAG_HOLD_MS && moved <= dragHoldSlopPx) {
                        triggerHaptic(HapticFeedbackConstants.CLOCK_TICK)
                        listener?.onTap()
                        flashLabel("Left Click")
                    }
                    // Seamlessly resume cursor movement on primary finger
                    val primIdx = event.findPointerIndex(primaryPointerId)
                    if (primIdx >= 0) {
                        lastX = event.getX(primIdx)
                        lastY = event.getY(primIdx)
                    }
                    twoFingerMode = TwoFingerMode.UNDECIDED
                    invalidate()
                    return true
                }

                if (liftedId == dragArmPointerId) {
                    cancelDragArm()
                }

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
                val lastId = event.getPointerId(event.actionIndex)
                val origin = pointerOrigins[lastId]
                if (origin != null) {
                    val moved = hypot(event.x - origin.startX, event.y - origin.startY)
                    if (moved > origin.maxMoved) origin.maxMoved = moved
                }
                activeFingers.clear()

                val wasArmingAfterTap = (dragArmSource == DragArmSource.AFTER_TAP && dragArmPointerId == lastId)
                val armElapsed = now - dragArmStartTime
                val armMoved = dragArmMaxMove
                cancelDragArm()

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
                        if (wasArmingAfterTap && armElapsed < DRAG_HOLD_MS && armMoved <= dragHoldSlopPx) {
                            // Quick second tap before hold completed -> crisp second Left Click (Double-Click!)
                            triggerHaptic(HapticFeedbackConstants.CLOCK_TICK)
                            listener?.onTap()
                            flashLabel("Left Click")
                            lastTapTime = now
                            lastTapX = event.x
                            lastTapY = event.y
                        } else if (maxPointerCount == 2) {
                            val allStill = pointerOrigins.values.all { it.maxMoved <= multiTapMaxDistPx }
                            if (elapsed <= MULTI_TAP_MAX_DURATION_MS && allStill) {
                                triggerHaptic(HapticFeedbackConstants.CLOCK_TICK)
                                listener?.onTwoFingerTap()
                                flashLabel("Right Click")
                            }
                        } else if (maxPointerCount == 3 && magicPadMode && threeFingerGestures) {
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
