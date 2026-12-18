import React, { useRef, useState } from 'react';
import { HidKeyCodes } from './hidKeyCodes';

interface KeyDef {
  id: string;
  label: string;
  shiftLabel: string;
  keyCode: number;
  widthClass: string;
  isModifier?: boolean;
  isToggle?: boolean;
}

const ROWS: KeyDef[][] = [
  // Row 1: numbers
  [
    { id: 'r1-grave', label: '`', shiftLabel: '~', keyCode: HidKeyCodes.KEY_GRAVE, widthClass: 'flex-[1_1_0%]' },
    { id: 'r1-1', label: '1', shiftLabel: '!', keyCode: HidKeyCodes.KEY_1, widthClass: 'flex-[1_1_0%]' },
    { id: 'r1-2', label: '2', shiftLabel: '@', keyCode: HidKeyCodes.KEY_2, widthClass: 'flex-[1_1_0%]' },
    { id: 'r1-3', label: '3', shiftLabel: '#', keyCode: HidKeyCodes.KEY_3, widthClass: 'flex-[1_1_0%]' },
    { id: 'r1-4', label: '4', shiftLabel: '$', keyCode: HidKeyCodes.KEY_4, widthClass: 'flex-[1_1_0%]' },
    { id: 'r1-5', label: '5', shiftLabel: '%', keyCode: HidKeyCodes.KEY_5, widthClass: 'flex-[1_1_0%]' },
    { id: 'r1-6', label: '6', shiftLabel: '^', keyCode: HidKeyCodes.KEY_6, widthClass: 'flex-[1_1_0%]' },
    { id: 'r1-7', label: '7', shiftLabel: '&', keyCode: HidKeyCodes.KEY_7, widthClass: 'flex-[1_1_0%]' },
    { id: 'r1-8', label: '8', shiftLabel: '*', keyCode: HidKeyCodes.KEY_8, widthClass: 'flex-[1_1_0%]' },
    { id: 'r1-9', label: '9', shiftLabel: '(', keyCode: HidKeyCodes.KEY_9, widthClass: 'flex-[1_1_0%]' },
    { id: 'r1-0', label: '0', shiftLabel: ')', keyCode: HidKeyCodes.KEY_0, widthClass: 'flex-[1_1_0%]' },
    { id: 'r1-minus', label: '-', shiftLabel: '_', keyCode: HidKeyCodes.KEY_MINUS, widthClass: 'flex-[1_1_0%]' },
    { id: 'r1-bksp', label: 'Bksp', shiftLabel: 'Bksp', keyCode: HidKeyCodes.KEY_BACKSPACE, widthClass: 'flex-[1.3_1_0%]' },
  ],
  // Row 2: QWERTY top
  [
    { id: 'r2-tab', label: 'Tab', shiftLabel: 'Tab', keyCode: HidKeyCodes.KEY_TAB, widthClass: 'flex-[1.3_1_0%]' },
    { id: 'r2-q', label: 'q', shiftLabel: 'Q', keyCode: HidKeyCodes.KEY_Q, widthClass: 'flex-[1_1_0%]' },
    { id: 'r2-w', label: 'w', shiftLabel: 'W', keyCode: HidKeyCodes.KEY_W, widthClass: 'flex-[1_1_0%]' },
    { id: 'r2-e', label: 'e', shiftLabel: 'E', keyCode: HidKeyCodes.KEY_E, widthClass: 'flex-[1_1_0%]' },
    { id: 'r2-r', label: 'r', shiftLabel: 'R', keyCode: HidKeyCodes.KEY_R, widthClass: 'flex-[1_1_0%]' },
    { id: 'r2-t', label: 't', shiftLabel: 'T', keyCode: HidKeyCodes.KEY_T, widthClass: 'flex-[1_1_0%]' },
    { id: 'r2-y', label: 'y', shiftLabel: 'Y', keyCode: HidKeyCodes.KEY_Y, widthClass: 'flex-[1_1_0%]' },
    { id: 'r2-u', label: 'u', shiftLabel: 'U', keyCode: HidKeyCodes.KEY_U, widthClass: 'flex-[1_1_0%]' },
    { id: 'r2-i', label: 'i', shiftLabel: 'I', keyCode: HidKeyCodes.KEY_I, widthClass: 'flex-[1_1_0%]' },
    { id: 'r2-o', label: 'o', shiftLabel: 'O', keyCode: HidKeyCodes.KEY_O, widthClass: 'flex-[1_1_0%]' },
    { id: 'r2-p', label: 'p', shiftLabel: 'P', keyCode: HidKeyCodes.KEY_P, widthClass: 'flex-[1_1_0%]' },
    { id: 'r2-lb', label: '[', shiftLabel: '{', keyCode: HidKeyCodes.KEY_LEFT_BRACKET, widthClass: 'flex-[1_1_0%]' },
    { id: 'r2-rb', label: ']', shiftLabel: '}', keyCode: HidKeyCodes.KEY_RIGHT_BRACKET, widthClass: 'flex-[1_1_0%]' },
  ],
  // Row 3: ASDF middle
  [
    { id: 'r3-esc', label: 'Esc', shiftLabel: 'Esc', keyCode: HidKeyCodes.KEY_ESCAPE, widthClass: 'flex-[1.3_1_0%]' },
    { id: 'r3-a', label: 'a', shiftLabel: 'A', keyCode: HidKeyCodes.KEY_A, widthClass: 'flex-[1_1_0%]' },
    { id: 'r3-s', label: 's', shiftLabel: 'S', keyCode: HidKeyCodes.KEY_S, widthClass: 'flex-[1_1_0%]' },
    { id: 'r3-d', label: 'd', shiftLabel: 'D', keyCode: HidKeyCodes.KEY_D, widthClass: 'flex-[1_1_0%]' },
    { id: 'r3-f', label: 'f', shiftLabel: 'F', keyCode: HidKeyCodes.KEY_F, widthClass: 'flex-[1_1_0%]' },
    { id: 'r3-g', label: 'g', shiftLabel: 'G', keyCode: HidKeyCodes.KEY_G, widthClass: 'flex-[1_1_0%]' },
    { id: 'r3-h', label: 'h', shiftLabel: 'H', keyCode: HidKeyCodes.KEY_H, widthClass: 'flex-[1_1_0%]' },
    { id: 'r3-j', label: 'j', shiftLabel: 'J', keyCode: HidKeyCodes.KEY_J, widthClass: 'flex-[1_1_0%]' },
    { id: 'r3-k', label: 'k', shiftLabel: 'K', keyCode: HidKeyCodes.KEY_K, widthClass: 'flex-[1_1_0%]' },
    { id: 'r3-l', label: 'l', shiftLabel: 'L', keyCode: HidKeyCodes.KEY_L, widthClass: 'flex-[1_1_0%]' },
    { id: 'r3-semi', label: ';', shiftLabel: ':', keyCode: HidKeyCodes.KEY_SEMICOLON, widthClass: 'flex-[1_1_0%]' },
    { id: 'r3-apos', label: "'", shiftLabel: '"', keyCode: HidKeyCodes.KEY_APOSTROPHE, widthClass: 'flex-[1_1_0%]' },
    { id: 'r3-enter', label: 'Enter', shiftLabel: 'Enter', keyCode: HidKeyCodes.KEY_ENTER, widthClass: 'flex-[1.3_1_0%]' },
  ],
  // Row 4: ZXCV bottom
  [
    {
      id: 'r4-shift',
      label: 'Shift',
      shiftLabel: 'Shift',
      keyCode: 0,
      isModifier: true,
      isToggle: true,
      widthClass: 'flex-[1.8_1_0%]',
    },
    { id: 'r4-z', label: 'z', shiftLabel: 'Z', keyCode: HidKeyCodes.KEY_Z, widthClass: 'flex-[1_1_0%]' },
    { id: 'r4-x', label: 'x', shiftLabel: 'X', keyCode: HidKeyCodes.KEY_X, widthClass: 'flex-[1_1_0%]' },
    { id: 'r4-c', label: 'c', shiftLabel: 'C', keyCode: HidKeyCodes.KEY_C, widthClass: 'flex-[1_1_0%]' },
    { id: 'r4-v', label: 'v', shiftLabel: 'V', keyCode: HidKeyCodes.KEY_V, widthClass: 'flex-[1_1_0%]' },
    { id: 'r4-b', label: 'b', shiftLabel: 'B', keyCode: HidKeyCodes.KEY_B, widthClass: 'flex-[1_1_0%]' },
    { id: 'r4-n', label: 'n', shiftLabel: 'N', keyCode: HidKeyCodes.KEY_N, widthClass: 'flex-[1_1_0%]' },
    { id: 'r4-m', label: 'm', shiftLabel: 'M', keyCode: HidKeyCodes.KEY_M, widthClass: 'flex-[1_1_0%]' },
    { id: 'r4-comma', label: ',', shiftLabel: '<', keyCode: HidKeyCodes.KEY_COMMA, widthClass: 'flex-[1_1_0%]' },
    { id: 'r4-dot', label: '.', shiftLabel: '>', keyCode: HidKeyCodes.KEY_PERIOD, widthClass: 'flex-[1_1_0%]' },
    { id: 'r4-slash', label: '/', shiftLabel: '?', keyCode: HidKeyCodes.KEY_SLASH, widthClass: 'flex-[1_1_0%]' },
    { id: 'r4-del', label: 'Del', shiftLabel: 'Del', keyCode: HidKeyCodes.KEY_DELETE, widthClass: 'flex-[1.5_1_0%]' },
  ],
  // Row 5: modifiers and space
  [
    {
      id: 'r5-ctrl',
      label: 'Ctrl',
      shiftLabel: 'Ctrl',
      keyCode: 0,
      isModifier: true,
      isToggle: true,
      widthClass: 'flex-[1.5_1_0%]',
    },
    {
      id: 'r5-win',
      label: 'Win',
      shiftLabel: 'Win',
      keyCode: 0,
      isModifier: true,
      isToggle: true,
      widthClass: 'flex-[1.2_1_0%]',
    },
    {
      id: 'r5-alt',
      label: 'Alt',
      shiftLabel: 'Alt',
      keyCode: 0,
      isModifier: true,
      isToggle: true,
      widthClass: 'flex-[1.2_1_0%]',
    },
    { id: 'r5-space', label: 'Space', shiftLabel: 'Space', keyCode: HidKeyCodes.KEY_SPACE, widthClass: 'flex-[4_1_0%]' },
    { id: 'r5-left', label: '←', shiftLabel: '←', keyCode: HidKeyCodes.KEY_LEFT, widthClass: 'flex-[1_1_0%]' },
    { id: 'r5-down', label: '↓', shiftLabel: '↓', keyCode: HidKeyCodes.KEY_DOWN, widthClass: 'flex-[1_1_0%]' },
    { id: 'r5-up', label: '↑', shiftLabel: '↑', keyCode: HidKeyCodes.KEY_UP, widthClass: 'flex-[1_1_0%]' },
    { id: 'r5-right', label: '→', shiftLabel: '→', keyCode: HidKeyCodes.KEY_RIGHT, widthClass: 'flex-[1_1_0%]' },
  ],
];

