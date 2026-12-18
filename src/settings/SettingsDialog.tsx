import React from 'react';
import { ALL_THEMES, AppTheme } from './appTheme';
import { ZoomMethod } from './settingsManager';

export interface SettingsDialogProps {
  open: boolean;
  currentThemeName: string;
  isConnected: boolean;
  isPortrait: boolean;
  trackpadOnLeft: boolean;
  magicPadMode: boolean;
  naturalScroll: boolean;
  momentumScroll: boolean;
  zoomMethod: ZoomMethod;
  threeFingerGestures: boolean;
  sensitivity: number;
  scrollSpeed: number;
  showMouseButtons: boolean;
  onClose: () => void;
  onConnect: () => void;
  onDisconnect: () => void;
  onThemeChanged: (theme: AppTheme) => void;
  onTrackpadPositionChanged: (trackpadOnLeft: boolean) => void;
  onOrientationChanged: (portrait: boolean) => void;
  onMagicPadModeChanged: (enabled: boolean) => void;
  onNaturalScrollChanged: (enabled: boolean) => void;
  onMomentumScrollChanged: (enabled: boolean) => void;
  onZoomMethodChanged: (method: ZoomMethod) => void;
  onThreeFingerGesturesChanged: (enabled: boolean) => void;
  onSensitivityChanged: (value: number) => void;
  onScrollSpeedChanged: (value: number) => void;
  onShowMouseButtonsChanged: (enabled: boolean) => void;
}

const SWATCH_BG_CLASSES: Record<AppTheme['name'], string> = {
  Midnight: 'bg-[#1A1A2E]',
  Ocean: 'bg-[#0D1B2A]',
  Forest: 'bg-[#1A1F16]',
  Crimson: 'bg-[#1A1012]',
  Slate: 'bg-[#1E1E1E]',
  AMOLED: 'bg-[#000000]',
};

const SWATCH_BORDER_CLASSES: Record<AppTheme['name'], { selected: string; unselected: string }> = {
  Midnight: { selected: 'border-[3px] border-[#7B68EE]', unselected: 'border border-[#533483]' },
  Ocean: { selected: 'border-[3px] border-[#00B4D8]', unselected: 'border border-[#006D77]' },
  Forest: { selected: 'border-[3px] border-[#6BCB77]', unselected: 'border border-[#4A7C59]' },
  Crimson: { selected: 'border-[3px] border-[#E63946]', unselected: 'border border-[#8B2252]' },
  Slate: { selected: 'border-[3px] border-[#CCCCCC]', unselected: 'border border-[#555555]' },
  AMOLED: { selected: 'border-[3px] border-[#7B68EE]', unselected: 'border border-[#7B68EE]' },
};

const SWATCH_DOT_CLASSES: Record<AppTheme['name'], string> = {
  Midnight: 'bg-[#7B68EE]',
  Ocean: 'bg-[#00B4D8]',
  Forest: 'bg-[#6BCB77]',
  Crimson: 'bg-[#E63946]',
  Slate: 'bg-[#CCCCCC]',
  AMOLED: 'bg-[#7B68EE]',
};

