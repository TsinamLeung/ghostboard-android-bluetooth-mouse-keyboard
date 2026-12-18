import React, { useEffect, useRef, useState } from 'react';
import { ThreeFingerDirection } from '../bluetooth/bluetoothHidManager';

export interface TrackpadViewProps {
  sensitivity?: number;
  scrollSpeed?: number;
  naturalScroll?: boolean;
  momentumScroll?: boolean;
  magicPadMode?: boolean;
  threeFingerGestures?: boolean;
  onMove: (dx: number, dy: number) => void;
  onTap: () => void;
  onTwoFingerTap: () => void;
  onThreeFingerTap?: () => void;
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

interface PointerOrigin {
  startX: number;
  startY: number;
  downTime: number;
  maxMoved: number;
}

type TwoFingerGesture = 'undecided' | 'scroll' | 'pinch';

const TAP_MAX_DURATION_MS = 240;
const MULTI_TAP_MAX_DURATION_MS = 320;
const SECONDARY_TAP_MAX_DURATION_MS = 260;
const TAP_MAX_DIST_PX = 14;
const MULTI_TAP_MAX_DIST_PX = 24;
const DOUBLE_TAP_WINDOW_MS = 300;
const DOUBLE_TAP_MAX_DIST_PX = 48;
const LONG_PRESS_DRAG_MS = 360;
const TWO_FINGER_LOCK_PX = 13;
const PINCH_STEP_PX = 22;
const THREE_FINGER_SWIPE_PX = 52;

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
  scrollSpeed = 1.0,
  naturalScroll = true,
  momentumScroll = true,
  magicPadMode = false,
  threeFingerGestures = true,
  onMove,
  onTap,
  onTwoFingerTap,
  onThreeFingerTap,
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
  const pointerOriginsRef = useRef<Map<number, PointerOrigin>>(new Map());
  const primaryIdRef = useRef<number | null>(null);
  const maxPointerCountRef = useRef(0);

  // Secondary finger tap while moving primary finger -> Left Click
  const secondaryTapIdRef = useRef<number | null>(null);
  const secondaryTapDownTimeRef = useRef(0);
  const secondaryTapStartRef = useRef<PointerPos>({ x: 0, y: 0 });
  const secondaryTapMaxMoveRef = useRef(0);

  // Single-finger state
  const lastXRef = useRef(0);
  const lastYRef = useRef(0);
  const accumMoveXRef = useRef(0);
  const accumMoveYRef = useRef(0);
  const touchStartTimeRef = useRef(0);
  const primaryHasMovedRef = useRef(false);
  const gestureConsumedRef = useRef(false);

  // Tap + Hold Drag state (supports BOTH double-tap-and-hold AND long-press-and-hold)
  const isDraggingRef = useRef(false);
  const lastTapTimeRef = useRef(0);
  const lastTapXRef = useRef(0);
  const lastTapYRef = useRef(0);
  const longPressTimerRef = useRef<number | null>(null);

  // Two-finger state (pinch zoom + smooth scroll + momentum)
  const twoFingerModeRef = useRef<TwoFingerGesture>('undecided');
  const twoStartDistRef = useRef(0);
  const twoLastDistRef = useRef(0);
  const twoStartMidRef = useRef<PointerPos>({ x: 0, y: 0 });
  const twoLastMidRef = useRef<PointerPos>({ x: 0, y: 0 });
  const scrollAccumYRef = useRef(0);
  const scrollVelocityRef = useRef(0);
  const lastScrollTimeRef = useRef(0);
  const momentumTimerRef = useRef<number | null>(null);
  const pinchAccumRef = useRef(0);

  // Three-finger swipe state
  const threeStartMidRef = useRef<PointerPos>({ x: 0, y: 0 });
  const threeTriggeredRef = useRef(false);

  // Transient gesture indicator timeout
  const labelTimerRef = useRef<number | null>(null);

  const stopMomentum = () => {
    scrollVelocityRef.current = 0;
    if (momentumTimerRef.current !== null) {
      window.clearInterval(momentumTimerRef.current);
      momentumTimerRef.current = null;
    }
  };

