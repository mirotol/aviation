import { createContext, useContext } from 'react';

export type DisplayMode = 'AUTO' | 'MANUAL';

export interface BrightnessContextType {
  pfdMode: DisplayMode;
  pfdBrightness: number;
  mfdMode: DisplayMode;
  mfdBrightness: number;
  setPfdMode: (mode: DisplayMode) => void;
  setPfdBrightness: (brightness: number) => void;
  setMfdMode: (mode: DisplayMode) => void;
  setMfdBrightness: (brightness: number) => void;
}

export const BrightnessContext = createContext<BrightnessContextType | undefined>(undefined);

export const useBrightness = () => {
  const context = useContext(BrightnessContext);
  if (!context) {
    throw new Error('useBrightness must be used within a BrightnessProvider');
  }
  return context;
};
