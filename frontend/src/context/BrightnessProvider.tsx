import React, { useState, useCallback } from 'react';
import { BrightnessContext, DisplayMode } from './BrightnessContext';

export const BrightnessProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [pfdMode, setPfdMode] = useState<DisplayMode>('AUTO');
  const [pfdBrightness, setPfdBrightnessState] = useState(100);
  const [mfdMode, setMfdMode] = useState<DisplayMode>('AUTO');
  const [mfdBrightness, setMfdBrightnessState] = useState(100);

  const setPfdBrightness = useCallback((val: number) => {
    setPfdBrightnessState(Math.min(Math.max(val, 20), 100));
  }, []);

  const setMfdBrightness = useCallback((val: number) => {
    setMfdBrightnessState(Math.min(Math.max(val, 20), 100));
  }, []);

  return (
    <BrightnessContext.Provider
      value={{
        pfdMode,
        pfdBrightness,
        mfdMode,
        mfdBrightness,
        setPfdMode,
        setPfdBrightness,
        setMfdMode,
        setMfdBrightness,
      }}
    >
      {children}
    </BrightnessContext.Provider>
  );
};
