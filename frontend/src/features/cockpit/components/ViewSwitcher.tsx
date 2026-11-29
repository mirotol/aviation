import React from 'react';
import type { CockpitView, CockpitViewPreference } from '../hooks/useCockpitCamera';
import { VIEW_SHORTCUTS } from '../hooks/useCockpitViewPreference';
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
}

export const ViewSwitcher: React.FC<ViewSwitcherProps> = ({ view, preference, onChange }) => (
  <div className="view-switcher" role="group" aria-label="Cockpit view">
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
  </div>
);
