import React, { useEffect, useRef, useState } from 'react';
import { ThreeFingerDirection } from '../bluetooth/bluetoothHidManager';

export interface TrackpadViewProps {
  sensitivity?: number;
  naturalScroll?: boolean;
  magicPadMode?: boolean;
  threeFingerGestures?: boolean;
  onMove: (dx: number, dy: number) => void;
  onTap: () => void;
  onTwoFingerTap: () => void;
  onScroll: (amount: number) => void;
  onPinchZoom: (zoomIn: boolean) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  onThreeFingerSwipe?: (direction: ThreeFingerDirection) => void;
}

interface PointerPos {
  x: number;
  y: number;
}

type TwoFingerGesture = 'undecided' | 'scroll' | 'pinch';

const TAP_MAX_DURATION_MS = 230;
const TAP_MAX_DIST_PX = 14;
const DOUBLE_TAP_WINDOW_MS = 300;
const DOUBLE_TAP_MAX_DIST_PX = 48;
const LONG_PRESS_DRAG_MS = 360;
const TWO_FINGER_LOCK_PX = 14;
const PINCH_STEP_PX = 24;
const THREE_FINGER_SWIPE_PX = 56;

function getTwoPointers(map: Map<number, PointerPos>): [PointerPos, PointerPos] | null {
  if (map.size < 2) return null;
  const iter = map.values();
  const a = iter.next().value;
  const b = iter.next().value;
  if (!a || !b) return null;
  return [a, b];
}

function getMidpoint(points: PointerPos[]): PointerPos {
  let sx = 0;
  let sy = 0;
  for (const p of points) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / points.length, y: sy / points.length };
}

