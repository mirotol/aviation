import React, { createContext, useContext } from 'react';

/**
 * MFD Page Group identifiers.
 * To add a new group (e.g., 'SYSTEM'), add it here and update MFD_PAGES.
 */
export type MFDPageGroup = 'NAV' | 'WPT' | 'AUX' | 'NRST' | 'FPL' | 'PROC';

/**
 * Configuration for a single softkey (buttons at the bottom of the screen).
 */
export interface SoftkeyConfig {
  /** Text displayed above the physical button */
  label?: string;
  /** Unique identifier for the softkey */
  id?: string;
  /** Visual status of the softkey label */
  status?: 'active' | 'inactive' | 'toggle-on' | 'toggle-off';
  /** Function called when the corresponding bezel button is pressed */
  action?: () => void;
}

/**
 * A layer of 12 softkeys representing the current state of the bottom bar.
 */
export type SoftkeyLayer = SoftkeyConfig[];

/**
 * Definition of a screen/page in the EFIS system.
 */
export interface PageDefinition {
  /** Unique ID for the page */
  id: string;
  /** Human-readable name shown in headers */
  name: string;
  /** The React component to render when this page is active */
  component: React.FC;

  /** Handler for the inner (smaller) knob rotation */
  onInnerKnob?: (dir: 'inc' | 'dec') => void;
  /** Handler for the outer (larger) knob rotation */
  onOuterKnob?: (dir: 'inc' | 'dec') => void;
  /** Handler for the ENT (Enter) button */
  onEnt?: () => void;
  /** Handler for the CLR (Clear) button */
  onClr?: () => void;

  /**
   * Function returning the base softkeys for this page.
   * If not provided, the page will have empty softkeys by default.
   */
  softkeys?: () => SoftkeyLayer;
}

export interface PageStateContextType {
  // MFD State
  /** Currently active page group on the MFD */
  mfdPageGroup: MFDPageGroup;
  /** Currently active page index within the group */
  mfdPageSelection: number;
  /** If set, shows this group as a modal (e.g. FPL or PROC) instead of the main navigation groups */
  mfdModalPage: MFDPageGroup | null;

  // MFD Softkey stack
  /** Stack of softkey layers for MFD. Overrides page-default softkeys if not empty. */
  mfdSoftkeyStack: SoftkeyLayer[];

  // Navigation Actions
  setMfdPageGroup: (group: MFDPageGroup) => void;
  /** Cycle to the next major MFD group (NAV -> WPT -> AUX -> NRST) */
  nextMfdPageGroup: () => void;
  /** Cycle to the previous major MFD group */
  prevMfdPageGroup: () => void;
  /** Cycle to the next page within the current group */
  nextMfdPageSelection: () => void;
  /** Cycle to the previous page within the current group */
  prevMfdPageSelection: () => void;
  setMfdPageSelection: (index: number) => void;
  /** Open/close a modal group like FPL or PROC */
  toggleMfdModal: (modal: MFDPageGroup) => void;

  // Softkey Stack Actions
  /** Push a new layer of softkeys (e.g., entering a sub-menu) */
  pushSoftkeys: (layer: SoftkeyLayer) => void;
  /** Remove the top layer of softkeys */
  popSoftkeys: () => void;
  /** Clear stack and set a specific root layer */
  resetSoftkeys: (root: SoftkeyLayer) => void;

  // Knob Handlers
  onMfdRangeKnob?: (dir: 'inc' | 'dec') => void;
  setOnMfdRangeKnob: (handler: ((dir: 'inc' | 'dec') => void) | undefined) => void;
  onMfdJoystickPush?: () => void;
  setOnMfdJoystickPush: (handler: (() => void) | undefined) => void;

  onMfdFmsOuter?: (dir: 'inc' | 'dec') => void;
  setOnMfdFmsOuter: (handler: ((dir: 'inc' | 'dec') => void) | undefined) => void;
  onMfdFmsInner?: (dir: 'inc' | 'dec') => void;
  setOnMfdFmsInner: (handler: ((dir: 'inc' | 'dec') => void) | undefined) => void;
  onMfdEnt?: () => void;
  setOnMfdEnt: (handler: (() => void) | undefined) => void;
  onMfdClr?: () => void;
  setOnMfdClr: (handler: (() => void) | undefined) => void;
  onMfdCrsr?: () => void;
  setOnMfdCrsr: (handler: (() => void) | undefined) => void;

  // Current Visible Softkeys
  /** Get the 12 softkeys that should be rendered right now */
  getVisibleSoftkeys: () => SoftkeyLayer;
}

export const PageStateContext = createContext<PageStateContextType | null>(null);

export const usePageContext = () => {
  const context = useContext(PageStateContext);
  if (!context) throw new Error('usePageContext must be used within PageProvider');
  return context;
};
