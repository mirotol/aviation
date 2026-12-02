import { useEffect, useRef } from 'react';
import maplibregl, { type StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { telemetryStore } from '../../../avionics/telemetry';
import { svt } from '../../../avionics/cockpit';
import { svtCamera, verticalFieldOfView } from '../../../avionics/pfd/svt';

const apiKey = import.meta.env.VITE_MAPTILER_API_KEY || '';

/** Terrain heights from MapTiler (RGB-encoded DEM). One source per use, as MapLibre advises. */
const demSource = (key: string) => ({
  type: 'raster-dem' as const,
  url: `https://api.maptiler.com/tiles/terrain-rgb-v2/tiles.json?key=${key}`,
  tileSize: 256,
});
const DEM_SOURCES = ['svt-terrain', 'svt-relief'];

/**
 * The SVT look: land coloured by elevation like the topographic map, large water features, and
 * a blue sky that fades into the horizon (Pilot's Guide 190-02177-00, 8.1). Roads, cities and
 * other cultural features are left out, as on the real display.
 */
function svtStyle(key: string): StyleSpecification {
  return {
    version: 8,
    sources: {
      'svt-terrain': demSource(key),
      'svt-relief': demSource(key),
      openmaptiles: {
        type: 'vector',
        url: `https://api.maptiler.com/tiles/v3/tiles.json?key=${key}`,
      },
    },
    terrain: { source: 'svt-terrain', exaggeration: 1 },
    sky: {
      'sky-color': '#1b4f9c',
      'horizon-color': '#7fa6d9',
      'fog-color': '#7fa6d9',
      'sky-horizon-blend': 0.6,
      'horizon-fog-blend': 0.4,
      'fog-ground-blend': 0.75,
      'atmosphere-blend': 0,
    },
    layers: [
      { id: 'svt-ground', type: 'background', paint: { 'background-color': '#4a5a2e' } },
      {
        id: 'svt-elevation',
        type: 'color-relief',
        source: 'svt-relief',
        paint: {
          'color-relief-color': [
            'interpolate',
            ['linear'],
            ['elevation'],
            0,
            '#3d6b2e',
            300,
            '#5b7f37',
            800,
            '#8c8a47',
            1500,
            '#8a6b3f',
            2500,
            '#73563a',
            3500,
            '#8f8c88',
            4500,
            '#d9d9d9',
          ],
        },
      },
      {
        id: 'svt-shade',
        type: 'hillshade',
        source: 'svt-relief',
        paint: {
          'hillshade-exaggeration': 0.6,
          'hillshade-shadow-color': '#1a1a10',
          'hillshade-highlight-color': '#ffffff',
        },
      },
      {
        id: 'svt-water',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'water',
        paint: { 'fill-color': '#1f4fa8' },
      },
    ],
  };
}

/**
 * Synthetic terrain behind the attitude indicator. It renders only: the camera comes from
 * `svtCamera` and the field of view from `verticalFieldOfView`, so the terrain stays conformal
 * with the pitch ladder at `pxPerDeg`.
 */
export default function SyntheticTerrain({ pxPerDeg }: { pxPerDeg: number }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (!apiKey) {
      svt.reportTerrainData(false);
      return;
    }

    const map = new maplibregl.Map({
      container,
      style: svtStyle(apiKey),
      interactive: false,
      attributionControl: false,
      maxPitch: 180,
      centerClampedToGround: false,
      fadeDuration: 0,
    });

    const fitFieldOfView = () =>
      map.setVerticalFieldOfView(verticalFieldOfView(container.clientHeight, pxPerDeg));

    const follow = () => {
      const snapshot = telemetryStore.get().snapshot;
      if (!snapshot) return;
      const c = svtCamera(snapshot);
      map.jumpTo(
        map.calculateCameraOptionsFromCameraLngLatAltRotation(
          [c.lng, c.lat],
          c.altitudeM,
          c.bearing,
          c.pitch,
          c.roll
        )
      );
    };

    map.on('load', () => {
      svt.reportTerrainData(true);
      fitFieldOfView();
      follow();
    });
    map.on('resize', fitFieldOfView);
    map.on('error', (e: { sourceId?: string }) => {
      if (e.sourceId && DEM_SOURCES.includes(e.sourceId)) svt.reportTerrainData(false);
    });
    const unsubscribe = telemetryStore.subscribe(follow);

    return () => {
      unsubscribe();
      map.remove();
    };
  }, [pxPerDeg]);

  return <div ref={containerRef} className="svt-terrain" />;
}
