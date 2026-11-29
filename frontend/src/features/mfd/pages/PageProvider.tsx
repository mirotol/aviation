import React, { useState, useCallback } from 'react';
import { MFDPageGroup, PageStateContext, SoftkeyLayer } from './PageContext';
import { MFD_PAGES } from './mfdPages';

/**
 * The list of major page groups that can be cycled using the outer knob on MFD.
 */
const groups: MFDPageGroup[] = ['NAV', 'WPT', 'AUX', 'NRST'];

/**
 * The PageProvider manages the global state of the avionics displays,
 * including which page is active and what softkeys are currently shown.
 */
export const PageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mfdPageGroup, setMfdPageGroup] = useState<MFDPageGroup>('NAV');
  const [mfdGroupSelections, setMfdGroupSelections] = useState<Record<MFDPageGroup, number>>({
    NAV: 0,
    WPT: 0,
    AUX: 0,
    NRST: 0,
    FPL: 0,
    PROC: 0,
  });
  const [mfdModalPage, setMfdModalPage] = useState<MFDPageGroup | null>(null);

  const [mfdSoftkeyStack, setMfdSoftkeyStack] = useState<SoftkeyLayer[]>([]);

  const [onMfdRangeKnob, setOnMfdRangeKnob] = useState<
    ((dir: 'inc' | 'dec') => void) | undefined
  >();
  const [onMfdJoystickPush, setOnMfdJoystickPush] = useState<(() => void) | undefined>();

  const [onMfdFmsOuter, setOnMfdFmsOuter] = useState<((dir: 'inc' | 'dec') => void) | undefined>();
  const [onMfdFmsInner, setOnMfdFmsInner] = useState<((dir: 'inc' | 'dec') => void) | undefined>();
  const [onMfdEnt, setOnMfdEnt] = useState<(() => void) | undefined>();
  const [onMfdClr, setOnMfdClr] = useState<(() => void) | undefined>();
  const [onMfdCrsr, setOnMfdCrsr] = useState<(() => void) | undefined>();

  const pushSoftkeys = useCallback((layer: SoftkeyLayer) => {
    setMfdSoftkeyStack((prev) => [...prev, layer]);
  }, []);

  const popSoftkeys = useCallback(() => {
    setMfdSoftkeyStack((prev) => (prev.length > 0 ? prev.slice(0, -1) : prev));
  }, []);

  const resetSoftkeys = useCallback((root: SoftkeyLayer) => {
    setMfdSoftkeyStack([root]);
  }, []);

  /**
   * Helper function to get currently visible softkeys.
   * Logic:
   * 1. If there's a softkey stack (e.g. pushed by a button), use the top layer.
   * 2. Otherwise:
   *    - returns softkeys defined in the active page's PageDefinition.
   */
  const getVisibleSoftkeys = useCallback((): SoftkeyLayer => {
    if (mfdSoftkeyStack.length > 0) {
      return mfdSoftkeyStack[mfdSoftkeyStack.length - 1];
    }

    const currentGroup = mfdModalPage || mfdPageGroup;
    const pageIdx = mfdGroupSelections[currentGroup];
    const pageDef = MFD_PAGES[currentGroup][pageIdx];
    const baseKeys = pageDef.softkeys?.() ?? [];
    const keys: SoftkeyLayer = Array(12).fill({});
    baseKeys.forEach((k, i) => {
      keys[i] = k;
    });
    return keys;
  }, [mfdSoftkeyStack, mfdModalPage, mfdPageGroup, mfdGroupSelections]);

  const nextMfdPageGroup = useCallback(() => {
    if (mfdModalPage) return;
    setMfdPageGroup((prev) => {
      const idx = groups.indexOf(prev);
      const nextIdx = (idx + 1) % groups.length;
      return groups[nextIdx];
    });
  }, [mfdModalPage]);

  const prevMfdPageGroup = useCallback(() => {
    if (mfdModalPage) return;
    setMfdPageGroup((prev) => {
      const idx = groups.indexOf(prev);
      const prevIdx = (idx - 1 + groups.length) % groups.length;
      return groups[prevIdx];
    });
  }, [mfdModalPage]);

  const nextMfdPageSelection = useCallback(() => {
    setMfdGroupSelections((prev) => {
      const currentGroup = mfdModalPage || mfdPageGroup;
      return {
        ...prev,
        [currentGroup]: (prev[currentGroup] + 1) % MFD_PAGES[currentGroup].length,
      };
    });
  }, [mfdModalPage, mfdPageGroup]);

  const prevMfdPageSelection = useCallback(() => {
    setMfdGroupSelections((prev) => {
      const currentGroup = mfdModalPage || mfdPageGroup;
      return {
        ...prev,
        [currentGroup]:
          (prev[currentGroup] - 1 + MFD_PAGES[currentGroup].length) %
          MFD_PAGES[currentGroup].length,
      };
    });
  }, [mfdModalPage, mfdPageGroup]);

  const setMfdPageSelection = useCallback(
    (index: number) => {
      setMfdGroupSelections((prev) => {
        const currentGroup = mfdModalPage || mfdPageGroup;
        return {
          ...prev,
          [currentGroup]: index,
        };
      });
    },
    [mfdModalPage, mfdPageGroup]
  );

  const toggleMfdModal = useCallback((modal: MFDPageGroup) => {
    setMfdModalPage((prev) => {
      if (prev === modal) return null;
      return modal;
    });
  }, []);

  return (
    <PageStateContext.Provider
      value={{
        mfdPageGroup,
        mfdPageSelection: mfdGroupSelections[mfdModalPage || mfdPageGroup],
        mfdModalPage,
        mfdSoftkeyStack,
        setMfdPageGroup,
        nextMfdPageGroup,
        prevMfdPageGroup,
        nextMfdPageSelection,
        prevMfdPageSelection,
        setMfdPageSelection,
        toggleMfdModal,
        pushSoftkeys,
        popSoftkeys,
        resetSoftkeys,
        onMfdRangeKnob,
        setOnMfdRangeKnob,
        onMfdJoystickPush,
        setOnMfdJoystickPush,
        onMfdFmsOuter,
        setOnMfdFmsOuter,
        onMfdFmsInner,
        setOnMfdFmsInner,
        onMfdEnt,
        setOnMfdEnt,
        onMfdClr,
        setOnMfdClr,
        onMfdCrsr,
        setOnMfdCrsr,
        getVisibleSoftkeys,
      }}
    >
      {children}
    </PageStateContext.Provider>
  );
};
