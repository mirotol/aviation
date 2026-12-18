import React, { useEffect, useRef } from 'react';
import { DisplayId, KEY_HOLD_MS, KeyId, KnobId } from '../../avionics/core/bezel';
import { dispatchBezelEvent } from '../../avionics/cockpit';
import { useActiveKey } from '../../avionics/hooks';
import { Knob } from './Knob';
import { BezelButton } from './BezelButton';

/**
 * Bezel print for a knob push function, as on the NXi bezel: a small "PUSH" over the function,
 * optionally after the knob's name (e.g. "VOL PUSH ID").
 */
export const PushPrint: React.FC<{ name?: string; push: string }> = ({ name, push }) => (
  <>
    {name && <span>{name}</span>}
    <span className="bezel-print-push">
      <small>PUSH</small>
      <span>{push}</span>
    </span>
  </>
);

/** A bezel knob that publishes its turns and pushes as bezel events. */
export const BezelKnob: React.FC<{
  display: DisplayId;
  knob: KnobId;
  /** Printed above the knob. */
  label?: string;
  /** Printed below the knob. */
  caption?: React.ReactNode;
  isSingle?: boolean;
}> = ({ display, knob, label, caption, isSingle }) => (
  <Knob
    id={`${display}_${knob}`}
    label={label}
    caption={caption}
    isSingle={isSingle}
    onTurn={(ring, dir) => dispatchBezelEvent({ type: 'knobTurn', display, knob, ring, dir })}
    onPush={() => dispatchBezelEvent({ type: 'knobPush', display, knob })}
  />
);

/**
 * A bezel key that publishes presses and lights up while its window is open. A key with a hold
 * function (`KEY_HOLD_MS`) publishes `keyHold` once held long enough, and then no press.
 */
export const BezelKey: React.FC<{
  display: DisplayId;
  keyId: KeyId;
  label: React.ReactNode;
  variant?: 'small';
}> = ({ display, keyId, label, variant }) => {
  const activeKey = useActiveKey(display);
  const holdMs = KEY_HOLD_MS[keyId];
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);
  const release = () => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => release, []);
  const holdHandlers =
    holdMs === undefined
      ? {}
      : {
          onPointerDown: () => {
            release();
            held.current = false;
            timer.current = setTimeout(() => {
              timer.current = null;
              held.current = true;
              dispatchBezelEvent({ type: 'keyHold', display, key: keyId });
            }, holdMs);
          },
          onPointerUp: release,
        };
  return (
    <BezelButton
      id={`${display}_${keyId}`}
      label={label}
      variant={variant}
      className={activeKey === keyId ? 'active' : ''}
      onClick={() => {
        if (held.current) held.current = false;
        else dispatchBezelEvent({ type: 'key', display, key: keyId });
      }}
      {...holdHandlers}
    />
  );
};

export const DoubleArrowIcon = () => (
  <svg width="24" height="14" viewBox="0 0 24 14" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path
      d="M 6 2 L 1 7 L 6 12"
      stroke="white"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M 1 7 L 23 7" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
    <path
      d="M 18 2 L 23 7 L 18 12"
      stroke="white"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/** The Direct-to key symbol: a D crossed by an arrow. */
export const DirectToIcon = () => (
  <svg width="26" height="14" viewBox="0 0 26 14" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path
      d="M 8 2 L 12 2 A 5 5 0 0 1 12 12 L 8 12 Z"
      stroke="white"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <path d="M 2 7 L 23 7" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M 19 3.5 L 24 7 L 19 10.5 Z" fill="white" />
  </svg>
);
