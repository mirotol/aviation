import React from 'react';
import NavigationDisplay from './NavigationDisplay';
import type { NavPoint } from '../../../providers/WebSocketContext';
import '../styles/InfoPages.css';

/** A titled box of a WPT or NRST page ("Nearest VOR", "Information", "Frequency", …). */
export const InfoBox: React.FC<{ title: string; children: React.ReactNode }> = ({
  title,
  children,
}) => (
  <div className="info-box">
    <div className="info-box-title">{title}</div>
    {children}
  </div>
);

/**
 * A WPT, NRST or FPL page: the navigation map with the page's boxes beside it. `preview` draws a
 * flight plan on the map besides the active one.
 */
export const InfoPageLayout: React.FC<{
  children: React.ReactNode;
  preview?: readonly NavPoint[];
}> = ({ children, preview }) => (
  <div className="info-page">
    <div className="info-page-map">
      <NavigationDisplay preview={preview} />
    </div>
    <div className="info-page-panel">{children}</div>
  </div>
);

/** A value with a small unit, as the G1000 prints "12.0NM" or "1073FT". */
export const WithUnit: React.FC<{ value: string; unit: string }> = ({ value, unit }) => (
  <span>
    {value}
    <span className="info-unit">{unit}</span>
  </span>
);
