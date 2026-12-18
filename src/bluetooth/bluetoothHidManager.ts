import { HidKeyCodes } from '../ui/hidKeyCodes';
import { ZoomMethod } from '../settings/settingsManager';

export interface PairedBluetoothDevice {
  name: string;
  address: string;
}

export type ThreeFingerDirection = 'up' | 'down' | 'left' | 'right';

export interface ConnectionListener {
  onConnected: (device: PairedBluetoothDevice) => void;
  onDisconnected: () => void;
  onAppRegistered: () => void;
  onError: (message: string) => void;
  onStatusUpdate: (message: string) => void;
}

const MOUSE_REPORT_INTERVAL_MS = 8; // ~125Hz max report rate
const IDLE_THRESHOLD_MS = 2000; // BT enters sniff after ~2s
const PREF_LAST_DEVICE = 'ghostboard_last_device_address';

// Standard USB HID combo descriptor (Keyboard ID 1 + Mouse ID 2) ported from BluetoothHidManager.kt
export const HID_REPORT_DESCRIPTOR = new Uint8Array([
  // --- Keyboard ---
  0x05, 0x01, 0x09, 0x06, 0xa1, 0x01, 0x85, 0x01,
  0x05, 0x07, 0x19, 0xe0, 0x29, 0xe7, 0x15, 0x00,
  0x25, 0x01, 0x75, 0x01, 0x95, 0x08, 0x81, 0x02,
  0x75, 0x08, 0x95, 0x01, 0x81, 0x01, 0x75, 0x08,
  0x95, 0x06, 0x15, 0x00, 0x25, 0x65, 0x05, 0x07,
  0x19, 0x00, 0x29, 0x65, 0x81, 0x00, 0xc0,
  // --- Mouse ---
  0x05, 0x01, 0x09, 0x02, 0xa1, 0x01, 0x85, 0x02,
  0x09, 0x01, 0xa1, 0x00, 0x05, 0x09, 0x19, 0x01,
  0x29, 0x03, 0x15, 0x00, 0x25, 0x01, 0x75, 0x01,
  0x95, 0x03, 0x81, 0x02, 0x75, 0x05, 0x95, 0x01,
  0x81, 0x01, 0x05, 0x01, 0x09, 0x30, 0x09, 0x31,
  0x15, 0x81, 0x25, 0x7f, 0x75, 0x08, 0x95, 0x02,
  0x81, 0x06, 0x09, 0x38, 0x15, 0x81, 0x25, 0x7f,
  0x75, 0x08, 0x95, 0x01, 0x81, 0x06, 0xc0, 0xc0,
]);

const DEFAULT_PAIRED_DEVICES: PairedBluetoothDevice[] = [
  { name: 'MacBook Pro', address: 'A4:5E:60:C1:82:10' },
  { name: 'Desktop-PC', address: 'D8:3A:DD:4F:19:02' },
  { name: 'LivingRoom-HTPC', address: '7C:2A:31:90:5B:44' },
];

function safeGetItem(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore restricted storage
  }
}

function clampByte(value: number): number {
  const clamped = Math.max(-127, Math.min(127, Math.trunc(value)));
  return clamped & 0xff;
}

export class BluetoothHidManager {
  private static instance: BluetoothHidManager | null = null;

  static getInstance(): BluetoothHidManager {
    if (!BluetoothHidManager.instance) {
      BluetoothHidManager.instance = new BluetoothHidManager();
    }
    return BluetoothHidManager.instance;
  }

  private connectedDevice: PairedBluetoothDevice | null = null;
  private listener: ConnectionListener | null = null;
  private appRegistered = false;
  private currentButtons = 0;
  private accumDx = 0;
  private accumDy = 0;
  private mouseFlushTimer: number | null = null;
  private lastSendTimeMs = 0;
  private connectTimer: number | null = null;
  private readonly devices: PairedBluetoothDevice[] = [...DEFAULT_PAIRED_DEVICES];

  get isConnected(): boolean {
    return this.connectedDevice !== null;
  }

  get activeDevice(): PairedBluetoothDevice | null {
    return this.connectedDevice;
  }

