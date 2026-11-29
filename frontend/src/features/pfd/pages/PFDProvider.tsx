import React, { useState, useCallback } from 'react';
import { PFDContext, PFDMenuMode, SoftkeyLayer } from './PFDContext';

export const PFDProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [pfdPageSelection, setPfdPageSelection] = useState(0);
  const [pfdSoftkeyStack, setPfdSoftkeyStack] = useState<SoftkeyLayer[]>([]);
  const [pfdMenuMode, setPfdMenuMode] = useState<PFDMenuMode | null>(null);

  const [onPfdFmsOuter, setOnPfdFmsOuter] = useState<((dir: 'inc' | 'dec') => void) | undefined>();
  const [onPfdFmsInner, setOnPfdFmsInner] = useState<((dir: 'inc' | 'dec') => void) | undefined>();
  const [onPfdEnt, setOnPfdEnt] = useState<(() => void) | undefined>();
  const [onPfdClr, setOnPfdClr] = useState<(() => void) | undefined>();

  const pushSoftkeys = useCallback((layer: SoftkeyLayer) => {
    setPfdSoftkeyStack((prev) => [...prev, layer]);
  }, []);

  const popSoftkeys = useCallback(() => {
    setPfdSoftkeyStack((prev) => (prev.length > 0 ? prev.slice(0, -1) : prev));
  }, []);

  const resetSoftkeys = useCallback((root: SoftkeyLayer) => {
    setPfdSoftkeyStack([root]);
  }, []);

  const togglePfdMenu = useCallback((mode: PFDMenuMode) => {
    setPfdMenuMode((prev) => (prev === mode ? null : mode));
  }, []);

  const closePfdMenu = useCallback(() => {
    setPfdMenuMode(null);
  }, []);

  const getVisibleSoftkeys = useCallback((): SoftkeyLayer => {
    if (pfdSoftkeyStack.length > 0) {
      return pfdSoftkeyStack[pfdSoftkeyStack.length - 1];
    }

    // Default root softkeys for PFD
    return [
      {
        label: 'INSET',
        id: 'PFD_INSET',
        action: () =>
          pushSoftkeys([
            { label: 'OFF', action: () => popSoftkeys() },
            { label: 'DCLTR' },
            { label: 'TRAFFIC' },
            { label: 'TOPO' },
            {},
            {},
            {},
            {},
            {},
            {},
            { label: 'BACK', action: () => popSoftkeys() },
            { label: 'ALERTS' },
          ]),
      },
      {},
      {},
      {},
      {},
      {
        label: 'PFD',
        id: 'PFD_PFD',
        action: () =>
          pushSoftkeys([
            {},
            { label: 'METRIC' },
            { label: 'DFLTS' },
            {},
            {},
            {},
            {},
            {},
            {},
            {},
            { label: 'BACK', action: () => popSoftkeys() },
            { label: 'ALERTS' },
          ]),
      },
      {},
      {},
      {},
      {},
      {},
      { label: 'ALERTS' },
    ];
  }, [pfdSoftkeyStack, pushSoftkeys, popSoftkeys]);

  return (
    <PFDContext.Provider
      value={{
        pfdPageSelection,
        pfdSoftkeyStack,
        pfdMenuMode,
        onPfdFmsOuter,
        setOnPfdFmsOuter,
        onPfdFmsInner,
        setOnPfdFmsInner,
        onPfdEnt,
        setOnPfdEnt,
        onPfdClr,
        setOnPfdClr,
        setPfdPageSelection,
        pushSoftkeys,
        popSoftkeys,
        resetSoftkeys,
        getVisibleSoftkeys,
        togglePfdMenu,
        closePfdMenu,
      }}
    >
      {children}
    </PFDContext.Provider>
  );
};
