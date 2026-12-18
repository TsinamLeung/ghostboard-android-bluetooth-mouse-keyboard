export type ThemeName = 'Midnight' | 'Ocean' | 'Forest' | 'Crimson' | 'Slate' | 'AMOLED';

export interface AppTheme {
  name: ThemeName;
  background: string;
  surface: string;
  trackpadBg: string;
  trackpadBorder: string;
  keyBg: string;
  keyPressed: string;
  keyText: string;
  accent: string;
  accentDim: string;
  textSecondary: string;
}

export const MIDNIGHT: AppTheme = {
  name: 'Midnight',
  background: '#1A1A2E',
  surface: '#16213E',
  trackpadBg: '#0F3460',
  trackpadBorder: '#533483',
  keyBg: '#2A2A4A',
  keyPressed: '#533483',
  keyText: '#E0E0E0',
  accent: '#7B68EE',
  accentDim: '#5A4FCF',
  textSecondary: '#9E9E9E',
};

export const OCEAN: AppTheme = {
  name: 'Ocean',
  background: '#0D1B2A',
  surface: '#1B2838',
  trackpadBg: '#1B3A4B',
  trackpadBorder: '#006D77',
  keyBg: '#1F3044',
  keyPressed: '#006D77',
  keyText: '#E0E0E0',
  accent: '#00B4D8',
  accentDim: '#0096B7',
  textSecondary: '#8EACBB',
};

export const FOREST: AppTheme = {
  name: 'Forest',
  background: '#1A1F16',
  surface: '#2D3328',
  trackpadBg: '#2E4032',
  trackpadBorder: '#4A7C59',
  keyBg: '#3A4A3A',
  keyPressed: '#4A7C59',
  keyText: '#D8E8D0',
  accent: '#6BCB77',
  accentDim: '#4AA95A',
  textSecondary: '#8FA888',
};

export const CRIMSON: AppTheme = {
  name: 'Crimson',
  background: '#1A1012',
  surface: '#2D1B21',
  trackpadBg: '#3D1F28',
  trackpadBorder: '#8B2252',
  keyBg: '#3A2A30',
  keyPressed: '#8B2252',
  keyText: '#E8D0D8',
  accent: '#E63946',
  accentDim: '#C5303D',
  textSecondary: '#B08890',
};

export const SLATE: AppTheme = {
  name: 'Slate',
  background: '#1E1E1E',
  surface: '#2D2D2D',
  trackpadBg: '#333333',
  trackpadBorder: '#555555',
  keyBg: '#3C3C3C',
  keyPressed: '#555555',
  keyText: '#D4D4D4',
  accent: '#CCCCCC',
  accentDim: '#AAAAAA',
  textSecondary: '#808080',
};

export const AMOLED: AppTheme = {
  name: 'AMOLED',
  background: '#000000',
  surface: '#0A0A0A',
  trackpadBg: '#111111',
  trackpadBorder: '#7B68EE',
  keyBg: '#1A1A1A',
  keyPressed: '#533483',
  keyText: '#FFFFFF',
  accent: '#7B68EE',
  accentDim: '#5A4FCF',
  textSecondary: '#666666',
};

export const ALL_THEMES: AppTheme[] = [MIDNIGHT, OCEAN, FOREST, CRIMSON, SLATE, AMOLED];

export function getThemeByName(name: string): AppTheme {
  return ALL_THEMES.find((t) => t.name === name) ?? MIDNIGHT;
}