  get pairedDevices(): PairedBluetoothDevice[] {
    return [...this.devices];
  }

  setListener(listener: ConnectionListener | null): void {
    this.listener = listener;
    if (!listener) return;
    if (this.appRegistered && this.connectedDevice) {
      listener.onConnected(this.connectedDevice);
    } else if (this.appRegistered) {
      listener.onAppRegistered();
    }
  }

  init(): boolean {
    if (this.appRegistered) {
      if (this.connectedDevice) {
        this.listener?.onConnected(this.connectedDevice);
      } else {
        this.listener?.onAppRegistered();
        this.autoReconnectLastDevice();
      }
      return true;
    }

    this.appRegistered = true;
    this.listener?.onAppRegistered();
    this.autoReconnectLastDevice();
    return true;
  }

  connectToDevice(device: PairedBluetoothDevice): void {
    if (this.connectTimer !== null) {
      window.clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }

    if (this.connectedDevice?.address === device.address) {
      this.listener?.onConnected(device);
      return;
    }

    this.listener?.onStatusUpdate(`Connecting to ${device.name}...`);
    this.connectTimer = window.setTimeout(() => {
      this.connectTimer = null;
      this.connectedDevice = device;
      this.currentButtons = 0;
      this.lastSendTimeMs = Date.now();
      safeSetItem(PREF_LAST_DEVICE, device.address);
      this.listener?.onConnected(device);
    }, 450);
  }

  makeDiscoverable(): void {
    this.listener?.onStatusUpdate('Discoverable — connect from your PC / Mac');
  }

