import React from 'react';
import { PairedBluetoothDevice } from '../bluetooth/bluetoothHidManager';

export interface DevicePickerDialogProps {
  open: boolean;
  devices: PairedBluetoothDevice[];
  onClose: () => void;
  onSelectDevice: (device: PairedBluetoothDevice) => void;
  onMakeDiscoverable: () => void;
}

export const DevicePickerDialog: React.FC<DevicePickerDialogProps> = ({
  open,
  devices,
  onClose,
  onSelectDevice,
  onMakeDiscoverable,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Select Device"
    >
      <div
        className="w-[80%] max-w-[400px] rounded-[16px] bg-[var(--gb-surface)] px-[20px] py-[16px] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-[18px] font-medium text-[var(--gb-key-text)] pb-[12px]">
          Select Device
        </h2>

        <div className="flex flex-col divide-y divide-white/10">
          {devices.map((device) => (
            <button
              key={device.address}
              type="button"
              onClick={() => {
                onSelectDevice(device);
                onClose();
              }}
              className="w-full text-left py-[12px] px-[8px] text-[14px] text-[var(--gb-key-text)] hover:bg-white/5 rounded cursor-pointer flex items-center justify-between"
            >
              <span>{device.name}</span>
              <span className="text-[11px] text-[var(--gb-text-secondary)]">{device.address}</span>
            </button>
          ))}

          <button
            type="button"
            onClick={() => {
              onMakeDiscoverable();
              onClose();
            }}
            className="w-full text-left py-[12px] px-[8px] text-[14px] text-[var(--gb-accent)] hover:bg-white/5 rounded cursor-pointer"
          >
            Make Discoverable (connect from PC)
          </button>
        </div>

        <div className="flex justify-end pt-[12px]">
          <button
            type="button"
            onClick={onClose}
            className="px-[14px] py-[8px] text-[13px] font-medium uppercase tracking-wider text-[var(--gb-text-secondary)] hover:bg-white/5 rounded cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
