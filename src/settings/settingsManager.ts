import { AppTheme, getThemeByName, ThemeName } from './appTheme';

export type ZoomMethod = 'cmd_keys' | 'ctrl_scroll';

const KEY_THEME = 'ghostboard_theme';
const KEY_TRACKPAD_LEFT = 'ghostboard_trackpad_on_left';
const KEY_BUILTIN_KB = 'ghostboard_use_builtin_keyboard';
const KEY_MAGIC_PAD = 'ghostboard_magic_pad_mode';
const KEY_NATURAL_SCROLL = 'ghostboard_natural_scroll';
const KEY_ZOOM_METHOD = 'ghostboard_zoom_method';
const KEY_THREE_FINGER = 'ghostboard_three_finger_gestures';
const KEY_SENSITIVITY = 'ghostboard_sensitivity';
const KEY_SHOW_MOUSE_BUTTONS = 'ghostboard_show_mouse_buttons';

function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export class SettingsManager {
  get themeName(): ThemeName {
    const stored = safeGet(KEY_THEME);
    return getThemeByName(stored ?? 'Midnight').name;
  }

  set themeName(value: ThemeName) {
    safeSet(KEY_THEME, value);
  }

  get trackpadOnLeft(): boolean {
    return safeGet(KEY_TRACKPAD_LEFT) === 'true';
  }

  set trackpadOnLeft(value: boolean) {
    safeSet(KEY_TRACKPAD_LEFT, value ? 'true' : 'false');
  }

  get useBuiltInKeyboard(): boolean {
    return safeGet(KEY_BUILTIN_KB) === 'true';
  }

  set useBuiltInKeyboard(value: boolean) {
    safeSet(KEY_BUILTIN_KB, value ? 'true' : 'false');
  }

  get magicPadMode(): boolean {
    const raw = safeGet(KEY_MAGIC_PAD);
    return raw === null ? true : raw === 'true';
  }

  set magicPadMode(value: boolean) {
    safeSet(KEY_MAGIC_PAD, value ? 'true' : 'false');
  }

  get naturalScroll(): boolean {
    const raw = safeGet(KEY_NATURAL_SCROLL);
    return raw === null ? true : raw === 'true';
  }

  set naturalScroll(value: boolean) {
    safeSet(KEY_NATURAL_SCROLL, value ? 'true' : 'false');
  }

  get zoomMethod(): ZoomMethod {
    const raw = safeGet(KEY_ZOOM_METHOD);
    return raw === 'ctrl_scroll' ? 'ctrl_scroll' : 'cmd_keys';
  }

  set zoomMethod(value: ZoomMethod) {
    safeSet(KEY_ZOOM_METHOD, value);
  }

  get threeFingerGestures(): boolean {
    const raw = safeGet(KEY_THREE_FINGER);
    return raw === null ? true : raw === 'true';
  }

  set threeFingerGestures(value: boolean) {
    safeSet(KEY_THREE_FINGER, value ? 'true' : 'false');
  }

  get sensitivity(): number {
    const raw = safeGet(KEY_SENSITIVITY);
    const parsed = raw ? parseFloat(raw) : 1.5;
    if (Number.isNaN(parsed)) return 1.5;
    return Math.max(0.5, Math.min(3.0, parsed));
  }

  set sensitivity(value: number) {
    safeSet(KEY_SENSITIVITY, value.toFixed(1));
  }

  get showMouseButtons(): boolean {
    const raw = safeGet(KEY_SHOW_MOUSE_BUTTONS);
    return raw === null ? true : raw === 'true';
  }

  set showMouseButtons(value: boolean) {
    safeSet(KEY_SHOW_MOUSE_BUTTONS, value ? 'true' : 'false');
  }

  get momentumScroll(): boolean {
    const raw = safeGet('ghostboard_momentum_scroll');
    return raw === null ? true : raw === 'true';
  }

  set momentumScroll(value: boolean) {
    safeSet('ghostboard_momentum_scroll', value ? 'true' : 'false');
  }

  get scrollSpeed(): number {
    const raw = safeGet('ghostboard_scroll_speed');
    const parsed = raw ? parseFloat(raw) : 1.0;
    if (Number.isNaN(parsed)) return 1.0;
    return Math.max(0.5, Math.min(2.5, parsed));
  }

  set scrollSpeed(value: number) {
    safeSet('ghostboard_scroll_speed', value.toFixed(1));
  }

  get currentTheme(): AppTheme {
    return getThemeByName(this.themeName);
  }
}

export const settingsManager = new SettingsManager();