interface ToggleRowProps {
  title: string;
  subtitle: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ title, subtitle, checked, onChange }) => (
  <div className="flex items-center justify-between py-[6px] gap-3">
    <div className="flex flex-col flex-1">
      <span className="text-[14px] text-[var(--gb-key-text)]">{title}</span>
      <span className="text-[10px] text-[var(--gb-text-secondary)] pt-[2px]">{subtitle}</span>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-[24px] w-[42px] shrink-0 items-center rounded-full transition-colors cursor-pointer ${
        checked ? 'bg-[var(--gb-accent)]' : 'bg-white/20'
      }`}
    >
      <span
        className={`inline-block h-[18px] w-[18px] transform rounded-full bg-white transition-transform ${
          checked ? 'translate-x-[21px]' : 'translate-x-[3px]'
        }`}
      />
    </button>
  </div>
);

export const SettingsDialog: React.FC<SettingsDialogProps> = ({
  open,
  currentThemeName,
  isConnected,
  isPortrait,
  trackpadOnLeft,
  magicPadMode,
  naturalScroll,
  momentumScroll,
  zoomMethod,
  threeFingerGestures,
  sensitivity,
  scrollSpeed,
  showMouseButtons,
  onClose,
  onConnect,
  onDisconnect,
  onThemeChanged,
  onTrackpadPositionChanged,
  onOrientationChanged,
  onMagicPadModeChanged,
  onNaturalScrollChanged,
  onMomentumScrollChanged,
  onZoomMethodChanged,
  onThreeFingerGesturesChanged,
  onSensitivityChanged,
  onScrollSpeedChanged,
  onShowMouseButtonsChanged,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
    >
      <div
        className="w-[86%] max-w-[460px] max-h-[90vh] overflow-y-auto rounded-[16px] bg-[var(--gb-surface)] px-[20px] py-[16px] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-[20px] font-normal text-[var(--gb-key-text)] text-center pb-[12px]">
          Settings
        </h2>

        {/* CONNECTION section */}
        <div className="text-[11px] tracking-[0.15em] text-[var(--gb-accent)] py-[6px]">
          CONNECTION
        </div>
        {isConnected ? (
          <button
            type="button"
            onClick={() => {
              onDisconnect();
              onClose();
            }}
            className="w-full py-[10px] my-[4px] bg-transparent text-[var(--gb-accent)] text-[14px] font-medium uppercase tracking-wider cursor-pointer rounded hover:bg-white/5"
          >
            Disconnect
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              onConnect();
              onClose();
            }}
            className="w-full py-[10px] my-[4px] bg-transparent text-[var(--gb-accent)] text-[14px] font-medium uppercase tracking-wider cursor-pointer rounded hover:bg-white/5"
          >
            Connect
          </button>
        )}

        <div className="h-[1px] w-full bg-white/15 my-[4px]" />

        {/* LAB: MAGIC PAD section */}
        <div className="text-[11px] tracking-[0.15em] text-[var(--gb-accent)] py-[6px]">
          LAB · MAGIC PAD
        </div>

        <ToggleRow
          title="Fullscreen Magic Pad (Landscape)"
          subtitle="Use full landscape screen like a Mac Magic Trackpad"
          checked={magicPadMode}
          onChange={onMagicPadModeChanged}
        />

        <ToggleRow
          title="3-Finger macOS Gestures"
          subtitle="Swipe up/down for Mission Control & Exposé, left/right for Spaces"
          checked={threeFingerGestures}
          onChange={onThreeFingerGesturesChanged}
        />

        <ToggleRow
          title="Bottom click buttons"
          subtitle="Keep left/right click bar at bottom (also glides like a trackpad)"
          checked={showMouseButtons}
          onChange={onShowMouseButtonsChanged}
        />

        <div className="h-[1px] w-full bg-white/15 my-[4px]" />

        {/* GESTURES section */}
        <div className="text-[11px] tracking-[0.15em] text-[var(--gb-accent)] py-[6px]">
          TOUCHPAD GESTURES
        </div>

        <ToggleRow
          title="Natural scrolling"
          subtitle="Two-finger drag moves content in finger direction (macOS style)"
          checked={naturalScroll}
          onChange={onNaturalScrollChanged}
        />

        <ToggleRow
          title="Momentum scrolling"
          subtitle="Smooth Mac-like inertial coasting after a two-finger flick"
          checked={momentumScroll}
          onChange={onMomentumScrollChanged}
        />

        <div className="flex items-center justify-between py-[6px] gap-3">
          <div className="flex flex-col flex-1">
            <span className="text-[14px] text-[var(--gb-key-text)]">Pinch-to-zoom mode</span>
            <span className="text-[10px] text-[var(--gb-text-secondary)] pt-[2px]">
              {zoomMethod === 'cmd_keys'
                ? 'Sends Cmd + / Cmd - (Safari, Chrome, Preview, VS Code)'
                : 'Sends Ctrl + Scroll (macOS Accessibility Zoom, Figma, Maps)'}
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              onZoomMethodChanged(zoomMethod === 'cmd_keys' ? 'ctrl_scroll' : 'cmd_keys')
            }
            className="px-[10px] py-[6px] rounded-[6px] bg-[var(--gb-key-bg)] text-[11px] font-medium text-[var(--gb-accent)] border-0 cursor-pointer shrink-0"
          >
            {zoomMethod === 'cmd_keys' ? '⌘ +/-' : 'Ctrl+Wheel'}
          </button>
        </div>

        <div className="flex flex-col py-[6px] gap-1">
          <div className="flex items-center justify-between">
            <span className="text-[14px] text-[var(--gb-key-text)]">Pointer speed</span>
            <span className="text-[12px] text-[var(--gb-accent)]">{sensitivity.toFixed(1)}x</span>
          </div>
          <input
            type="range"
            min={0.5}
            max={3.0}
            step={0.1}
            value={sensitivity}
            onChange={(e) => onSensitivityChanged(parseFloat(e.target.value))}
            className="w-full accent-[var(--gb-accent)] cursor-pointer"
          />
        </div>

        <div className="flex flex-col py-[6px] gap-1">
          <div className="flex items-center justify-between">
            <span className="text-[14px] text-[var(--gb-key-text)]">Scroll speed</span>
            <span className="text-[12px] text-[var(--gb-accent)]">{scrollSpeed.toFixed(1)}x</span>
          </div>
          <input
            type="range"
            min={0.5}
            max={2.5}
            step={0.1}
            value={scrollSpeed}
            onChange={(e) => onScrollSpeedChanged(parseFloat(e.target.value))}
            className="w-full accent-[var(--gb-accent)] cursor-pointer"
          />
        </div>

        <div className="h-[1px] w-full bg-white/15 my-[4px]" />

        {/* THEME section */}
        <div className="text-[11px] tracking-[0.15em] text-[var(--gb-accent)] py-[6px]">
          THEME
        </div>
        <div className="flex overflow-x-auto no-scrollbar py-[4px] gap-[12px]">
          {ALL_THEMES.map((t) => {
            const isSelected = t.name === currentThemeName;
            return (
              <button
                key={t.name}
                type="button"
                onClick={() => {
                  onThemeChanged(t);
                  onClose();
                }}
                className="flex flex-col items-center shrink-0 bg-transparent border-0 p-0 cursor-pointer"
              >
                <div
                  className={`w-[40px] h-[40px] rounded-[8px] flex items-center justify-center ${SWATCH_BG_CLASSES[t.name]} ${
                    isSelected
                      ? SWATCH_BORDER_CLASSES[t.name].selected
                      : SWATCH_BORDER_CLASSES[t.name].unselected
                  }`}
                >
                  <div className={`w-[14px] h-[14px] rounded-full ${SWATCH_DOT_CLASSES[t.name]}`} />
                </div>
                <span
                  className={`text-[10px] pt-[4px] ${
                    isSelected ? 'text-[var(--gb-accent)]' : 'text-[var(--gb-text-secondary)]'
                  }`}
                >
                  {t.name}
                </span>
              </button>
            );
          })}
        </div>

        <div className="h-[1px] w-full bg-white/15 my-[4px]" />

        {/* LAYOUT section */}
        <div className="text-[11px] tracking-[0.15em] text-[var(--gb-accent)] py-[6px]">
          LAYOUT
        </div>

        <ToggleRow
          title="Portrait mode"
          subtitle="Switch between portrait and landscape orientation"
          checked={isPortrait}
          onChange={onOrientationChanged}
        />

        <ToggleRow
          title="Trackpad on left"
          subtitle="Place trackpad on the left side in split landscape mode"
          checked={trackpadOnLeft}
          onChange={onTrackpadPositionChanged}
        />

        <div className="h-[1px] w-full bg-white/15 my-[4px]" />

        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          className="w-full py-[10px] my-[4px] bg-transparent text-[var(--gb-text-secondary)] text-[14px] font-medium uppercase tracking-wider cursor-pointer rounded hover:bg-white/5"
        >
          Close
        </button>
      </div>
    </div>
  );
};