export interface CompactKeyboardViewProps {
  onKeyPress: (modifier: number, keyCode: number) => void;
  className?: string;
}

export const CompactKeyboardView: React.FC<CompactKeyboardViewProps> = ({
  onKeyPress,
  className = '',
}) => {
  const [shiftActive, setShiftActive] = useState(false);
  const [ctrlActive, setCtrlActive] = useState(false);
  const [altActive, setAltActive] = useState(false);
  const [winActive, setWinActive] = useState(false);
  const [pressedKeyId, setPressedKeyId] = useState<string | null>(null);

  const modifierUsedWithKeyRef = useRef(false);

  const isModifierActive = (label: string): boolean => {
    switch (label) {
      case 'Shift':
        return shiftActive;
      case 'Ctrl':
        return ctrlActive;
      case 'Alt':
        return altActive;
      case 'Win':
        return winActive;
      default:
        return false;
    }
  };

  const getActiveModifiers = (): number => {
    let mod = 0;
    if (shiftActive) mod |= HidKeyCodes.MOD_LSHIFT;
    if (ctrlActive) mod |= HidKeyCodes.MOD_LCTRL;
    if (altActive) mod |= HidKeyCodes.MOD_LALT;
    if (winActive) mod |= HidKeyCodes.MOD_LGUI;
    return mod;
  };

  const handlePointerDown = (key: KeyDef, e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setPressedKeyId(key.id);

    if (key.isToggle) {
      const wasActive = isModifierActive(key.label);
      switch (key.label) {
        case 'Shift':
          setShiftActive(!shiftActive);
          break;
        case 'Ctrl':
          setCtrlActive(!ctrlActive);
          break;
        case 'Alt':
          setAltActive(!altActive);
          break;
        case 'Win':
          setWinActive(!winActive);
          break;
      }

      if (!wasActive) {
        modifierUsedWithKeyRef.current = false;
      } else if (!modifierUsedWithKeyRef.current) {
        // Standalone modifier tap (e.g. Win alone opens Start menu)
        let modBit = 0;
        if (key.label === 'Shift') modBit = HidKeyCodes.MOD_LSHIFT;
        else if (key.label === 'Ctrl') modBit = HidKeyCodes.MOD_LCTRL;
        else if (key.label === 'Alt') modBit = HidKeyCodes.MOD_LALT;
        else if (key.label === 'Win') modBit = HidKeyCodes.MOD_LGUI;
        if (modBit !== 0) {
          onKeyPress(modBit, 0);
        }
      }
    }
  };

  const handlePointerUp = (key: KeyDef, e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (pressedKeyId !== key.id) return;
    setPressedKeyId(null);

    if (!key.isModifier) {
      modifierUsedWithKeyRef.current = true;
      const mod = getActiveModifiers();
      onKeyPress(mod, key.keyCode);

      // Auto-release one-shot modifiers after key press
      if (shiftActive) setShiftActive(false);
      if (ctrlActive) setCtrlActive(false);
      if (altActive) setAltActive(false);
      if (winActive) setWinActive(false);
    }
  };

  const handlePointerCancel = (keyId: string) => {
    if (pressedKeyId === keyId) {
      setPressedKeyId(null);
    }
  };

  return (
    <div
      className={`flex flex-col h-full w-full touch-none select-none ${className}`}
      role="group"
      aria-label="Compact Keyboard"
    >
      {ROWS.map((row, rowIdx) => (
        <div key={rowIdx} className="flex flex-1 min-h-0 w-full">
          {row.map((key) => {
            const isPressed = pressedKeyId === key.id;
            const isActiveMod = Boolean(key.isToggle && isModifierActive(key.label));
            const label = shiftActive && !key.isModifier ? key.shiftLabel : key.label;
            const bgClass = isPressed
              ? 'bg-[var(--gb-key-pressed)]'
              : isActiveMod
              ? 'bg-[var(--gb-accent)]'
              : 'bg-[var(--gb-key-bg)]';

            return (
              <div key={key.id} className={`${key.widthClass} p-[2px] min-w-0 flex`}>
                <button
                  type="button"
                  onPointerDown={(e) => handlePointerDown(key, e)}
                  onPointerUp={(e) => handlePointerUp(key, e)}
                  onPointerLeave={() => handlePointerCancel(key.id)}
                  onPointerCancel={() => handlePointerCancel(key.id)}
                  className={`w-full h-full rounded-[4px] ${bgClass} text-[var(--gb-key-text)] flex items-center justify-center overflow-hidden text-ellipsis whitespace-nowrap cursor-pointer border-0 outline-none text-[clamp(11px,2.2vw,20px)] leading-none active:outline-none`}
                >
                  {label}
                </button>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
};
