import React from 'react';
import '../styles/EngineDisplay.css';
import { eis } from '../../../avionics/cockpit';
import { useStore } from '../../../avionics/core/store';
import { useFlightData } from '../../../avionics/telemetry';
import {
  EIS_GAUGES,
  EisGauge,
  gaugeAlert,
  gaugeFraction,
  GaugeBand,
} from '../../../avionics/aircraft';
import type { EngineData } from '../../../providers/WebSocketContext';

/**
 * The EIS strip on the left of the MFD: the Engine Display, or the Engine System Display after the
 * Engine > System softkey (NXi Pilot's Guide 190-02177-00, Fig. 3-3, Model 172S). A source without
 * engine data (a recorded flight) shows a red X, as the G1000 does for invalid data.
 */

const WIDTH = 150;
const HEIGHT = 690;
const BAR_LEFT = 12;
const BAR_RIGHT = 138;

const BAND_COLORS: Record<GaugeBand['color'], string> = {
  green: 'var(--eis-green)',
  yellow: 'var(--eis-yellow)',
  red: 'var(--eis-red)',
};

const alertClass = (gauge: EisGauge, value: number) => {
  const alert = gaugeAlert(gauge, value);
  return alert ? `eis-${alert}` : '';
};

// --- RPM dial ----------------------------------------------------------------------------------

/** The dial sweeps 220 degrees, from lower left (0) over the top to lower right (3000 RPM). */
const DIAL = { cx: 75, cy: 66, r: 56, start: 200, sweep: 220 } as const;

const dialPoint = (fraction: number, radius: number = DIAL.r) => {
  const angle = ((DIAL.start - fraction * DIAL.sweep) * Math.PI) / 180;
  return { x: DIAL.cx + radius * Math.cos(angle), y: DIAL.cy - radius * Math.sin(angle) };
};

const dialArc = (from: number, to: number, radius: number) => {
  const a = dialPoint(from, radius);
  const b = dialPoint(to, radius);
  const large = (to - from) * DIAL.sweep > 180 ? 1 : 0;
  return `M ${a.x} ${a.y} A ${radius} ${radius} 0 ${large} 1 ${b.x} ${b.y}`;
};

const RpmDial: React.FC<{ rpm: number }> = ({ rpm }) => {
  const gauge = EIS_GAUGES.rpm;
  const tip = dialPoint(gaugeFraction(gauge, rpm), DIAL.r - 6);
  const base = dialPoint(gaugeFraction(gauge, rpm), 14);
  return (
    <g className="eis-rpm">
      <path d={dialArc(0, 1, DIAL.r)} className="eis-scale-line" />
      {gauge.bands.map((b) => (
        <path
          key={b.from}
          d={dialArc(gaugeFraction(gauge, b.from), gaugeFraction(gauge, b.to), DIAL.r - 3)}
          stroke={BAND_COLORS[b.color]}
          strokeWidth={6}
          fill="none"
        />
      ))}
      <line x1={base.x} y1={base.y} x2={tip.x} y2={tip.y} className="eis-needle" />
      <text x={DIAL.cx} y={DIAL.cy + 6} className="eis-label eis-small">
        RPM
      </text>
      <text x={DIAL.cx} y={DIAL.cy + 38} className={`eis-value eis-big ${alertClass(gauge, rpm)}`}>
        {Math.round(rpm / 10) * 10}
      </text>
      <text x={14} y={DIAL.cy + 40} className="eis-label eis-tiny">
        0
      </text>
      <text x={136} y={DIAL.cy + 40} className="eis-label eis-tiny">
        3000
      </text>
    </g>
  );
};

// --- Horizontal bar gauges ---------------------------------------------------------------------

const barX = (gauge: EisGauge, value: number) =>
  BAR_LEFT + gaugeFraction(gauge, value) * (BAR_RIGHT - BAR_LEFT);

/** The scale line with its coloured bands and ticks; `y` is the baseline. */
const BarScale: React.FC<{ gauge: EisGauge; y: number }> = ({ gauge, y }) => (
  <g>
    {gauge.bands.map((b) => (
      <rect
        key={b.from}
        x={barX(gauge, b.from)}
        y={y - 6}
        width={barX(gauge, b.to) - barX(gauge, b.from)}
        height={6}
        fill={BAND_COLORS[b.color]}
      />
    ))}
    <line x1={BAR_LEFT} y1={y} x2={BAR_RIGHT} y2={y} className="eis-scale-line" />
    {gauge.ticks.map((t) => (
      <line
        key={t}
        x1={barX(gauge, t)}
        y1={y}
        x2={barX(gauge, t)}
        y2={y - (t === gauge.min || t === gauge.max ? 10 : 6)}
        className="eis-scale-line"
      />
    ))}
  </g>
);

