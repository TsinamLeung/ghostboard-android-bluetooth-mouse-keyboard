import React, { useEffect, useRef, useState } from 'react';

export interface ClickpadButtonBarProps {
  sensitivity: number;
  onMove: (dx: number, dy: number) => void;
  onClick: (button: 1 | 2) => void;
  onButtonChange: (button: 1 | 2, pressed: boolean) => void;
}

const HOLD_THRESHOLD_MS = 110;
const MOVE_SLOP_PX = 10;

interface ButtonGestureState {
  pointerId: number | null;
  button: 1 | 2;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  accumX: number;
  accumY: number;
  mode: 'pending' | 'move' | 'hold';
  holdTimer: number | null;
}

function createInitialState(button: 1 | 2): ButtonGestureState {
  return {
    pointerId: null,
    button,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    accumX: 0,
    accumY: 0,
    mode: 'pending',
    holdTimer: null,
  };
}

export const ClickpadButtonBar: React.FC<ClickpadButtonBarProps> = ({
  sensitivity,
  onMove,
  onClick,
  onButtonChange,
}) => {
  const [leftPressed, setLeftPressed] = useState(false);
  const [rightPressed, setRightPressed] = useState(false);

  const leftStateRef = useRef<ButtonGestureState>(createInitialState(1));
  const rightStateRef = useRef<ButtonGestureState>(createInitialState(2));

  useEffect(() => {
    return () => {
      for (const stateRef of [leftStateRef, rightStateRef]) {
        const s = stateRef.current;
        if (s.holdTimer !== null) {
          window.clearTimeout(s.holdTimer);
          s.holdTimer = null;
        }
        if (s.mode === 'hold') {
          onButtonChange(s.button, false);
        }
      }
    };
  }, [onButtonChange]);

  const setPressedVisual = (button: 1 | 2, pressed: boolean) => {
    if (button === 1) setLeftPressed(pressed);
    else setRightPressed(pressed);
  };

  const handlePointerDown = (
    stateRef: React.MutableRefObject<ButtonGestureState>,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    e.preventDefault();
    const s = stateRef.current;
    if (s.pointerId !== null) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    s.pointerId = e.pointerId;
    s.startX = e.clientX;
    s.startY = e.clientY;
    s.lastX = e.clientX;
    s.lastY = e.clientY;
    s.accumX = 0;
    s.accumY = 0;
    s.mode = 'pending';

    setPressedVisual(s.button, true);

    if (s.holdTimer !== null) {
      window.clearTimeout(s.holdTimer);
    }
    s.holdTimer = window.setTimeout(() => {
      s.holdTimer = null;
      if (s.pointerId !== null && s.mode === 'pending') {
        s.mode = 'hold';
        onButtonChange(s.button, true);
      }
    }, HOLD_THRESHOLD_MS);
  };

  const handlePointerMove = (
    stateRef: React.MutableRefObject<ButtonGestureState>,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    const s = stateRef.current;
    if (s.pointerId !== e.pointerId) return;
    e.preventDefault();

    const rawDx = e.clientX - s.lastX;
    const rawDy = e.clientY - s.lastY;
    s.lastX = e.clientX;
    s.lastY = e.clientY;

    if (s.mode === 'pending') {
      const dist = Math.hypot(e.clientX - s.startX, e.clientY - s.startY);
      if (dist >= MOVE_SLOP_PX) {
        // Immediate slide: treat bottom button strip as a seamless trackpad extension
        if (s.holdTimer !== null) {
          window.clearTimeout(s.holdTimer);
          s.holdTimer = null;
        }
        s.mode = 'move';
        setPressedVisual(s.button, false);
      }
    }

    if (s.mode === 'move' || s.mode === 'hold') {
      s.accumX += rawDx * sensitivity;
      s.accumY += rawDy * sensitivity;
      const dx = Math.trunc(s.accumX);
      const dy = Math.trunc(s.accumY);
      if (dx !== 0 || dy !== 0) {
        s.accumX -= dx;
        s.accumY -= dy;
        onMove(dx, dy);
      }
    }
  };

  const handlePointerUpOrCancel = (
    stateRef: React.MutableRefObject<ButtonGestureState>,
    e: React.PointerEvent<HTMLButtonElement>,
    cancelled: boolean
  ) => {
    const s = stateRef.current;
    if (s.pointerId !== e.pointerId) return;
    e.preventDefault();

    if (s.holdTimer !== null) {
      window.clearTimeout(s.holdTimer);
      s.holdTimer = null;
    }

    if (s.mode === 'hold') {
      onButtonChange(s.button, false);
    } else if (s.mode === 'pending' && !cancelled) {
      onClick(s.button);
    }

    s.pointerId = null;
    s.mode = 'pending';
    setPressedVisual(s.button, false);
  };

  return (
    <div className="absolute bottom-0 left-0 right-0 h-[44px] flex flex-row rounded-b-[12px] overflow-hidden">
      <button
        type="button"
        aria-label="Left click and trackpad zone"
        onPointerDown={(e) => handlePointerDown(leftStateRef, e)}
        onPointerMove={(e) => handlePointerMove(leftStateRef, e)}
        onPointerUp={(e) => handlePointerUpOrCancel(leftStateRef, e, false)}
        onPointerCancel={(e) => handlePointerUpOrCancel(leftStateRef, e, true)}
        onContextMenu={(e) => e.preventDefault()}
        className={`flex-1 h-full mr-[1px] border-0 cursor-pointer touch-none select-none transition-colors ${
          leftPressed ? 'bg-[var(--gb-key-pressed)]' : 'bg-[var(--gb-key-bg)]'
        }`}
      />
      <button
        type="button"
        aria-label="Right click and trackpad zone"
        onPointerDown={(e) => handlePointerDown(rightStateRef, e)}
        onPointerMove={(e) => handlePointerMove(rightStateRef, e)}
        onPointerUp={(e) => handlePointerUpOrCancel(rightStateRef, e, false)}
        onPointerCancel={(e) => handlePointerUpOrCancel(rightStateRef, e, true)}
        onContextMenu={(e) => e.preventDefault()}
        className={`flex-1 h-full ml-[1px] border-0 cursor-pointer touch-none select-none transition-colors ${
          rightPressed ? 'bg-[var(--gb-key-pressed)]' : 'bg-[var(--gb-key-bg)]'
        }`}
      />
    </div>
  );
};
