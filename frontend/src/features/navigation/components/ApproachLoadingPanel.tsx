import React, { useState } from 'react';
import { DisplayId } from '../../../avionics/core/bezel';
import { useStore } from '../../../avionics/core/store';
import { useInputLayer } from '../../../avionics/hooks';
import { approachLoadingDeps } from '../../../avionics/cockpit';
import { createApproachLoading } from '../../../avionics/fms/approachLoading';
import { approachListName, formatLegAltitude, roleSuffix } from '../../../avionics/fms/approach';
import { legData } from '../../../avionics/fms/flightPlan';
import { formatNavFrequency } from '../../../avionics/navRadios';
import { toCourse } from '../../../avionics/cdi';
import '../styles/Procedures.css';

const three = (deg: number) => String(toCourse(deg)).padStart(3, '0');

/**
 * Approach loading (Pilot's Guide Fig. 5-77): Airport, Approach, Transition, Primary Frequency,
 * Sequence and Load?/Activate?. Behaviour is in avionics/fms/approachLoading; this only draws it.
 * The MFD shows it on the Approach Loading Page, the PFD in its Procedures window.
 */
export const ApproachLoadingPanel: React.FC<{ display: DisplayId }> = ({ display }) => {
  const [loading] = useState(() => createApproachLoading(approachLoadingDeps(display)));
  useInputLayer(display, loading.handle);
  const s = useStore(loading.store, (state) => state);
  const approach = loading.selected(s);
  const procedure = s.approaches[s.approachIndex] ?? null;
  const legs = approach?.legs ?? [];
  const legInfo = legData(legs.map((leg) => leg.fix));

  const field = (name: typeof s.cursor) =>
    s.cursor === name && s.list === 'none' ? 'focused' : '';

  const airportField = s.entry ? (
    <span className="proc-field entry">
      {s.entry.query.split('').map((c, i) => (
        <span key={i} className={i === s.entry!.charIndex ? 'proc-char-cursor' : ''}>
          {c === ' ' ? '_' : c}
        </span>
      ))}
    </span>
  ) : (
    <span className={`proc-field ${field('airport')}`}>{loading.shownAirport(s) || '_____'}</span>
  );

  const list =
    s.list === 'approach'
      ? s.approaches.map(approachListName)
      : s.list === 'transition'
        ? (procedure?.transitions.map((t) => t.name) ?? [])
        : [];

  return (
    <div className={`proc-loading ${display === 'PFD' ? 'proc-window' : ''}`}>
      {display === 'PFD' && <div className="proc-title">Approach Loading</div>}
      <fieldset className="proc-group">
        <legend>Airport</legend>
        {airportField}
      </fieldset>

      <fieldset className="proc-group proc-has-list">
        <legend>Approach</legend>
        <span className={`proc-field ${field('approach')}`}>
          {procedure
            ? approachListName(procedure)
            : s.fetching
              ? ''
              : s.airport
                ? 'No Approaches'
                : ''}
        </span>
        {s.list === 'approach' && <ProcList items={list} index={s.listIndex} />}
      </fieldset>

      <fieldset className="proc-group proc-has-list">
        <legend>Transition</legend>
        <span className={`proc-field ${field('transition')}`}>
          {approach?.transition ? `${approach.transition} iaf` : ''}
        </span>
        {s.list === 'transition' && <ProcList items={list} index={s.listIndex} />}
      </fieldset>

      <fieldset className="proc-group">
        <legend>Primary Frequency</legend>
        <span className="proc-frequency">
          {/* A GPS approach has no primary frequency (inferred: the field is left blank). */}
          {procedure
            ? procedure.frequencyKhz !== null
              ? `${formatNavFrequency(procedure.frequencyKhz)}  ${procedure.localizerIdent ?? ''}`
              : ''
            : '___.__'}
        </span>
      </fieldset>

      <fieldset className="proc-group">
        <legend>Sequence</legend>
        <div className="proc-sequence">
          {legs.map((leg, i) => {
            const info = legInfo[i];
            return (
              <div
                key={`${leg.fix.ident}-${i}`}
                className={`proc-leg ${leg.missed ? 'missed' : ''}`}
              >
                <span className="proc-leg-ident">
                  {leg.fix.ident} <span className="proc-role">{roleSuffix(leg.role)}</span>
                </span>
                <span>{info ? `${three(info.dtk)}°` : ''}</span>
                <span>{info ? `${info.distance.toFixed(1)}NM` : ''}</span>
                <span className="proc-leg-alt">{formatLegAltitude(leg)}</span>
              </div>
            );
          })}
        </div>
      </fieldset>

      <div className="proc-actions">
        <span className={`proc-action ${field('load')}`}>Load?</span>
        <span className="dim">or</span>
        <span className={`proc-action ${field('activate')}`}>Activate?</span>
      </div>
    </div>
  );
};

const ProcList: React.FC<{ items: readonly string[]; index: number }> = ({ items, index }) => (
  <div className="proc-list">
    {items.map((item, i) => (
      <div key={item} className={`proc-list-item ${i === index ? 'focused' : ''}`}>
        {item}
      </div>
    ))}
  </div>
);
