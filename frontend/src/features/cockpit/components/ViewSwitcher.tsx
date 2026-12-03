import React from 'react';
import type { CockpitView, CockpitViewPreference } from '../hooks/useCockpitCamera';
import { VIEW_SHORTCUTS } from '../hooks/useCockpitViewPreference';
import { FULLSCREEN_SHORTCUT, isFullscreenSupported } from '../hooks/useFullscreen';
import { HIDE_CONTROLS_SHORTCUT } from '../hooks/useHideControls';
import '../styles/ViewSwitcher.css';

const OPTIONS: { view: CockpitView; label: string; title: string }[] = [
  { view: 'pfd', label: 'PFD', title: 'Show the PFD' },
  { view: 'mfd', label: 'MFD', title: 'Show the MFD' },
  { view: 'both', label: 'PFD + MFD', title: 'Show both displays side by side' },
];

const shortcutFor = (view: CockpitView) =>
  Object.keys(VIEW_SHORTCUTS).find((key) => VIEW_SHORTCUTS[key] === view);

interface ViewSwitcherProps {
  /** The view on screen (with 'auto' resolved). */
  view: CockpitView;
  preference: CockpitViewPreference;
  onChange: (preference: CockpitViewPreference) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onHideControls: () => void;
}

/** Four corner brackets, pointing out to enter full screen and in to leave it. */
const FullscreenIcon: React.FC<{ exit: boolean }> = ({ exit }) => (
  <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
    <path
      d={exit ? 'M6 1v5H1M10 1v5h5M6 15v-5H1M10 15v-5h5' : 'M1 6V1h5M15 6V1h-5M1 10v5h5M15 10v5h-5'}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    />
  </svg>
);

/** An eye with a stroke through it. */
const HideIcon: React.FC = () => (
  <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
    <path
      d="M1 8s2.5-5 7-5 7 5 7 5-2.5 5-7 5-7-5-7-5z"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    />
    <circle cx="8" cy="8" r="2" fill="currentColor" />
    <path d="M2 14L14 2" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

export const ViewSwitcher: React.FC<ViewSwitcherProps> = ({
  view,
  preference,
  onChange,
  isFullscreen,
  onToggleFullscreen,
  onHideControls,
}) => (
  <div className="view-switcher" data-sim-chrome role="group" aria-label="Cockpit view">
    {OPTIONS.map((option) => (
      <button
        key={option.view}
        type="button"
        className={`view-switcher-btn ${view === option.view ? 'engaged' : ''}`}
        aria-pressed={view === option.view}
        title={`${option.title} (${shortcutFor(option.view)})`}
        onClick={() => onChange(option.view)}
      >
        {option.label}
      </button>
    ))}
    <button
      type="button"
      className={`view-switcher-btn view-switcher-auto ${preference === 'auto' ? 'engaged' : ''}`}
      aria-pressed={preference === 'auto'}
      title="Pick the view from the screen size"
      onClick={() => onChange('auto')}
    >
      AUTO
    </button>
    {isFullscreenSupported() && (
      <button
        type="button"
        className={`view-switcher-btn view-switcher-mode view-switcher-icon ${isFullscreen ? 'engaged' : ''}`}
        aria-pressed={isFullscreen}
        aria-label="Full screen"
        title={
          isFullscreen
            ? `Leave full screen (${FULLSCREEN_SHORTCUT.toUpperCase()} or Esc)`
            : `Full screen (${FULLSCREEN_SHORTCUT.toUpperCase()})`
        }
        onClick={onToggleFullscreen}
      >
        <FullscreenIcon exit={isFullscreen} />
      </button>
    )}
    <button
      type="button"
      // Set apart from AUTO by the full-screen button, or on its own where there is none.
      className={`view-switcher-btn view-switcher-icon ${isFullscreenSupported() ? '' : 'view-switcher-mode'}`}
      aria-label="Hide controls"
      title={`Hide the controls, leaving only the displays (${HIDE_CONTROLS_SHORTCUT.toUpperCase()})`}
      onClick={onHideControls}
    >
      <HideIcon />
    </button>
  </div>
);