function getDistance(a: PointerPos, b: PointerPos): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export const TrackpadView: React.FC<TrackpadViewProps> = ({
  sensitivity = 1.5,
  naturalScroll = true,
  magicPadMode = false,
  threeFingerGestures = true,
  onMove,
  onTap,
  onTwoFingerTap,
  onScroll,
  onPinchZoom,
  onDragStart,
  onDragEnd,
  onThreeFingerSwipe,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [gestureLabel, setGestureLabel] = useState<string | null>(null);
  const [touchCount, setTouchCount] = useState(0);

  const activePointersRef = useRef<Map<number, PointerPos>>(new Map());
  const primaryIdRef = useRef<number | null>(null);
  const maxPointerCountRef = useRef(0);

  // Single-finger state
  const lastXRef = useRef(0);
  const lastYRef = useRef(0);
  const accumMoveXRef = useRef(0);
  const accumMoveYRef = useRef(0);
  const touchStartXRef = useRef(0);
  const touchStartYRef = useRef(0);
  const touchStartTimeRef = useRef(0);
  const isMovingRef = useRef(false);

  // Tap + Hold Drag state (supports BOTH double-tap-and-hold AND long-press-and-hold)
  const isDraggingRef = useRef(false);
  const lastTapTimeRef = useRef(0);
  const lastTapXRef = useRef(0);
  const lastTapYRef = useRef(0);
  const longPressTimerRef = useRef<number | null>(null);

  // Two-finger state (pinch zoom + smooth scroll)
  const twoFingerModeRef = useRef<TwoFingerGesture>('undecided');
  const twoStartDistRef = useRef(0);
  const twoLastDistRef = useRef(0);
  const twoStartMidRef = useRef<PointerPos>({ x: 0, y: 0 });
  const twoLastMidRef = useRef<PointerPos>({ x: 0, y: 0 });
  const scrollAccumYRef = useRef(0);
  const pinchAccumRef = useRef(0);

  // Three-finger swipe state (Magic Pad Mission Control / Spaces)
  const threeStartMidRef = useRef<PointerPos>({ x: 0, y: 0 });
  const threeTriggeredRef = useRef(false);

  // Transient gesture indicator timeout
  const labelTimerRef = useRef<number | null>(null);

  const flashLabel = (label: string, persist = false) => {
    if (labelTimerRef.current !== null) {
      window.clearTimeout(labelTimerRef.current);
      labelTimerRef.current = null;
    }
    setGestureLabel(label);
    if (!persist) {
      labelTimerRef.current = window.setTimeout(() => {
        labelTimerRef.current = null;
        if (!isDraggingRef.current) {
          setGestureLabel(null);
        }
      }, 650);
    }
  };

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const beginDrag = () => {
    if (isDraggingRef.current) return;
    isDraggingRef.current = true;
    setIsDragging(true);
    onDragStart();
    flashLabel('Dragging', true);
  };

  const endDrag = () => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    setIsDragging(false);
    onDragEnd();
    setGestureLabel(null);
  };

  useEffect(() => {
    return () => {
      clearLongPressTimer();
      if (labelTimerRef.current !== null) {
        window.clearTimeout(labelTimerRef.current);
      }
      if (isDraggingRef.current) {
        onDragEnd();
      }
    };
  }, [onDragEnd]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.button === 2) {
      onTwoFingerTap();
      flashLabel('Right Click');
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const count = activePointersRef.current.size;
    setTouchCount(count);
    if (count > maxPointerCountRef.current) {
      maxPointerCountRef.current = count;
    }

    if (count === 1) {
      primaryIdRef.current = e.pointerId;
      lastXRef.current = e.clientX;
      lastYRef.current = e.clientY;
      accumMoveXRef.current = 0;
      accumMoveYRef.current = 0;
      touchStartXRef.current = e.clientX;
      touchStartYRef.current = e.clientY;
      touchStartTimeRef.current = Date.now();
      isMovingRef.current = false;
      twoFingerModeRef.current = 'undecided';
      threeTriggeredRef.current = false;

      // Check Double-Tap + Hold Drag: second touch down quickly near previous tap
      const now = Date.now();
      const sinceTap = now - lastTapTimeRef.current;
      const distFromLastTap = Math.hypot(
        e.clientX - lastTapXRef.current,
        e.clientY - lastTapYRef.current
      );

      if (sinceTap <= DOUBLE_TAP_WINDOW_MS && distFromLastTap <= DOUBLE_TAP_MAX_DIST_PX) {
        lastTapTimeRef.current = 0;
        beginDrag();
      } else {
        // Also support Hold-Still (360ms) -> Grab & Drag
        clearLongPressTimer();
        longPressTimerRef.current = window.setTimeout(() => {
          longPressTimerRef.current = null;
          if (
            activePointersRef.current.size === 1 &&
            maxPointerCountRef.current === 1 &&
            !isMovingRef.current
          ) {
            beginDrag();
          }
        }, LONG_PRESS_DRAG_MS);
      }
    } else if (count === 2) {
      clearLongPressTimer();
      if (isDraggingRef.current) {
        endDrag();
      }
      const pair = getTwoPointers(activePointersRef.current);
      if (pair) {
        const dist = getDistance(pair[0], pair[1]);
        const mid = getMidpoint(pair);
        twoFingerModeRef.current = 'undecided';
        twoStartDistRef.current = dist;
        twoLastDistRef.current = dist;
        twoStartMidRef.current = mid;
        twoLastMidRef.current = mid;
        scrollAccumYRef.current = 0;
        pinchAccumRef.current = 0;
      }
    } else if (count === 3) {
      clearLongPressTimer();
      if (isDraggingRef.current) {
        endDrag();
      }
      const points = Array.from(activePointersRef.current.values());
      threeStartMidRef.current = getMidpoint(points);
      threeTriggeredRef.current = false;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    e.preventDefault();
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const count = activePointersRef.current.size;

    if (count === 1 && maxPointerCountRef.current === 1 && e.pointerId === primaryIdRef.current) {
      const rawDx = e.clientX - lastXRef.current;
      const rawDy = e.clientY - lastYRef.current;
      lastXRef.current = e.clientX;
      lastYRef.current = e.clientY;

      const totalDist = Math.hypot(
        e.clientX - touchStartXRef.current,
        e.clientY - touchStartYRef.current
      );
      if (totalDist > TAP_MAX_DIST_PX) {
        isMovingRef.current = true;
        clearLongPressTimer();
      }

      // Subtle Magic Pad pointer acceleration for fast swipes
      const speed = Math.hypot(rawDx, rawDy);
      const accel = magicPadMode ? 1 + Math.min(speed / 45, 0.75) : 1;

      accumMoveXRef.current += rawDx * sensitivity * accel;
      accumMoveYRef.current += rawDy * sensitivity * accel;

      const dx = Math.trunc(accumMoveXRef.current);
      const dy = Math.trunc(accumMoveYRef.current);
      if (dx !== 0 || dy !== 0) {
        accumMoveXRef.current -= dx;
        accumMoveYRef.current -= dy;
        onMove(dx, dy);
      }
    } else if (count === 2) {
      const pair = getTwoPointers(activePointersRef.current);
      if (!pair) return;
      const dist = getDistance(pair[0], pair[1]);
      const mid = getMidpoint(pair);

      if (twoFingerModeRef.current === 'undecided') {
        const deltaDist = Math.abs(dist - twoStartDistRef.current);
        const deltaMid = Math.hypot(
          mid.x - twoStartMidRef.current.x,
          mid.y - twoStartMidRef.current.y
        );

        if (deltaDist >= TWO_FINGER_LOCK_PX || deltaMid >= TWO_FINGER_LOCK_PX) {
          if (deltaDist > deltaMid * 1.1) {
            twoFingerModeRef.current = 'pinch';
            twoLastDistRef.current = dist;
            pinchAccumRef.current = 0;
          } else {
            twoFingerModeRef.current = 'scroll';
            twoLastMidRef.current = mid;
            scrollAccumYRef.current = 0;
          }
          isMovingRef.current = true;
        }
      }

      if (twoFingerModeRef.current === 'pinch') {
        pinchAccumRef.current += dist - twoLastDistRef.current;
        twoLastDistRef.current = dist;

        while (Math.abs(pinchAccumRef.current) >= PINCH_STEP_PX) {
          const zoomIn = pinchAccumRef.current > 0;
          pinchAccumRef.current += zoomIn ? -PINCH_STEP_PX : PINCH_STEP_PX;
          onPinchZoom(zoomIn);
          flashLabel(zoomIn ? 'Zoom In' : 'Zoom Out');
        }
      } else if (twoFingerModeRef.current === 'scroll') {
        const dy = mid.y - twoLastMidRef.current.y;
        twoLastMidRef.current = mid;

        // Fractional accumulator so slow smooth scrolling works cleanly
        const direction = naturalScroll ? -1 : 1;
        scrollAccumYRef.current += dy * 0.12 * direction;
        const ticks = Math.trunc(scrollAccumYRef.current);
        if (ticks !== 0) {
          scrollAccumYRef.current -= ticks;
          onScroll(ticks);
          flashLabel(ticks > 0 ? 'Scroll ↑' : 'Scroll ↓');
        }
      }
    } else if (count === 3 && magicPadMode && threeFingerGestures && !threeTriggeredRef.current) {
      const points = Array.from(activePointersRef.current.values());
      const mid = getMidpoint(points);
      const dx = mid.x - threeStartMidRef.current.x;
      const dy = mid.y - threeStartMidRef.current.y;

      if (Math.hypot(dx, dy) >= THREE_FINGER_SWIPE_PX) {
        threeTriggeredRef.current = true;
        isMovingRef.current = true;
        if (Math.abs(dy) >= Math.abs(dx)) {
          const dir: ThreeFingerDirection = dy < 0 ? 'up' : 'down';
          onThreeFingerSwipe?.(dir);
          flashLabel(dir === 'up' ? 'Mission Control' : 'App Exposé');
        } else {
          const dir: ThreeFingerDirection = dx < 0 ? 'left' : 'right';
          onThreeFingerSwipe?.(dir);
          flashLabel(dir === 'left' ? 'Next Space' : 'Prev Space');
        }
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    e.preventDefault();
    activePointersRef.current.delete(e.pointerId);

    const remaining = activePointersRef.current.size;
    setTouchCount(remaining);

    if (remaining === 0) {
      clearLongPressTimer();

      if (isDraggingRef.current) {
        endDrag();
      } else {
        const elapsed = Date.now() - touchStartTimeRef.current;
        const dist = Math.hypot(
          e.clientX - touchStartXRef.current,
          e.clientY - touchStartYRef.current
        );

        if (elapsed < TAP_MAX_DURATION_MS && dist < TAP_MAX_DIST_PX && !isMovingRef.current) {
          if (maxPointerCountRef.current === 2) {
            onTwoFingerTap();
            flashLabel('Right Click');
          } else if (maxPointerCountRef.current === 1) {
            onTap();
            flashLabel('Left Click');
            lastTapTimeRef.current = Date.now();
            lastTapXRef.current = e.clientX;
            lastTapYRef.current = e.clientY;
          }
        }
      }

      primaryIdRef.current = null;
      maxPointerCountRef.current = 0;
      isMovingRef.current = false;
      twoFingerModeRef.current = 'undecided';
      threeTriggeredRef.current = false;
    }
  };

  // Support desktop touchpad / mouse wheel scrolling + pinch-wheel zoom (ctrlKey) for testing in browser
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      const zoomIn = e.deltaY < 0;
      onPinchZoom(zoomIn);
      flashLabel(zoomIn ? 'Zoom In' : 'Zoom Out');
      return;
    }
    const direction = naturalScroll ? -1 : 1;
    const raw = (e.deltaY * 0.04) * direction;
    const ticks = raw > 0 ? Math.max(1, Math.trunc(raw)) : raw < 0 ? Math.min(-1, Math.trunc(raw)) : 0;
    if (ticks !== 0) {
      onScroll(ticks);
      flashLabel(ticks > 0 ? 'Scroll ↑' : 'Scroll ↓');
    }
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative w-full h-full rounded-[12px] bg-[var(--gb-trackpad-bg)] border-2 transition-colors flex flex-col items-center justify-center touch-none select-none cursor-crosshair ${
        isDragging ? 'border-[var(--gb-accent)]' : 'border-[var(--gb-trackpad-border)]'
      }`}
      role="application"
      aria-label={magicPadMode ? 'Magic Pad' : 'Trackpad'}
    >
      {gestureLabel ? (
        <span className="text-[14px] font-medium text-[var(--gb-accent)] pointer-events-none select-none">
          {gestureLabel}
        </span>
      ) : (
        touchCount === 0 && (
          <div className="flex flex-col items-center gap-[6px] pointer-events-none select-none px-4 text-center">
            <span className="text-[14px] text-[var(--gb-text-secondary)]">
              {magicPadMode ? 'Magic Pad' : 'Trackpad'}
            </span>
            <span className="text-[11px] text-[var(--gb-text-secondary)] opacity-60">
              {magicPadMode
                ? 'Tap+Hold drag · 2-finger scroll & pinch zoom · 3-finger Spaces'
                : 'Tap+Hold drag · 2-finger scroll & pinch zoom'}
            </span>
          </div>
        )
      )}
    </div>
  );
};
