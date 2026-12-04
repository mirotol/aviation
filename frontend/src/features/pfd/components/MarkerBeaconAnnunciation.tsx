import React from 'react';
import { useMarkerBeacon } from '../../../avionics/hooks';
import { MARKER_LETTER } from '../../../avionics/markerBeacons';
import '../styles/MarkerBeacon.css';

/**
 * The marker beacon annunciation left of the altimeter (Pilot's Guide 190-02177-00, 2.3, Figure
 * 2-31): O cyan, M amber, I white. It flashes at the Working Title G1000 NXi's rates. Which marker
 * is received is decided in `avionics/markerBeacons.ts`.
 */
export default function MarkerBeaconAnnunciation() {
  const marker = useMarkerBeacon();
  if (!marker) return null;
  return (
    <div className={`mkr-box mkr-${marker.toLowerCase()}`} data-testid="marker-beacon">
      {MARKER_LETTER[marker]}
    </div>
  );
}