/** A pointer above (pointing down) or below (pointing up) the scale, with an optional letter. */
const Pointer: React.FC<{
  x: number;
  y: number;
  below?: boolean;
  mark?: string;
  alert?: string;
}> = ({ x, y, below = false, mark, alert = '' }) => {
  const d = below
    ? `M ${x} ${y} L ${x - 5} ${y + 6} L ${x - 5} ${y + 16} L ${x + 5} ${y + 16} L ${x + 5} ${y + 6} Z`
    : `M ${x} ${y} L ${x - 5} ${y - 6} L ${x - 5} ${y - 16} L ${x + 5} ${y - 16} L ${x + 5} ${y - 6} Z`;
  return (
    <g>
      <path d={d} className={`eis-pointer ${alert}`} />
      {mark && (
        <text x={x} y={below ? y + 14 : y - 7} className="eis-pointer-mark">
          {mark}
        </text>
      )}
    </g>
  );
};

const BarGauge: React.FC<{
  label: string;
  gauge: EisGauge;
  value: number;
  y: number;
  mark?: string;
  scaleLabels?: readonly [string, string];
}> = ({ label, gauge, value, y, mark, scaleLabels }) => {
  const baseline = y + 40;
  return (
    <g>
      <text x={WIDTH / 2} y={y + 14} className="eis-label">
        {label}
      </text>
      <BarScale gauge={gauge} y={baseline} />
      <Pointer x={barX(gauge, value)} y={baseline} mark={mark} alert={alertClass(gauge, value)} />
      {scaleLabels && (
        <g className="eis-tiny">
          <text x={BAR_LEFT} y={baseline + 14} className="eis-label eis-tiny">
            {scaleLabels[0]}
          </text>
          <text x={BAR_RIGHT} y={baseline + 14} className="eis-label eis-tiny">
            {scaleLabels[1]}
          </text>
        </g>
      )}
    </g>
  );
};

/** Fuel quantity: one scale, the left tank's pointer above it and the right tank's below. */
const FuelQuantityGauge: React.FC<{ left: number; right: number; y: number }> = ({
  left,
  right,
  y,
}) => {
  const gauge = EIS_GAUGES.fuelQuantity;
  const baseline = y + 42;
  return (
    <g>
      <text x={WIDTH / 2} y={y + 14} className="eis-label">
        Fuel QTY GAL
      </text>
      <BarScale gauge={gauge} y={baseline} />
      <Pointer x={barX(gauge, left)} y={baseline - 1} mark="L" alert={alertClass(gauge, left)} />
      <Pointer
        x={barX(gauge, right)}
        y={baseline + 1}
        below
        mark="R"
        alert={alertClass(gauge, right)}
      />
      {(
        [
          [0, '0'],
          [10, '10'],
          [20, '20'],
          [gauge.max, 'F'],
        ] as const
      ).map(([value, text]) => (
        <text key={text} x={barX(gauge, value)} y={baseline + 32} className="eis-label eis-tiny">
          {text}
        </text>
      ))}
    </g>
  );
};

// --- Text rows ---------------------------------------------------------------------------------

const Row: React.FC<{ label: string; value: string; y: number; alert?: string }> = ({
  label,
  value,
  y,
  alert = '',
}) => (
  <g>
    <text x={8} y={y} className="eis-label eis-left">
      {label}
    </text>
    <text x={142} y={y} className={`eis-value eis-right ${alert}`}>
      {value}
    </text>
  </g>
);

const SectionTitle: React.FC<{ title: string; y: number }> = ({ title, y }) => (
  <g>
    <line x1={8} y1={y - 5} x2={38} y2={y - 5} className="eis-scale-line" />
    <text x={WIDTH / 2} y={y} className="eis-label">
      {title}
    </text>
    <line x1={112} y1={y - 5} x2={142} y2={y - 5} className="eis-scale-line" />
  </g>
);

