import React from 'react';
import { mfd } from '../../../avionics/cockpit';
import { useStore } from '../../../avionics/core/store';
import { currentGroup } from '../../../avionics/mfd/mfd';
import { PAGE_GROUP_LABELS } from '../../../avionics/mfd/pageCatalog';
import { useFlightData } from '../../../avionics/telemetry';
import { useActiveLeg } from '../../../avionics/hooks';
import { formatDuration } from '../../../utils/timeUtils';
import { formatMetric } from '../../../utils/metricUtils';
import { NavFrequencyBox } from '../../../components/common/NavFrequencyBox';
import { ComFrequencyBox } from '../../../components/common/ComFrequencyBox';
import '../styles/MFDPageHeader.css';

interface MFDPageHeaderProps {
  title: string;
}

export const MFDPageHeader: React.FC<MFDPageHeaderProps> = ({ title }) => {
  const snapshot = useFlightData();
  const groupLabel = PAGE_GROUP_LABELS[useStore(mfd.store, currentGroup)];

  const leg = useActiveLeg();

  const gs = snapshot ? Math.round(snapshot.groundTrack.groundSpeed) : null;
  const trk = snapshot ? Math.round(snapshot.groundTrack.track) % 360 : null;
  const dtk = leg ? Math.round(leg.dtk) % 360 : null;
  const ete = leg?.ete != null ? formatDuration(leg.ete) : null;

  return (
    <div className="mfd-page-header">
      <div className="header-section left">
        <NavFrequencyBox />
      </div>

      <div className="header-section center">
        {/* TOP: NAV DATA */}
        <div className="center-row top">
          <div className="nav-metric">
            <span className="nav-label">GS</span>
            <span className="nav-value">{formatMetric(gs, 'KT', 0)}</span>
          </div>

          <div className="nav-metric">
            <span className="nav-label">DTK</span>
            <span className="nav-value">{formatMetric(dtk, '°', 3)}</span>
          </div>

          <div className="nav-metric">
            <span className="nav-label">TRK</span>
            <span className="nav-value">{formatMetric(trk, '°', 3)}</span>
          </div>

          <div className="nav-metric">
            <span className="nav-label">ETE</span>
            <span className="nav-value">{formatMetric(ete, '', 5, '_', '__:__')}</span>
          </div>
        </div>

        {/* BOTTOM: PAGE INFO */}
        <div className="center-row bottom">
          <div className="page-title">
            {groupLabel} – {title}
          </div>
        </div>
      </div>

      <div className="header-section right">
        <ComFrequencyBox />
      </div>
    </div>
  );
};
