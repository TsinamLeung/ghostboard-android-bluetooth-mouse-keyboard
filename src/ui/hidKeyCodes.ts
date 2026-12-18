export const HidKeyCodes = {
  KEY_A: 0x04,
  KEY_B: 0x05,
  KEY_C: 0x06,
  KEY_D: 0x07,
  KEY_E: 0x08,
  KEY_F: 0x09,
  KEY_G: 0x0a,
  KEY_H: 0x0b,
  KEY_I: 0x0c,
  KEY_J: 0x0d,
  KEY_K: 0x0e,
  KEY_L: 0x0f,
  KEY_M: 0x10,
  KEY_N: 0x11,
  KEY_O: 0x12,
  KEY_P: 0x13,
  KEY_Q: 0x14,
  KEY_R: 0x15,
  KEY_S: 0x16,
  KEY_T: 0x17,
  KEY_U: 0x18,
  KEY_V: 0x19,
  KEY_W: 0x1a,
  KEY_X: 0x1b,
  KEY_Y: 0x1c,
  KEY_Z: 0x1d,
  KEY_1: 0x1e,
  KEY_2: 0x1f,
  KEY_3: 0x20,
  KEY_4: 0x21,
  KEY_5: 0x22,
  KEY_6: 0x23,
  KEY_7: 0x24,
  KEY_8: 0x25,
  KEY_9: 0x26,
  KEY_0: 0x27,
  KEY_ENTER: 0x28,
  KEY_ESCAPE: 0x29,
  KEY_BACKSPACE: 0x2a,
  KEY_TAB: 0x2b,
  KEY_SPACE: 0x2c,
  KEY_MINUS: 0x2d,
  KEY_EQUAL: 0x2e,
  KEY_LEFT_BRACKET: 0x2f,
  KEY_RIGHT_BRACKET: 0x30,
  KEY_SEMICOLON: 0x33,
  KEY_APOSTROPHE: 0x34,
  KEY_GRAVE: 0x35,
  KEY_COMMA: 0x36,
  KEY_PERIOD: 0x37,
  KEY_SLASH: 0x38,
  KEY_DELETE: 0x4c,
  KEY_RIGHT: 0x4f,
  KEY_LEFT: 0x50,
  KEY_DOWN: 0x51,
  KEY_UP: 0x52,

  // Modifiers (bit flags)
  MOD_LCTRL: 0x01,
  MOD_LSHIFT: 0x02,
  MOD_LALT: 0x04,
  MOD_LGUI: 0x08, // Windows/Super key
} as const;

export interface HidKeyEvent {
  modifier: number;
  keyCode: number;
}

const charMap = new Map<string, HidKeyEvent>();

// Lowercase letters
for (let i = 0; i < 26; i++) {
  charMap.set(String.fromCharCode(97 + i), { modifier: 0, keyCode: HidKeyCodes.KEY_A + i });
}
// Uppercase letters
for (let i = 0; i < 26; i++) {
  charMap.set(String.fromCharCode(65 + i), {
    modifier: HidKeyCodes.MOD_LSHIFT,
    keyCode: HidKeyCodes.KEY_A + i,
  });
}

// Numbers
charMap.set('1', { modifier: 0, keyCode: HidKeyCodes.KEY_1 });
charMap.set('2', { modifier: 0, keyCode: HidKeyCodes.KEY_2 });
charMap.set('3', { modifier: 0, keyCode: HidKeyCodes.KEY_3 });
charMap.set('4', { modifier: 0, keyCode: HidKeyCodes.KEY_4 });
charMap.set('5', { modifier: 0, keyCode: HidKeyCodes.KEY_5 });
charMap.set('6', { modifier: 0, keyCode: HidKeyCodes.KEY_6 });
charMap.set('7', { modifier: 0, keyCode: HidKeyCodes.KEY_7 });
charMap.set('8', { modifier: 0, keyCode: HidKeyCodes.KEY_8 });
charMap.set('9', { modifier: 0, keyCode: HidKeyCodes.KEY_9 });
charMap.set('0', { modifier: 0, keyCode: HidKeyCodes.KEY_0 });