const Electrical: React.FC<{ engine: EngineData; y: number }> = ({ engine, y }) => {
  const amps = (a: number) => `${a >= 0 ? '+' : ''}${a.toFixed(0)}`;
  return (
    <g>
      <SectionTitle title="Electrical" y={y} />
      <text x={WIDTH / 2} y={y + 24} className="eis-label">
        <tspan x={22}>M</tspan>
        <tspan x={WIDTH / 2}>Bus</tspan>
        <tspan x={128}>E</tspan>
      </text>
      <text x={WIDTH / 2} y={y + 48} className="eis-value">
        <tspan x={24}>{engine.mainBusVolts.toFixed(1)}</tspan>
        <tspan x={WIDTH / 2} className="eis-label eis-small">
          Volts
        </tspan>
        <tspan x={126}>{engine.essentialBusVolts.toFixed(1)}</tspan>
      </text>
      <text x={WIDTH / 2} y={y + 72} className="eis-label">
        <tspan x={22}>M</tspan>
        <tspan x={WIDTH / 2}>Battery</tspan>
        <tspan x={128}>S</tspan>
      </text>
      <text x={WIDTH / 2} y={y + 96} className="eis-value">
        <tspan x={24}>{amps(engine.mainBatteryAmps)}</tspan>
        <tspan x={WIDTH / 2} className="eis-label eis-small">
          Amps
        </tspan>
        <tspan x={126}>{amps(engine.standbyBatteryAmps)}</tspan>
      </text>
    </g>
  );
};

// --- The two displays --------------------------------------------------------------------------

const EngineDisplayPage: React.FC<{ engine: EngineData }> = ({ engine }) => (
  <>
    <RpmDial rpm={engine.rpm} />
    <BarGauge
      label="FFLOW GPH"
      gauge={EIS_GAUGES.fuelFlow}
      value={engine.fuelFlowGph}
      y={118}
      scaleLabels={['0', '20']}
    />
    <BarGauge
      label="Oil PRES"
      gauge={EIS_GAUGES.oilPressure}
      value={engine.oilPressurePsi}
      y={180}
    />
    <BarGauge
      label="Oil TEMP"
      gauge={EIS_GAUGES.oilTemperature}
      value={engine.oilTemperatureF}
      y={232}
    />
    <BarGauge label="EGT" gauge={EIS_GAUGES.egt} value={engine.egtF} y={284} mark="1" />
    <BarGauge label="VAC" gauge={EIS_GAUGES.vacuum} value={engine.vacuumInHg} y={336} />
    <FuelQuantityGauge left={engine.fuelLeftGal} right={engine.fuelRightGal} y={392} />
    <Row label="ENG HRS" value={engine.engineHours.toFixed(1).padStart(6, '0')} y={500} />
    <Electrical engine={engine} y={540} />
  </>
);

const EngineSystemDisplayPage: React.FC<{ engine: EngineData }> = ({ engine }) => {
  const { fuelUsedGal, fuelRemainingGal } = useStore(eis.store, (s) => s);
  return (
    <>
      <RpmDial rpm={engine.rpm} />
      <Row
        label="Oil PSI"
        value={engine.oilPressurePsi.toFixed(1)}
        y={150}
        alert={alertClass(EIS_GAUGES.oilPressure, engine.oilPressurePsi)}
      />
      <Row
        label="Oil °F"
        value={engine.oilTemperatureF.toFixed(0)}
        y={186}
        alert={alertClass(EIS_GAUGES.oilTemperature, engine.oilTemperatureF)}
      />
      <SectionTitle title="Fuel Calc" y={232} />
      <Row label="FFLOW GPH" value={engine.fuelFlowGph.toFixed(1)} y={268} />
      <Row label="GAL Used" value={fuelUsedGal.toFixed(1)} y={304} />
      <Row label="GAL REM" value={fuelRemainingGal.toFixed(0)} y={340} />
      <FuelQuantityGauge left={engine.fuelLeftGal} right={engine.fuelRightGal} y={370} />
      <Electrical engine={engine} y={540} />
    </>
  );
};

export const EngineDisplay: React.FC = () => {
  const engine = useFlightData()?.engine ?? null;
  const display = useStore(eis.store, (s) => s.display);
  return (
    <div className="engine-display">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio="xMidYMin meet"
        role="img"
        aria-label={display === 'SYSTEM' ? 'Engine System Display' : 'Engine Display'}
      >
        {engine === null ? (
          <g className="eis-invalid">
            <line x1={10} y1={10} x2={WIDTH - 10} y2={HEIGHT - 10} />
            <line x1={WIDTH - 10} y1={10} x2={10} y2={HEIGHT - 10} />
          </g>
        ) : display === 'SYSTEM' ? (
          <EngineSystemDisplayPage engine={engine} />
        ) : (
          <EngineDisplayPage engine={engine} />
        )}
      </svg>
    </div>
  );
};