  const startMomentum = () => {
    stopMomentum();
    if (!momentumScroll) return;
    if (Date.now() - lastScrollTimeRef.current > 90) return;
    if (Math.abs(scrollVelocityRef.current) < 0.25) return;

    momentumTimerRef.current = window.setInterval(() => {
      if (activePointersRef.current.size > 0 || Math.abs(scrollVelocityRef.current) < 0.08) {
        stopMomentum();
        return;
      }
      scrollAccumYRef.current += scrollVelocityRef.current;
      const ticks = Math.trunc(scrollAccumYRef.current);
      if (ticks !== 0) {
        scrollAccumYRef.current -= ticks;
        onScroll(ticks);
      }
      scrollVelocityRef.current *= 0.88;
    }, 16);
  };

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
      stopMomentum();
      if (labelTimerRef.current !== null) {
        window.clearTimeout(labelTimerRef.current);
      }
      if (isDraggingRef.current) {
        onDragEnd();
      }
    };
  }, [onDragEnd]);

  const initTwoFinger = () => {
    const pair = getTwoPointers(activePointersRef.current);
    if (!pair) return;
    const dist = getDistance(pair[0], pair[1]);
    const mid = getMidpoint(pair);
    twoFingerModeRef.current = 'undecided';
    twoStartDistRef.current = dist;
    twoLastDistRef.current = dist;
    twoStartMidRef.current = mid;
    twoLastMidRef.current = mid;
    scrollAccumYRef.current = 0;
    scrollVelocityRef.current = 0;
    pinchAccumRef.current = 0;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.button === 2) {
      onTwoFingerTap();
      flashLabel('Right Click');
      return;
    }

    const now = Date.now();
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    pointerOriginsRef.current.set(e.pointerId, {
      startX: e.clientX,
      startY: e.clientY,
      downTime: now,
      maxMoved: 0,
    });

    const count = activePointersRef.current.size;
    setTouchCount(count);

    if (count === 1) {
      stopMomentum();
      primaryIdRef.current = e.pointerId;
      secondaryTapIdRef.current = null;
      maxPointerCountRef.current = 1;
      lastXRef.current = e.clientX;
      lastYRef.current = e.clientY;
      accumMoveXRef.current = 0;
      accumMoveYRef.current = 0;
      touchStartTimeRef.current = now;
      primaryHasMovedRef.current = false;
      gestureConsumedRef.current = false;
      twoFingerModeRef.current = 'undecided';
      threeTriggeredRef.current = false;

      // Double-Tap + Hold Drag
      const sinceTap = now - lastTapTimeRef.current;
      const distFromLastTap = Math.hypot(
        e.clientX - lastTapXRef.current,
        e.clientY - lastTapYRef.current
      );

      if (sinceTap <= DOUBLE_TAP_WINDOW_MS && distFromLastTap <= DOUBLE_TAP_MAX_DIST_PX) {
        lastTapTimeRef.current = 0;
        beginDrag();
      } else {
        clearLongPressTimer();
        longPressTimerRef.current = window.setTimeout(() => {
          longPressTimerRef.current = null;
          if (
            activePointersRef.current.size === 1 &&
            maxPointerCountRef.current === 1 &&
            !primaryHasMovedRef.current
          ) {
            beginDrag();
          }
        }, LONG_PRESS_DRAG_MS);
      }
    } else if (count === 2) {
      clearLongPressTimer();
      if (
        primaryHasMovedRef.current &&
        !isDraggingRef.current &&
        twoFingerModeRef.current === 'undecided'
      ) {
        // Moving cursor with finger 1, tapping finger 2 -> Left Click!
        secondaryTapIdRef.current = e.pointerId;
        secondaryTapDownTimeRef.current = now;
        secondaryTapStartRef.current = { x: e.clientX, y: e.clientY };
        secondaryTapMaxMoveRef.current = 0;
        initTwoFinger();
      } else {
        secondaryTapIdRef.current = null;
        if (isDraggingRef.current) {
          endDrag();
        }
        maxPointerCountRef.current = Math.max(maxPointerCountRef.current, 2);
        initTwoFinger();
      }
    } else if (count === 3) {
      clearLongPressTimer();
      secondaryTapIdRef.current = null;
      if (isDraggingRef.current) {
        endDrag();
      }
      maxPointerCountRef.current = Math.max(maxPointerCountRef.current, 3);
      const points = Array.from(activePointersRef.current.values());
      threeStartMidRef.current = getMidpoint(points);
      threeTriggeredRef.current = false;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    e.preventDefault();
    const now = Date.now();

    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const origin = pointerOriginsRef.current.get(e.pointerId);
    if (origin) {
      const moved = Math.hypot(e.clientX - origin.startX, e.clientY - origin.startY);
      if (moved > origin.maxMoved) origin.maxMoved = moved;
    }

    const count = activePointersRef.current.size;

    if (
      count === 1 &&
      (maxPointerCountRef.current === 1 || isDraggingRef.current) &&
      e.pointerId === primaryIdRef.current
    ) {
      const rawDx = e.clientX - lastXRef.current;
      const rawDy = e.clientY - lastYRef.current;
      lastXRef.current = e.clientX;
      lastYRef.current = e.clientY;

      if (origin && origin.maxMoved > TAP_MAX_DIST_PX) {
        primaryHasMovedRef.current = true;
        clearLongPressTimer();
      }

      const speed = Math.hypot(rawDx, rawDy);
      const accel = magicPadMode ? 1 + Math.min(speed / 40, 0.85) : 1;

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
      if (secondaryTapIdRef.current !== null) {
        const secPos = activePointersRef.current.get(secondaryTapIdRef.current);
        if (secPos) {
          const secMove = Math.hypot(
            secPos.x - secondaryTapStartRef.current.x,
            secPos.y - secondaryTapStartRef.current.y
          );
          if (secMove > secondaryTapMaxMoveRef.current) {
            secondaryTapMaxMoveRef.current = secMove;
          }
          if (
            secMove < MULTI_TAP_MAX_DIST_PX &&
            now - secondaryTapDownTimeRef.current < SECONDARY_TAP_MAX_DURATION_MS
          ) {
            if (e.pointerId === primaryIdRef.current) {
              const rawDx = e.clientX - lastXRef.current;
              const rawDy = e.clientY - lastYRef.current;
              lastXRef.current = e.clientX;
              lastYRef.current = e.clientY;
              accumMoveXRef.current += rawDx * sensitivity;
              accumMoveYRef.current += rawDy * sensitivity;
              const dx = Math.trunc(accumMoveXRef.current);
              const dy = Math.trunc(accumMoveYRef.current);
              if (dx !== 0 || dy !== 0) {
                accumMoveXRef.current -= dx;
                accumMoveYRef.current -= dy;
                onMove(dx, dy);
              }
            }
            return;
          } else {
            secondaryTapIdRef.current = null;
            maxPointerCountRef.current = 2;
            initTwoFinger();
          }
        }
      }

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
          if (deltaDist > deltaMid * 1.15) {
            twoFingerModeRef.current = 'pinch';
            twoLastDistRef.current = dist;
            pinchAccumRef.current = 0;
          } else {
            twoFingerModeRef.current = 'scroll';
            twoLastMidRef.current = mid;
            scrollAccumYRef.current = 0;
            lastScrollTimeRef.current = now;
          }
          gestureConsumedRef.current = true;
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

        const direction = naturalScroll ? -1 : 1;
        const step = dy * 0.2 * scrollSpeed * direction;
        scrollAccumYRef.current += step;
        scrollVelocityRef.current = scrollVelocityRef.current * 0.55 + step * 0.45;
        lastScrollTimeRef.current = now;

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
        gestureConsumedRef.current = true;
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
    const now = Date.now();

    const origin = pointerOriginsRef.current.get(e.pointerId);
    if (origin) {
      const moved = Math.hypot(e.clientX - origin.startX, e.clientY - origin.startY);
      if (moved > origin.maxMoved) origin.maxMoved = moved;
    }

    activePointersRef.current.delete(e.pointerId);
    const remaining = activePointersRef.current.size;
    setTouchCount(remaining);

    // Secondary finger tap while moving finger 1 -> instant Left Click & keep moving!
    if (remaining > 0 && e.pointerId === secondaryTapIdRef.current) {
      const elapsed = now - secondaryTapDownTimeRef.current;
      if (
        elapsed <= SECONDARY_TAP_MAX_DURATION_MS &&
        secondaryTapMaxMoveRef.current <= MULTI_TAP_MAX_DIST_PX
      ) {
        onTap();
        flashLabel('Left Click');
      }
      secondaryTapIdRef.current = null;
      if (primaryIdRef.current !== null) {
        const primPos = activePointersRef.current.get(primaryIdRef.current);
        if (primPos) {
          lastXRef.current = primPos.x;
          lastYRef.current = primPos.y;
        }
      }
      twoFingerModeRef.current = 'undecided';
      return;
    }

    if (remaining > 0 && e.pointerId === primaryIdRef.current) {
      const firstEntry = activePointersRef.current.entries().next().value;
      if (firstEntry) {
        primaryIdRef.current = firstEntry[0];
        lastXRef.current = firstEntry[1].x;
        lastYRef.current = firstEntry[1].y;
      }
      return;
    }

    if (remaining === 0) {
      clearLongPressTimer();

      if (isDraggingRef.current) {
        endDrag();
      } else {
        if (twoFingerModeRef.current === 'scroll') {
          startMomentum();
        }

        const elapsed = now - touchStartTimeRef.current;
        if (!gestureConsumedRef.current && twoFingerModeRef.current === 'undecided') {
          const allOrigins = Array.from(pointerOriginsRef.current.values());
          if (maxPointerCountRef.current === 2) {
            const allStill = allOrigins.every((o) => o.maxMoved <= MULTI_TAP_MAX_DIST_PX);
            if (elapsed <= MULTI_TAP_MAX_DURATION_MS && allStill) {
              onTwoFingerTap();
              flashLabel('Right Click');
            }
          } else if (maxPointerCountRef.current === 3 && magicPadMode && threeFingerGestures) {
            const allStill = allOrigins.every((o) => o.maxMoved <= MULTI_TAP_MAX_DIST_PX);
            if (elapsed <= MULTI_TAP_MAX_DURATION_MS && allStill) {
              onThreeFingerTap?.();
              flashLabel('Middle Click');
            }
          } else if (maxPointerCountRef.current === 1) {
            const singleOrigin =
              primaryIdRef.current !== null
                ? pointerOriginsRef.current.get(primaryIdRef.current)
                : undefined;
            const moved = singleOrigin?.maxMoved ?? Infinity;
            if (elapsed <= TAP_MAX_DURATION_MS && moved <= TAP_MAX_DIST_PX && !primaryHasMovedRef.current) {
              onTap();
              flashLabel('Left Click');
              lastTapTimeRef.current = now;
              lastTapXRef.current = e.clientX;
              lastTapYRef.current = e.clientY;
            }
          }
        }
      }

      primaryIdRef.current = null;
      secondaryTapIdRef.current = null;
      maxPointerCountRef.current = 0;
      primaryHasMovedRef.current = false;
      gestureConsumedRef.current = false;
      twoFingerModeRef.current = 'undecided';
      threeTriggeredRef.current = false;
      pointerOriginsRef.current.clear();
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      const zoomIn = e.deltaY < 0;
      onPinchZoom(zoomIn);
      flashLabel(zoomIn ? 'Zoom In' : 'Zoom Out');
      return;
    }
    const direction = naturalScroll ? -1 : 1;
    const raw = e.deltaY * 0.04 * scrollSpeed * direction;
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
                ? '2-finger tap right-click · scroll & pinch zoom · 3-finger Spaces'
                : 'Tap+Hold drag · 2-finger tap right-click · scroll & zoom'}
            </span>
          </div>
        )
      )}
    </div>
  );
};