// Shifted number symbols
charMap.set('!', { modifier: HidKeyCodes.MOD_LSHIFT, keyCode: HidKeyCodes.KEY_1 });
charMap.set('@', { modifier: HidKeyCodes.MOD_LSHIFT, keyCode: HidKeyCodes.KEY_2 });
charMap.set('#', { modifier: HidKeyCodes.MOD_LSHIFT, keyCode: HidKeyCodes.KEY_3 });
charMap.set('$', { modifier: HidKeyCodes.MOD_LSHIFT, keyCode: HidKeyCodes.KEY_4 });
charMap.set('%', { modifier: HidKeyCodes.MOD_LSHIFT, keyCode: HidKeyCodes.KEY_5 });
charMap.set('^', { modifier: HidKeyCodes.MOD_LSHIFT, keyCode: HidKeyCodes.KEY_6 });
charMap.set('&', { modifier: HidKeyCodes.MOD_LSHIFT, keyCode: HidKeyCodes.KEY_7 });
charMap.set('*', { modifier: HidKeyCodes.MOD_LSHIFT, keyCode: HidKeyCodes.KEY_8 });
charMap.set('(', { modifier: HidKeyCodes.MOD_LSHIFT, keyCode: HidKeyCodes.KEY_9 });
charMap.set(')', { modifier: HidKeyCodes.MOD_LSHIFT, keyCode: HidKeyCodes.KEY_0 });

// Punctuation (unshifted)
charMap.set('-', { modifier: 0, keyCode: HidKeyCodes.KEY_MINUS });
charMap.set('=', { modifier: 0, keyCode: HidKeyCodes.KEY_EQUAL });
charMap.set('[', { modifier: 0, keyCode: HidKeyCodes.KEY_LEFT_BRACKET });
charMap.set(']', { modifier: 0, keyCode: HidKeyCodes.KEY_RIGHT_BRACKET });
charMap.set(';', { modifier: 0, keyCode: HidKeyCodes.KEY_SEMICOLON });
charMap.set("'", { modifier: 0, keyCode: HidKeyCodes.KEY_APOSTROPHE });
charMap.set('`', { modifier: 0, keyCode: HidKeyCodes.KEY_GRAVE });
charMap.set(',', { modifier: 0, keyCode: HidKeyCodes.KEY_COMMA });
charMap.set('.', { modifier: 0, keyCode: HidKeyCodes.KEY_PERIOD });
charMap.set('/', { modifier: 0, keyCode: HidKeyCodes.KEY_SLASH });

// Punctuation (shifted)
charMap.set('_', { modifier: HidKeyCodes.MOD_LSHIFT, keyCode: HidKeyCodes.KEY_MINUS });
charMap.set('+', { modifier: HidKeyCodes.MOD_LSHIFT, keyCode: HidKeyCodes.KEY_EQUAL });
charMap.set('{', { modifier: HidKeyCodes.MOD_LSHIFT, keyCode: HidKeyCodes.KEY_LEFT_BRACKET });
charMap.set('}', { modifier: HidKeyCodes.MOD_LSHIFT, keyCode: HidKeyCodes.KEY_RIGHT_BRACKET });
charMap.set(':', { modifier: HidKeyCodes.MOD_LSHIFT, keyCode: HidKeyCodes.KEY_SEMICOLON });
charMap.set('"', { modifier: HidKeyCodes.MOD_LSHIFT, keyCode: HidKeyCodes.KEY_APOSTROPHE });
charMap.set('~', { modifier: HidKeyCodes.MOD_LSHIFT, keyCode: HidKeyCodes.KEY_GRAVE });
charMap.set('<', { modifier: HidKeyCodes.MOD_LSHIFT, keyCode: HidKeyCodes.KEY_COMMA });
charMap.set('>', { modifier: HidKeyCodes.MOD_LSHIFT, keyCode: HidKeyCodes.KEY_PERIOD });
charMap.set('?', { modifier: HidKeyCodes.MOD_LSHIFT, keyCode: HidKeyCodes.KEY_SLASH });

// Whitespace
charMap.set(' ', { modifier: 0, keyCode: HidKeyCodes.KEY_SPACE });
charMap.set('\t', { modifier: 0, keyCode: HidKeyCodes.KEY_TAB });
charMap.set('\n', { modifier: 0, keyCode: HidKeyCodes.KEY_ENTER });

export function mapCharToHid(c: string): HidKeyEvent | null {
  return charMap.get(c) ?? null;
}