  disconnect(): void {
    if (this.connectTimer !== null) {
      window.clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
    this.connectedDevice = null;
    this.currentButtons = 0;
    this.accumDx = 0;
    this.accumDy = 0;
    if (this.mouseFlushTimer !== null) {
      window.clearTimeout(this.mouseFlushTimer);
      this.mouseFlushTimer = null;
    }
    this.listener?.onDisconnected();
  }

  private autoReconnectLastDevice(): void {
    const lastAddr = safeGetItem(PREF_LAST_DEVICE);
    if (!lastAddr) return;
    const device = this.devices.find((d) => d.address === lastAddr);
    if (!device) return;
    this.connectToDevice(device);
  }

  private dispatchReport(_reportId: number, _report: Uint8Array): void {
    this.lastSendTimeMs = Date.now();
  }

  private wakeIfIdle(): void {
    const now = Date.now();
    if (now - this.lastSendTimeMs > IDLE_THRESHOLD_MS) {
      if (!this.connectedDevice) return;
      this.dispatchReport(2, new Uint8Array([this.currentButtons & 0xff, 0, 0, 0]));
    }
    this.lastSendTimeMs = now;
  }

  // --- Mouse input ---

  sendMouseMove(dx: number, dy: number): void {
    if (!this.connectedDevice) return;
    this.accumDx += dx;
    this.accumDy += dy;
    this.scheduleMouseSend();
  }

  private scheduleMouseSend(): void {
    if (this.mouseFlushTimer !== null) return;
    this.mouseFlushTimer = window.setTimeout(() => {
      this.mouseFlushTimer = null;
      const dx = this.accumDx;
      const dy = this.accumDy;
      this.accumDx = 0;
      this.accumDy = 0;
      if (dx !== 0 || dy !== 0) {
        this.wakeIfIdle();
        this.sendMouseReportNow(this.currentButtons, dx, dy, 0);
      }
    }, MOUSE_REPORT_INTERVAL_MS);
  }

  private sendMouseReportNow(buttons: number, dx: number, dy: number, wheel: number): void {
    if (!this.connectedDevice) return;
    const report = new Uint8Array([
      buttons & 0xff,
      clampByte(dx),
      clampByte(dy),
      clampByte(wheel),
    ]);
    this.dispatchReport(2, report);
  }

  sendMouseClick(button: number): void {
    if (!this.connectedDevice) return;
    this.wakeIfIdle();
    const dx = this.accumDx;
    const dy = this.accumDy;
    this.accumDx = 0;
    this.accumDy = 0;
    if (dx !== 0 || dy !== 0) {
      this.sendMouseReportNow(this.currentButtons, dx, dy, 0);
    }
    const btnMask = this.currentButtons | button;
    this.dispatchReport(2, new Uint8Array([btnMask & 0xff, 0, 0, 0]));
    window.setTimeout(() => {
      this.dispatchReport(2, new Uint8Array([this.currentButtons & 0xff, 0, 0, 0]));
    }, 50);
  }

  sendMouseButton(button: number, pressed: boolean): void {
    if (pressed) {
      this.currentButtons = this.currentButtons | button;
    } else {
      this.currentButtons = this.currentButtons & ~button;
    }
    if (!this.connectedDevice) return;
    this.wakeIfIdle();
    const dx = this.accumDx;
    const dy = this.accumDy;
    this.accumDx = 0;
    this.accumDy = 0;
    this.sendMouseReportNow(this.currentButtons, dx, dy, 0);
  }

  sendScroll(amount: number): void {
    if (!this.connectedDevice) return;
    this.wakeIfIdle();
    this.sendMouseReportNow(this.currentButtons, 0, 0, amount);
  }

  // --- macOS Magic Pad gestures over standard Bluetooth HID ---

  sendPinchZoom(zoomIn: boolean, method: ZoomMethod): void {
    if (!this.connectedDevice) return;
    if (method === 'ctrl_scroll') {
      // Ctrl + Scroll wheel (works with macOS Accessibility Zoom, Figma, Maps, etc.)
      this.wakeIfIdle();
      this.dispatchReport(1, new Uint8Array([HidKeyCodes.MOD_LCTRL, 0, 0, 0, 0, 0, 0, 0]));
      this.sendMouseReportNow(this.currentButtons, 0, 0, zoomIn ? 1 : -1);
      window.setTimeout(() => {
        this.dispatchReport(1, new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0]));
      }, 40);
    } else {
      // Cmd + '=' / Cmd + '-' (universal macOS zoom across Safari, Chrome, Preview, VS Code, etc.)
      this.sendKeyPress(
        HidKeyCodes.MOD_LGUI,
        zoomIn ? HidKeyCodes.KEY_EQUAL : HidKeyCodes.KEY_MINUS
      );
    }
  }

  sendThreeFingerSwipe(direction: ThreeFingerDirection): void {
    if (!this.connectedDevice) return;
    // Standard macOS Mission Control / Spaces shortcuts: Ctrl + Arrow
    switch (direction) {
      case 'up':
        this.sendKeyPress(HidKeyCodes.MOD_LCTRL, HidKeyCodes.KEY_UP);
        break;
      case 'down':
        this.sendKeyPress(HidKeyCodes.MOD_LCTRL, HidKeyCodes.KEY_DOWN);
        break;
      case 'left':
        // Swipe left moves to the space on the right on macOS
        this.sendKeyPress(HidKeyCodes.MOD_LCTRL, HidKeyCodes.KEY_RIGHT);
        break;
      case 'right':
        this.sendKeyPress(HidKeyCodes.MOD_LCTRL, HidKeyCodes.KEY_LEFT);
        break;
    }
  }

  // --- Keyboard input ---

  sendKeyPress(modifier: number, keyCode: number): void {
    if (!this.connectedDevice) return;
    this.wakeIfIdle();
    this.dispatchReport(
      1,
      new Uint8Array([modifier & 0xff, 0, keyCode & 0xff, 0, 0, 0, 0, 0])
    );
    window.setTimeout(() => {
      this.dispatchReport(1, new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0]));
    }, 50);
  }

  sendKeyDown(modifier: number, keyCode: number): void {
    if (!this.connectedDevice) return;
    this.wakeIfIdle();
    this.dispatchReport(
      1,
      new Uint8Array([modifier & 0xff, 0, keyCode & 0xff, 0, 0, 0, 0, 0])
    );
  }

  sendKeyUp(): void {
    if (!this.connectedDevice) return;
    this.dispatchReport(1, new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0]));
  }
}
