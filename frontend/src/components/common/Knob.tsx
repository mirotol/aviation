import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Direction } from '../../avionics/core/bezel';
import './styles/Knob.css';

interface KnobProps {
  id?: string;
  size?: 'small' | 'large';
  /** Printed above the knob. */
  label?: string;
  /** Printed below the knob, e.g. what pushing it does. */
  caption?: React.ReactNode;
  /** A single knob has no inner ring; turning it reports the outer ring. */
  isSingle?: boolean;
  onTurn?: (ring: 'outer' | 'inner', dir: Direction) => void;
  onPush?: () => void;
}

// Visual rotation per step: 36° means 10 steps for a full turn.
const ROTATION_STEP = 36;
// Ignore wheel events closer together than this, so high-precision mice and touchpads don't
// produce several steps per notch.
const WHEEL_THROTTLE_MS = 50;

/**
 * A rotary knob turned with the mouse wheel. Dual knobs have an outer and an inner ring.
 *
 * Wheel listeners are attached natively with `passive: false`: React registers wheel listeners
 * as passive, which makes `preventDefault()` fail and lets the page scroll while turning a knob.
 */
export const Knob: React.FC<KnobProps> = ({
  id,
  size = 'large',
  label,
  caption,
  isSingle = false,
  onTurn,
  onPush,
}) => {
  const [hoverRing, setHoverRing] = useState<'outer' | 'inner' | null>(null);
  const [outerRotation, setOuterRotation] = useState(0);
  const [innerRotation, setInnerRotation] = useState(0);

  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const lastWheelTime = useRef(0);
  const onTurnRef = useRef(onTurn);
  useLayoutEffect(() => {
    onTurnRef.current = onTurn;
  });

  useEffect(() => {
    const handleWheel = (ring: 'outer' | 'inner') => (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const now = Date.now();
      if (now - lastWheelTime.current < WHEEL_THROTTLE_MS) return;
      lastWheelTime.current = now;

      const dir: Direction = e.deltaY < 0 ? 'inc' : 'dec';
      const delta = dir === 'inc' ? ROTATION_STEP : -ROTATION_STEP;
      if (ring === 'outer') setOuterRotation((r) => r + delta);
      else setInnerRotation((r) => r + delta);
      onTurnRef.current?.(ring, dir);
    };

    const outer = outerRef.current;
    const inner = innerRef.current;
    const onOuter = handleWheel('outer');
    const onInner = handleWheel('inner');
    outer?.addEventListener('wheel', onOuter, { passive: false });
    inner?.addEventListener('wheel', onInner, { passive: false });
    return () => {
      outer?.removeEventListener('wheel', onOuter);
      inner?.removeEventListener('wheel', onInner);
    };
  }, [isSingle]);

  return (
    <div className={`bezel-knob-container ${size}`} data-knob-id={id}>
      {label && <div className="knob-label">{label}</div>}
      <div
        ref={outerRef}
        className={`bezel-knob outer-ring ${hoverRing === 'outer' ? 'hover' : ''}`}
        onMouseEnter={() => setHoverRing('outer')}
        onMouseLeave={() => setHoverRing(null)}
        onClick={() => onPush?.()}
        style={{ '--knob-rotation': `${outerRotation}deg` } as React.CSSProperties}
      >
        <div className="knob-indicator outer" />

        {!isSingle && (
          <div
            ref={innerRef}
            className={`inner-ring ${hoverRing === 'inner' ? 'hover' : ''}`}
            onMouseEnter={() => setHoverRing('inner')}
            onMouseLeave={() => setHoverRing('outer')}
            onClick={(e) => {
              e.stopPropagation();
              onPush?.();
            }}
            style={
              {
                '--inner-rotation': `${innerRotation}deg`,
                '--knob-rotation': `${outerRotation}deg`,
              } as React.CSSProperties
            }
          >
            <div className="knob-indicator inner" />
          </div>
        )}
      </div>

      {caption && <div className="knob-caption">{caption}</div>}
    </div>
  );
};
