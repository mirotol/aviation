import React from 'react';
import { DisplayId, KeyId, KnobId } from '../../avionics/core/bezel';
import { dispatchBezelEvent } from '../../avionics/cockpit';
import { useActiveKey } from '../../avionics/hooks';
import { Knob } from './Knob';
import { BezelButton } from './BezelButton';

/** A bezel knob that publishes its turns and pushes as bezel events. */
export const BezelKnob: React.FC<{
  display: DisplayId;
  knob: KnobId;
  label: string;
  isSingle?: boolean;
}> = ({ display, knob, label, isSingle }) => (
  <Knob
    id={`${display}_${knob}`}
    label={label}
    isSingle={isSingle}
    onTurn={(ring, dir) => dispatchBezelEvent({ type: 'knobTurn', display, knob, ring, dir })}
    onPush={() => dispatchBezelEvent({ type: 'knobPush', display, knob })}
  />
);

/** A bezel key that publishes presses and lights up while its window is open. */
export const BezelKey: React.FC<{
  display: DisplayId;
  keyId: KeyId;
  label: React.ReactNode;
  variant?: 'small';
}> = ({ display, keyId, label, variant }) => {
  const activeKey = useActiveKey(display);
  return (
    <BezelButton
      id={`${display}_${keyId}`}
      label={label}
      variant={variant}
      className={activeKey === keyId ? 'active' : ''}
      onClick={() => dispatchBezelEvent({ type: 'key', display, key: keyId })}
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
