import React from 'react';

/**
 * One drum of a rolling number gauge, drawn in SVG: the digit at `position` (see
 * avionics/pfd/rollingDigits) centred on y = 0, with the next digits above and below, each
 * `spacing` apart. The caller clips it to its window. `label` turns a drum index into its text,
 * for leading blanks and the altimeter's 00–80 tens.
 */
export function RollingDrum({
  x,
  position,
  spacing,
  label,
  className,
}: {
  x: number;
  position: number;
  spacing: number;
  label: (index: number) => string;
  className?: string;
}) {
  const base = Math.floor(position);
  const indices = [base - 2, base - 1, base, base + 1, base + 2];
  return (
    <g className={className}>
      {indices.map((i) => (
        <text
          key={i}
          x={x}
          y={(position - i) * spacing}
          textAnchor="middle"
          dominantBaseline="central"
        >
          {label(i)}
        </text>
      ))}
    </g>
  );
}
