import React from 'react';
import { windControl } from '../../../avionics/cockpit';
import { useStore } from '../../../avionics/core/store';
import { useFlightData } from '../../../avionics/telemetry';
import { CustomWindFields, WIND_PRESETS } from '../../../avionics/windControl';

/**
 * The simulator's wind, in the docked control bar: Calm, Light, Strong, Shear or a Custom
 * direction and speed. Only the simulated aircraft has one; a recorded flight shows nothing here. The logic is
 * in `avionics/windControl.ts`.
 */
export const WindControl: React.FC = () => {
  const reported = useFlightData()?.simulator?.wind ?? null;
  const state = useStore(windControl.store, (s) => s);

  const active = state.pending ?? reported;
  if (active === null) return null;
  const fields = windControl.customFields();

  const field = (name: keyof CustomWindFields, label: string, unit: string, maxLength: number) => {
    const invalid = state.error?.field === name;
    return (
      <label className="wind-field">
        <input
          type="text"
          inputMode="numeric"
          className={`wind-input ${invalid ? 'is-invalid' : ''}`}
          aria-label={label}
          aria-invalid={invalid}
          title={invalid ? state.error?.message : label}
          maxLength={maxLength}
          value={fields[name]}
          onChange={(e) => windControl.editCustom(name, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') windControl.applyCustom();
          }}
          onBlur={() => {
            if (state.draft) windControl.applyCustom();
          }}
        />
        <span className="wind-unit">{unit}</span>
      </label>
    );
  };

  return (
    <>
      <div className="divider" />
      <div className="wind-control">
        <span className="speed-label" title="The simulator's wind (where it blows from)">
          Wind
        </span>
        <div className="speed-options" role="group" aria-label="Wind">
          {WIND_PRESETS.map(({ preset, label, description }) => (
            <button
              key={preset}
              className={`speed-btn wind-btn ${active.preset === preset ? 'engaged' : ''}`}
              title={description}
              aria-pressed={active.preset === preset}
              onClick={() => windControl.selectPreset(preset)}
            >
              {label}
            </button>
          ))}
        </div>
        {active.preset === 'CUSTOM' && (
          <div className="wind-custom">
            {field('direction', 'Wind direction (from), degrees', '°', 3)}
            <span className="wind-separator">/</span>
            {field('speed', 'Wind speed, knots', 'KT', 2)}
          </div>
        )}
      </div>
    </>
  );
};
