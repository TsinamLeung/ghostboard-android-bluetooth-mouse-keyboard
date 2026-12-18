import React, { useEffect, useRef, useState } from 'react';
import {
  BluetoothHidManager,
  PairedBluetoothDevice,
  ThreeFingerDirection,
} from './bluetooth/bluetoothHidManager';
import { AppTheme } from './settings/appTheme';
import { SettingsDialog } from './settings/SettingsDialog';
import { settingsManager, ZoomMethod } from './settings/settingsManager';
import { CompactKeyboardView } from './ui/CompactKeyboardView';
import { DevicePickerDialog } from './ui/DevicePickerDialog';
import { HidKeyCodes, mapCharToHid } from './ui/hidKeyCodes';
import { TrackpadView } from './ui/TrackpadView';

export function App() {
  const hidManagerRef = useRef<BluetoothHidManager>(BluetoothHidManager.getInstance());
  const hiddenInputRef = useRef<HTMLInputElement | null>(null);
  const previousInputRef = useRef('');

  const [theme, setTheme] = useState<AppTheme>(() => settingsManager.currentTheme);
  const [trackpadOnLeft, setTrackpadOnLeft] = useState<boolean>(() => settingsManager.trackpadOnLeft);
  const [magicPadMode, setMagicPadMode] = useState<boolean>(() => settingsManager.magicPadMode);
  const [naturalScroll, setNaturalScroll] = useState<boolean>(() => settingsManager.naturalScroll);
  const [zoomMethod, setZoomMethod] = useState<ZoomMethod>(() => settingsManager.zoomMethod);
  const [threeFingerGestures, setThreeFingerGestures] = useState<boolean>(
    () => settingsManager.threeFingerGestures
  );
  const [sensitivity, setSensitivity] = useState<number>(() => settingsManager.sensitivity);

  const [isPortrait, setIsPortrait] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false
  );
  const [keyboardFullscreen, setKeyboardFullscreen] = useState(false);
  const [softKeyboardShowing, setSoftKeyboardShowing] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [statusText, setStatusText] = useState('Not Connected');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [devicePickerOpen, setDevicePickerOpen] = useState(false);
  const [leftMousePressed, setLeftMousePressed] = useState(false);
  const [rightMousePressed, setRightMousePressed] = useState(false);

  useEffect(() => {
    const hid = hidManagerRef.current;
    hid.setListener({
      onConnected: (device: PairedBluetoothDevice) => {
        setIsConnected(true);
        setStatusText(`Connected to ${device.name || device.address}`);
      },
      onDisconnected: () => {
        setIsConnected(false);
        setStatusText('Not Connected');
      },
      onAppRegistered: () => {
        setStatusText('HID Ready — Tap Connect');
      },
      onError: (message: string) => {
        setStatusText(message);
      },
      onStatusUpdate: (message: string) => {
        setStatusText(message);
      },
    });
    hid.init();

    return () => {
      hid.setListener(null);
    };
  }, []);

  const handleThemeChanged = (nextTheme: AppTheme) => {
    settingsManager.themeName = nextTheme.name;
    setTheme(nextTheme);
  };

  const handleTrackpadPositionChanged = (onLeft: boolean) => {
    settingsManager.trackpadOnLeft = onLeft;
    setTrackpadOnLeft(onLeft);
  };

  const handleMagicPadModeChanged = (enabled: boolean) => {
    settingsManager.magicPadMode = enabled;
    setMagicPadMode(enabled);
    if (enabled) {
      setKeyboardFullscreen(false);
    }
  };

  const handleNaturalScrollChanged = (enabled: boolean) => {
    settingsManager.naturalScroll = enabled;
    setNaturalScroll(enabled);
  };

  const handleZoomMethodChanged = (method: ZoomMethod) => {
    settingsManager.zoomMethod = method;
    setZoomMethod(method);
  };

  const handleThreeFingerGesturesChanged = (enabled: boolean) => {
    settingsManager.threeFingerGestures = enabled;
    setThreeFingerGestures(enabled);
  };

  const handleSensitivityChanged = (value: number) => {
    settingsManager.sensitivity = value;
    setSensitivity(value);
  };

  const handleOrientationChanged = (portrait: boolean) => {
    setSettingsOpen(false);
    setIsPortrait(portrait);
    setKeyboardFullscreen(false);
    setSoftKeyboardShowing(false);
    if (!portrait) {
      hiddenInputRef.current?.blur();
    }
  };

  const handleToggleFullscreenKb = () => {
    if (isPortrait) {
      if (softKeyboardShowing) {
        hiddenInputRef.current?.blur();
        setSoftKeyboardShowing(false);
      } else {
        setSoftKeyboardShowing(true);
        window.setTimeout(() => {
          hiddenInputRef.current?.focus();
        }, 50);
      }
    } else {
      setKeyboardFullscreen((prev) => !prev);
    }
  };

  const handleToggleMagicPad = () => {
    handleMagicPadModeChanged(!magicPadMode);
  };

  const handleExit = () => {
    hidManagerRef.current.disconnect();
    setKeyboardFullscreen(false);
    setSoftKeyboardShowing(false);
    hiddenInputRef.current?.blur();
  };

  const handleHiddenInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newText = e.target.value;
    const prevText = previousInputRef.current;
    if (newText.length > prevText.length) {
      const added = newText.substring(prevText.length);
      for (const ch of added) {
        const mapped = mapCharToHid(ch);
        if (mapped) {
          hidManagerRef.current.sendKeyPress(mapped.modifier, mapped.keyCode);
        }
      }
    }
    if (newText.length > 50) {
      e.target.value = '';
      previousInputRef.current = '';
    } else {
      previousInputRef.current = newText;
    }
  };

  const handleHiddenInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      hidManagerRef.current.sendKeyPress(0, HidKeyCodes.KEY_BACKSPACE);
    } else if (e.key === 'Enter') {
      hidManagerRef.current.sendKeyPress(0, HidKeyCodes.KEY_ENTER);
    }
  };

  const handleLeftMouseDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setLeftMousePressed(true);
    hidManagerRef.current.sendMouseButton(1, true);
  };

  const handleLeftMouseUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setLeftMousePressed(false);
    hidManagerRef.current.sendMouseButton(1, false);
  };

  const handleRightMouseDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setRightMousePressed(true);
    hidManagerRef.current.sendMouseButton(2, true);
  };

  const handleRightMouseUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setRightMousePressed(false);
    hidManagerRef.current.sendMouseButton(2, false);
  };

  const isLandscapeMagicPad = !isPortrait && magicPadMode && !keyboardFullscreen;
  const showMouseButtons = !isLandscapeMagicPad;

  const kbButtonLabel = isPortrait
    ? softKeyboardShowing
      ? 'TP'
      : 'KB'
    : keyboardFullscreen
    ? magicPadMode
      ? 'PAD'
      : 'TP'
    : 'KB';

  const trackpadElement = (
    <div className="relative flex-1 min-w-0 min-h-0 h-full">
      <TrackpadView
        sensitivity={sensitivity}
        naturalScroll={naturalScroll}
        magicPadMode={isLandscapeMagicPad || isPortrait}
        threeFingerGestures={threeFingerGestures}
        onMove={(dx, dy) => hidManagerRef.current.sendMouseMove(dx, dy)}
        onTap={() => hidManagerRef.current.sendMouseClick(1)}
        onTwoFingerTap={() => hidManagerRef.current.sendMouseClick(2)}
        onScroll={(amount) => hidManagerRef.current.sendScroll(amount)}
        onPinchZoom={(zoomIn) => hidManagerRef.current.sendPinchZoom(zoomIn, zoomMethod)}
        onDragStart={() => hidManagerRef.current.sendMouseButton(1, true)}
        onDragEnd={() => hidManagerRef.current.sendMouseButton(1, false)}
        onThreeFingerSwipe={(dir: ThreeFingerDirection) =>
          hidManagerRef.current.sendThreeFingerSwipe(dir)
        }
      />

      {/* Mouse buttons row at bottom of trackpad (hidden in Fullscreen Magic Pad mode) */}
      {showMouseButtons && (
        <div className="absolute bottom-0 left-0 right-0 h-[44px] flex flex-row rounded-b-[12px] overflow-hidden">
          <button
            type="button"
            aria-label="Left click"
            onPointerDown={handleLeftMouseDown}
            onPointerUp={handleLeftMouseUp}
            onPointerCancel={handleLeftMouseUp}
            onPointerLeave={leftMousePressed ? handleLeftMouseUp : undefined}
            className={`flex-1 h-full mr-[1px] border-0 cursor-pointer touch-none ${
              leftMousePressed ? 'bg-[var(--gb-key-pressed)]' : 'bg-[var(--gb-key-bg)]'
            }`}
          />
          <button
            type="button"
            aria-label="Right click"
            onPointerDown={handleRightMouseDown}
            onPointerUp={handleRightMouseUp}
            onPointerCancel={handleRightMouseUp}
            onPointerLeave={rightMousePressed ? handleRightMouseUp : undefined}
            className={`flex-1 h-full ml-[1px] border-0 cursor-pointer touch-none ${
              rightMousePressed ? 'bg-[var(--gb-key-pressed)]' : 'bg-[var(--gb-key-bg)]'
            }`}
          />
        </div>
      )}
    </div>
  );

  const keyboardElement = (
    <div className="flex-1 min-w-0 min-h-0 h-full">
      <CompactKeyboardView
        onKeyPress={(modifier, keyCode) => hidManagerRef.current.sendKeyPress(modifier, keyCode)}
      />
    </div>
  );

  return (
    <div
      data-theme={theme.name}
      className="flex flex-col w-full h-full bg-[var(--gb-bg)] overflow-hidden"
    >
      {/* Status bar (48px height, matching activity_main.xml) */}
      <header className="relative h-[48px] w-full shrink-0 bg-[var(--gb-surface)] flex items-center justify-between px-[4px]">
        {/* Left-side button: Exit */}
        <div className="flex items-center z-10">
          <button
            type="button"
            onClick={handleExit}
            aria-label="Disconnect and reset"
            className="h-[40px] px-[8px] text-[14px] text-[var(--gb-text-secondary)] bg-transparent border-0 cursor-pointer hover:bg-white/5 rounded"
          >
            ✕
          </button>
        </div>

        {/* Centered status: dot + text */}
        <button
          type="button"
          onClick={() => {
            if (!isConnected) {
              setDevicePickerOpen(true);
            } else {
              setSettingsOpen(true);
            }
          }}
          className="absolute inset-0 mx-auto w-fit flex items-center justify-center bg-transparent border-0 cursor-pointer px-2"
        >
          <span
            className={`w-[8px] h-[8px] shrink-0 ${
              isConnected
                ? 'bg-[var(--gb-status-connected)]'
                : 'bg-[var(--gb-status-disconnected)]'
            }`}
          />
          <span className="ml-[8px] text-[13px] text-[var(--gb-text-secondary)] whitespace-nowrap">
            {statusText}
          </span>
        </button>

        {/* Right-side buttons: Magic Pad / Split toggle (landscape) + KB/TP toggle + Settings */}
        <div className="flex items-center z-10">
          {!isPortrait && !keyboardFullscreen && (
            <button
              type="button"
              onClick={handleToggleMagicPad}
              title="Toggle Fullscreen Magic Pad vs Split View"
              className={`h-[40px] px-[10px] text-[12px] font-medium bg-transparent border-0 cursor-pointer hover:bg-white/5 rounded ${
                magicPadMode ? 'text-[var(--gb-accent)]' : 'text-[var(--gb-text-secondary)]'
              }`}
            >
              {magicPadMode ? 'SPLIT' : 'PAD'}
            </button>
          )}
          <button
            type="button"
            onClick={handleToggleFullscreenKb}
            className="h-[40px] px-[10px] text-[12px] font-medium text-[var(--gb-accent)] bg-transparent border-0 cursor-pointer hover:bg-white/5 rounded"
          >
            {kbButtonLabel}
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Settings"
            className="h-[40px] px-[10px] text-[16px] text-[var(--gb-accent)] bg-transparent border-0 cursor-pointer hover:bg-white/5 rounded"
          >
            ⚙
          </button>
        </div>
      </header>

      {/* Main content */}
      <main
        className={`flex-1 min-h-0 w-full p-[4px] flex ${
          isPortrait ? 'flex-col' : 'flex-row gap-[4px]'
        }`}
      >
        {isPortrait ? (
          trackpadElement
        ) : keyboardFullscreen ? (
          keyboardElement
        ) : magicPadMode ? (
          trackpadElement
        ) : trackpadOnLeft ? (
          <>
            {trackpadElement}
            {keyboardElement}
          </>
        ) : (
          <>
            {keyboardElement}
            {trackpadElement}
          </>
        )}
      </main>

      {/* Hidden input to capture soft keyboard input in portrait mode */}
      <input
        ref={hiddenInputRef}
        type="text"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        onChange={handleHiddenInputChange}
        onKeyDown={handleHiddenInputKeyDown}
        onBlur={() => setSoftKeyboardShowing(false)}
        aria-hidden="true"
        tabIndex={-1}
        className="w-full h-[1px] opacity-0 bg-transparent text-transparent border-0 outline-none pointer-events-none"
      />

      <SettingsDialog
        open={settingsOpen}
        currentThemeName={theme.name}
        isConnected={isConnected}
        isPortrait={isPortrait}
        trackpadOnLeft={trackpadOnLeft}
        magicPadMode={magicPadMode}
        naturalScroll={naturalScroll}
        zoomMethod={zoomMethod}
        threeFingerGestures={threeFingerGestures}
        sensitivity={sensitivity}
        onClose={() => setSettingsOpen(false)}
        onConnect={() => setDevicePickerOpen(true)}
        onDisconnect={() => hidManagerRef.current.disconnect()}
        onThemeChanged={handleThemeChanged}
        onTrackpadPositionChanged={handleTrackpadPositionChanged}
        onOrientationChanged={handleOrientationChanged}
        onMagicPadModeChanged={handleMagicPadModeChanged}
        onNaturalScrollChanged={handleNaturalScrollChanged}
        onZoomMethodChanged={handleZoomMethodChanged}
        onThreeFingerGesturesChanged={handleThreeFingerGesturesChanged}
        onSensitivityChanged={handleSensitivityChanged}
      />

      <DevicePickerDialog
        open={devicePickerOpen}
        devices={hidManagerRef.current.pairedDevices}
        onClose={() => setDevicePickerOpen(false)}
        onSelectDevice={(device) => {
          setStatusText('Connecting...');
          hidManagerRef.current.connectToDevice(device);
        }}
        onMakeDiscoverable={() => {
          hidManagerRef.current.makeDiscoverable();
        }}
      />
    </div>
  );
}

export default App;
