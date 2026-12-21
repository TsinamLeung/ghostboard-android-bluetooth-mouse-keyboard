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
type DragArmSource = 'none' | 'after_tap' | 'secondary_click';

const TAP_MAX_DURATION_MS = 240;
const MULTI_TAP_MAX_DURATION_MS = 320;
const DOUBLE_TAP_WINDOW_MS = 360;
const DRAG_HOLD_MS = 220;
const TAP_MAX_DIST_PX = 14;
const DRAG_HOLD_SLOP_PX = 16;
const MULTI_TAP_MAX_DIST_PX = 24;
const DOUBLE_TAP_MAX_DIST_PX = 48;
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

  // Single-finger state
  const lastXRef = useRef(0);
  const lastYRef = useRef(0);
  const accumMoveXRef = useRef(0);
  const accumMoveYRef = useRef(0);
  const touchStartTimeRef = useRef(0);
  const primaryHasMovedRef = useRef(false);
  const gestureConsumedRef = useRef(false);

  // Drag arming & active drag holder (tracks the EXACT finger holding Left Click!)
  const dragArmSourceRef = useRef<DragArmSource>('none');
  const dragArmIdRef = useRef<number | null>(null);
  const dragArmStartTimeRef = useRef(0);
  const dragArmStartPosRef = useRef<PointerPos>({ x: 0, y: 0 });
  const dragArmMaxMoveRef = useRef(0);
  const dragHoldTimerRef = useRef<number | null>(null);

  const isDraggingRef = useRef(false);
  const dragHolderIdRef = useRef<number | null>(null);

  // Previous single tap info (for tap -> hold-on-circle -> drag)
  const lastTapTimeRef = useRef(0);
  const lastTapXRef = useRef(0);
  const lastTapYRef = useRef(0);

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

  const cancelDragArm = () => {
    if (dragHoldTimerRef.current !== null) {
      window.clearTimeout(dragHoldTimerRef.current);
      dragHoldTimerRef.current = null;
    }
    dragArmSourceRef.current = 'none';
    dragArmIdRef.current = null;
    dragArmMaxMoveRef.current = 0;
  };

  const beginDrag = (holderId: number) => {
    if (isDraggingRef.current) return;
    cancelDragArm();
    isDraggingRef.current = true;
    dragHolderIdRef.current = holderId;
    gestureConsumedRef.current = true;
    setIsDragging(true);
    onDragStart();
    flashLabel('Dragging', true);
  };

  const endDrag = () => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    dragHolderIdRef.current = null;
    setIsDragging(false);
    onDragEnd();
    setGestureLabel(null);
  };

  const armDrag = (pointerId: number, x: number, y: number, now: number, source: DragArmSource) => {
    cancelDragArm();
    dragArmSourceRef.current = source;
    dragArmIdRef.current = pointerId;
    dragArmStartTimeRef.current = now;
    dragArmStartPosRef.current = { x, y };
    dragArmMaxMoveRef.current = 0;
    dragHoldTimerRef.current = window.setTimeout(() => {
      dragHoldTimerRef.current = null;
      if (
        dragArmIdRef.current === pointerId &&
        activePointersRef.current.has(pointerId) &&
        dragArmMaxMoveRef.current <= DRAG_HOLD_SLOP_PX &&
        !isDraggingRef.current
      ) {
        beginDrag(pointerId);
      }
    }, DRAG_HOLD_MS);
  };

  useEffect(() => {
    return () => {
      cancelDragArm();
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

  const moveCursorDelta = (clientX: number, clientY: number) => {
    const rawDx = clientX - lastXRef.current;
    const rawDy = clientY - lastYRef.current;
    lastXRef.current = clientX;
    lastYRef.current = clientY;

    const speed = Math.hypot(rawDx, rawDy);
    const accel = magicPadMode && !isDraggingRef.current ? 1 + Math.min(speed / 40, 0.85) : 1;

    accumMoveXRef.current += rawDx * sensitivity * accel;
    accumMoveYRef.current += rawDy * sensitivity * accel;

    const dx = Math.trunc(accumMoveXRef.current);
    const dy = Math.trunc(accumMoveYRef.current);
    if (dx !== 0 || dy !== 0) {
      accumMoveXRef.current -= dx;
      accumMoveYRef.current -= dy;
      onMove(dx, dy);
    }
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
      cancelDragArm();
      primaryIdRef.current = e.pointerId;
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

      // ONLY arm drag after a recent single click (tap -> hold inside circle -> drag).
      // Regular touch-and-move never turns into drag!
      const sinceTap = now - lastTapTimeRef.current;
      const distFromLastTap = Math.hypot(
        e.clientX - lastTapXRef.current,
        e.clientY - lastTapYRef.current
      );
      if (sinceTap <= DOUBLE_TAP_WINDOW_MS && distFromLastTap <= DOUBLE_TAP_MAX_DIST_PX) {
        lastTapTimeRef.current = 0;
        armDrag(e.pointerId, e.clientX, e.clientY, now, 'after_tap');
      }
    } else if (isDraggingRef.current) {
      if (primaryIdRef.current === dragHolderIdRef.current || primaryIdRef.current === null) {
        primaryIdRef.current = e.pointerId;
        lastXRef.current = e.clientX;
        lastYRef.current = e.clientY;
        accumMoveXRef.current = 0;
        accumMoveYRef.current = 0;
      }
    } else if (count === 2 && primaryHasMovedRef.current && twoFingerModeRef.current === 'undecided') {
      // Finger 1 moving -> Finger 2 quick tap = Left Click, or hold on circle = Drag!
      armDrag(e.pointerId, e.clientX, e.clientY, now, 'secondary_click');
      initTwoFinger();
    } else {
      cancelDragArm();
      maxPointerCountRef.current = Math.max(maxPointerCountRef.current, count);
      if (count === 2) {
        initTwoFinger();
      } else if (count === 3) {
        const points = Array.from(activePointersRef.current.values());
        threeStartMidRef.current = getMidpoint(points);
        threeTriggeredRef.current = false;
      }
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

    if (isDraggingRef.current) {
      const holderId = dragHolderIdRef.current;
      let moverId: number | null = primaryIdRef.current;
      if (count >= 2 && moverId === holderId) {
        for (const pid of activePointersRef.current.keys()) {
          if (pid !== holderId) {
            moverId = pid;
            primaryIdRef.current = pid;
            const pos = activePointersRef.current.get(pid);
            if (pos) {
              lastXRef.current = pos.x;
              lastYRef.current = pos.y;
            }
            break;
          }
        }
      } else if (count === 1) {
        moverId = holderId;
      }
      if (e.pointerId === moverId) {
        moveCursorDelta(e.clientX, e.clientY);
      }
      return;
    }

    if (dragArmIdRef.current === e.pointerId) {
      const moved = Math.hypot(
        e.clientX - dragArmStartPosRef.current.x,
        e.clientY - dragArmStartPosRef.current.y
      );
      if (moved > dragArmMaxMoveRef.current) dragArmMaxMoveRef.current = moved;
      if (moved > DRAG_HOLD_SLOP_PX) {
        const wasSecondary = dragArmSourceRef.current === 'secondary_click';
        cancelDragArm();
        if (wasSecondary && count === 2) {
          maxPointerCountRef.current = 2;
          initTwoFinger();
        }
      }
    }

    if (count === 1 && maxPointerCountRef.current === 1 && e.pointerId === primaryIdRef.current) {
      if (origin && origin.maxMoved > TAP_MAX_DIST_PX) {
        primaryHasMovedRef.current = true;
      }
      moveCursorDelta(e.clientX, e.clientY);
    } else if (count === 2) {
      if (dragArmSourceRef.current === 'secondary_click' && dragArmIdRef.current !== null) {
        if (e.pointerId === primaryIdRef.current) {
          moveCursorDelta(e.clientX, e.clientY);
        }
        return;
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

    if (remaining > 0) {
      // Exact drag holder finger lifted -> release drag immediately, keep remaining finger moving!
      if (isDraggingRef.current && e.pointerId === dragHolderIdRef.current) {
        endDrag();
        const firstEntry = activePointersRef.current.entries().next().value;
        if (firstEntry) {
          primaryIdRef.current = firstEntry[0];
          lastXRef.current = firstEntry[1].x;
          lastYRef.current = firstEntry[1].y;
          maxPointerCountRef.current = 1;
          primaryHasMovedRef.current = true;
        }
        return;
      }

      // Steering finger lifted while drag holder is still down -> keep drag locked
      if (isDraggingRef.current && e.pointerId !== dragHolderIdRef.current) {
        if (e.pointerId === primaryIdRef.current && dragHolderIdRef.current !== null) {
          primaryIdRef.current = dragHolderIdRef.current;
          const pos = activePointersRef.current.get(dragHolderIdRef.current);
          if (pos) {
            lastXRef.current = pos.x;
            lastYRef.current = pos.y;
          }
        }
        return;
      }

      // Secondary finger quick tap before hold completed -> Left Click!
      if (dragArmSourceRef.current === 'secondary_click' && e.pointerId === dragArmIdRef.current) {
        const elapsed = now - dragArmStartTimeRef.current;
        const moved = dragArmMaxMoveRef.current;
        cancelDragArm();
        if (elapsed < DRAG_HOLD_MS && moved <= DRAG_HOLD_SLOP_PX) {
          onTap();
          flashLabel('Left Click');
        }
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

      if (e.pointerId === dragArmIdRef.current) {
        cancelDragArm();
      }

      if (e.pointerId === primaryIdRef.current) {
        const firstEntry = activePointersRef.current.entries().next().value;
        if (firstEntry) {
          primaryIdRef.current = firstEntry[0];
          lastXRef.current = firstEntry[1].x;
          lastYRef.current = firstEntry[1].y;
        }
      }
      return;
    }

    // Last finger lifted
    const wasArmingAfterTap =
      dragArmSourceRef.current === 'after_tap' && dragArmIdRef.current === e.pointerId;
    const armElapsed = now - dragArmStartTimeRef.current;
    const armMoved = dragArmMaxMoveRef.current;
    cancelDragArm();

    if (isDraggingRef.current) {
      endDrag();
    } else {
      if (twoFingerModeRef.current === 'scroll') {
        startMomentum();
      }

      const elapsed = now - touchStartTimeRef.current;
      if (!gestureConsumedRef.current && twoFingerModeRef.current === 'undecided') {
        const allOrigins = Array.from(pointerOriginsRef.current.values());
        if (wasArmingAfterTap && armElapsed < DRAG_HOLD_MS && armMoved <= DRAG_HOLD_SLOP_PX) {
          onTap();
          flashLabel('Left Click');
          lastTapTimeRef.current = now;
          lastTapXRef.current = e.clientX;
          lastTapYRef.current = e.clientY;
        } else if (maxPointerCountRef.current === 2) {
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
    maxPointerCountRef.current = 0;
    primaryHasMovedRef.current = false;
    gestureConsumedRef.current = false;
    twoFingerModeRef.current = 'undecided';
    threeTriggeredRef.current = false;
    pointerOriginsRef.current.clear();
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
              Tap + hold circle to drag · 2-finger tap right-click · scroll &amp; zoom
            </span>
          </div>
        )
      )}
    </div>
  );
};
