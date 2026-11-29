import React from 'react';
import { mfd } from '../../../avionics/cockpit';
import { useStore } from '../../../avionics/core/store';
import { currentGroup } from '../../../avionics/mfd/mfd';
import { useFlightData } from '../../../avionics/telemetry';
import { formatMetric } from '../../../utils/metricUtils';
import '../styles/MFDPageHeader.css';

interface MFDPageHeaderProps {
  title: string;
}

export const MFDPageHeader: React.FC<MFDPageHeaderProps> = ({ title }) => {
  const snapshot = useFlightData();
  const groupLabel = useStore(mfd.store, currentGroup);

  const gs = snapshot ? Math.round(snapshot.airSpeed.speed) : null;
  const trk = snapshot ? Math.round(snapshot.attitude.yaw) : null;

  return (
    <div className="mfd-page-header">
      <div className="header-section left">NAV INFO</div>

      <div className="header-section center">
        {/* TOP: NAV DATA */}
        <div className="center-row top">
          <div className="nav-metric">
            <span className="nav-label">GS</span>
            <span className="nav-value">{formatMetric(gs, 'KT', 0)}</span>
          </div>

          <div className="nav-metric">
            <span className="nav-label">DTK</span>
            <span className="nav-value">{formatMetric(null, '°', 3)}</span>
          </div>

          <div className="nav-metric">
            <span className="nav-label">TRK</span>
            <span className="nav-value">{formatMetric(trk, '°', 3)}</span>
          </div>

          <div className="nav-metric">
            <span className="nav-label">ETE</span>
            <span className="nav-value">{formatMetric(null, '', 5, '_', '__:__')}</span>
          </div>
        </div>

        {/* BOTTOM: PAGE INFO */}
        <div className="center-row bottom">
          <div className="page-title">
            {groupLabel} – {title}
          </div>
        </div>
      </div>

      <div className="header-section right">COM INFO</div>
    </div>
  );
};
