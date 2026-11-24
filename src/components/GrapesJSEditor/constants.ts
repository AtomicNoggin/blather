import type { Device, Tab } from './types';

export const TABS: { id: Tab; label: string; mount: string }[] = [
  { id: 'blocks', label: 'Blocks', mount: 'gjs-blocks' },
  { id: 'layers', label: 'Layers', mount: 'gjs-layers' },
];

// Explicit device definitions. The MJML preset re-renders the frame itself, and
// clearing panels.defaults removes the built-in device switcher, so we register
// desktop/mobile here (ids match DeviceManager.select calls in the provider).
export const DEVICES = [
  { id: 'desktop', name: 'Desktop', width: '1024px' },
  { id: 'tablet', name: 'Tablet', width: '768px' },
  { id: 'mobile', name: 'Mobile', width: '375px' },
];

// Resize bounds (px) for the draggable separators beside the side panels.
export const LEFT_MIN = 160;
export const LEFT_MAX = 420;
export const RIGHT_MIN = 200;
export const RIGHT_MAX = 480;

export const CANVAS_MOUNT = 'gjs-canvas';
export const TRAITS_MOUNT = 'gjs-traits';
export const STYLES_MOUNT = 'gjs-styles';
