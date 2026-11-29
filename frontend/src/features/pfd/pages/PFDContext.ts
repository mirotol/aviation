import { createContext, useContext } from 'react';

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

export type PFDMenuMode = 'SETUP' | 'DIRECT_TO' | 'FPL' | 'PROC';

export interface PFDContextType {
  // PFD State
  pfdPageSelection: number;
  /** Stack of softkey layers for PFD. Last element is the current one. */
  pfdSoftkeyStack: SoftkeyLayer[];

  // Menu State
  pfdMenuMode: PFDMenuMode | null;

  // Knob Handlers
  onPfdFmsOuter?: (dir: 'inc' | 'dec') => void;
  setOnPfdFmsOuter: (handler: ((dir: 'inc' | 'dec') => void) | undefined) => void;
  onPfdFmsInner?: (dir: 'inc' | 'dec') => void;
  setOnPfdFmsInner: (handler: ((dir: 'inc' | 'dec') => void) | undefined) => void;
  onPfdEnt?: () => void;
  setOnPfdEnt: (handler: (() => void) | undefined) => void;
  onPfdClr?: () => void;
  setOnPfdClr: (handler: (() => void) | undefined) => void;

  // Actions
  setPfdPageSelection: (index: number) => void;
  pushSoftkeys: (layer: SoftkeyLayer) => void;
  popSoftkeys: () => void;
  resetSoftkeys: (root: SoftkeyLayer) => void;
  getVisibleSoftkeys: () => SoftkeyLayer;
  togglePfdMenu: (mode: PFDMenuMode) => void;
  closePfdMenu: () => void;
}

export const PFDContext = createContext<PFDContextType | null>(null);

export const usePFDContext = () => {
  const context = useContext(PFDContext);
  if (!context) throw new Error('usePFDContext must be used within PFDProvider');
  return context;
};
