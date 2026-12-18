import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Map, { Layer, Source, type MapRef } from 'react-map-gl/maplibre';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { StyleSpecification, VectorSourceSpecification } from 'maplibre-gl';
import { useFlightData } from '../../../avionics/telemetry';
import { useActiveWaypointIndex, useDirectTo, useRoute } from '../../../avionics/fms/flightPlan';
import { useObsCourseLine } from '../../../avionics/hooks';
import { useNearbyNavData } from '../../../hooks/useNearbyNavData';
import type { NavPoint } from '../../../providers/WebSocketContext';
import { useDisplayScale } from '../../../hooks/useDisplayScale';
import { flightPlanToGeoJSON } from '../../../utils/navDataUtils';
import { shouldShowNavPoint } from '../../../utils/navDisplayPolicy';
import mapStyleJson from '../../../styles/mapStyle.json';
import '../styles/NavigationDisplay.css';

// Clone JSON so we don't mutate the original import
const mapStyle: StyleSpecification = JSON.parse(JSON.stringify(mapStyleJson));

// Get API key from .env
const apiKey = import.meta.env.VITE_MAPTILER_API_KEY || '';

// Replace vector tile source URL safely
const source =
  mapStyle.sources && 'openmaptiles' in mapStyle.sources
    ? (mapStyle.sources.openmaptiles as VectorSourceSpecification)
    : undefined;
if (source?.url) {
  source.url = source.url.replace('{MAPTILER_API_KEY}', apiKey);
}

// Replace glyphs URL safely
if (mapStyle.glyphs) {
  mapStyle.glyphs = mapStyle.glyphs.replace('{MAPTILER_API_KEY}', apiKey);
}

/** Basemap layers that are land data (Pilot's Guide Table 1-3, "Detail"). */
const LAND_LAYERS = ['water'];
/** Basemap layers that draw airports, which only declutter level 1 removes. */
const AVIATION_LAYERS = [
  'airport-area',
  'airport-outline',
  'aeroway-runway-casing',
  'aeroway-runway',
  'aeroway-taxiway',
];

/** The base style with some layers hidden. */
const styleWithout = (hidden: readonly string[]): StyleSpecification => ({
  ...mapStyle,
  layers: mapStyle.layers.map((layer) =>
    hidden.includes(layer.id)
      ? ({ ...layer, layout: { ...layer.layout, visibility: 'none' } } as typeof layer)
      : layer
  ),
});
const STYLE_NO_LAND = styleWithout(LAND_LAYERS);
const STYLE_FLIGHT_PLAN_ONLY = styleWithout([...LAND_LAYERS, ...AVIATION_LAYERS]);

// Read CSS variables in TS
const getCssVar = (varName: string): string =>
  getComputedStyle(document.documentElement).getPropertyValue(varName).trim();

/** Where things are on the map, in its layout pixels, for overlays drawn over it. */
export interface MapGeometry {
  width: number;
  height: number;
  /** The aircraft's position. */
  cx: number;
  cy: number;
  /** Distance from the aircraft that the selected range spans. */
  rangePx: number;
}

export interface MovingMapProps {
  /** Selected range in nautical miles: the distance `rangeRadius` spans. */
  rangeNM: number;
  /** Pixels from the aircraft to the range, from the map's size. */
  rangeRadius: (size: { width: number; height: number }) => number;
  /** Degrees true at the top of the map (the track for track up, the heading for heading up). */
  bearing: number;
  /** The aircraft's height on the map, as a fraction from the top (default: the centre). */
  aircraftY?: number;
  /** Removes basemap land data, and with `aviation` also airports and navaids (declutter). */
  hide?: { land: boolean; aviation: boolean };
  /** Draws the ownship symbol at the aircraft (default on). */
  ownship?: boolean;
  /**
   * A flight plan to preview as a white line, besides the active one (the Flight Plan Catalog's
   * selected plan, Pilot's Guide Fig. 5-62).
   */
  preview?: readonly NavPoint[];
  /** Overlays, drawn over the map at its size. */
  children?: (geometry: MapGeometry) => React.ReactNode;
}

/**
 * The moving map behind the MFD Navigation Map and the PFD maps: the basemap, the flight plan,
 * and airports and navaids filtered by range. The caller places the aircraft and sets the scale;
 * the overlays (compass rose, range ring, labels) are its own.
 */
const MovingMap: React.FC<MovingMapProps> = ({
  rangeNM,
  rangeRadius,
  bearing,
  aircraftY = 0.5,
  hide,
  ownship = true,
  preview,
  children,
}) => {
  const snapshot = useFlightData();
  // The plan's waypoints, then its approach.
  const flightPlan = useRoute();
  const activeIndex = useActiveWaypointIndex();
  const directTo = useDirectTo();
  const obsCourse = useObsCourseLine();

  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapRef>(null);

  // The map canvas is drawn at its layout size, then enlarged with the rest of the display by the
  // cockpit camera's transform. Render it at the enlarged resolution so it stays sharp.
  const displayScale = useDisplayScale();
  const pixelRatio = window.devicePixelRatio * displayScale;
  useEffect(() => {
    mapRef.current?.getMap().setPixelRatio(pixelRatio);
  }, [pixelRatio]);

  // Measure the rendered map size (critical for correct scaling).
  const [size, setSize] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    if (!containerRef.current) return;

    const updateSize = () => {
      if (!containerRef.current) return;
      // Layout size, not getBoundingClientRect(): the cockpit panel is CSS-scaled to fit the
      // viewport, and the overlay is drawn in the unscaled coordinate space.
      const { offsetWidth: width, offsetHeight: height } = containerRef.current;
      if (width > 0 && height > 0) setSize({ width, height });
    };

    updateSize();

    const observer = new ResizeObserver(updateSize);
    observer.observe(containerRef.current);

    return () => observer.disconnect();
  }, []);

  // Mapbox colors
  const colors = useMemo(
    () => ({
      universalMagenta: getCssVar('--universal-magenta'),
      vorColor: getCssVar('--vor-color'),
      defaultWaypointColor: getCssVar('--default-waypoint-color'),
      strokeColor: getCssVar('--waypoint-stroke-color'),
      labelColor: getCssVar('--waypoint-label-color'),
      labelHalo: getCssVar('--waypoint-label-halo'),
      /** The OBS course line beyond the waypoint (Pilot's Guide Fig. 2-26). */
      obsExtension: '#ffffff',
    }),
    []
  );

  const rawNavData = useNearbyNavData(200, 100); // Fetch 200 NM around aircraft, refetch only after moving 100 NM

  // Filter nav points based on the map range
  const navData = useMemo(() => {
    if (!rawNavData) return null;
    return {
      ...rawNavData,
      features: rawNavData.features.filter((feature) =>
        shouldShowNavPoint(feature.properties, rangeNM)
      ),
    };
  }, [rawNavData, rangeNM]);

  // Compute flight plan GeoJSON
  const flightPlanGeoJSON = useMemo(() => {
    if (!snapshot || (!directTo && !obsCourse && flightPlan.length < 2)) return null;
    return flightPlanToGeoJSON(
      { activeLegIndex: activeIndex, waypoints: flightPlan, directTo, obsCourse },
      snapshot.position
    );
  }, [flightPlan, activeIndex, directTo, obsCourse, snapshot]);

  const previewGeoJSON = useMemo((): GeoJSON.Feature | null => {
    if (!preview || preview.length < 2) return null;
    return {
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: preview.map((p) => [p.longitude, p.latitude]),
      },
      properties: {},
    };
  }, [preview]);

  const latitude = snapshot?.position?.latitude ?? 0;
  const longitude = snapshot?.position?.longitude ?? 0;
  const mapBearing = -bearing;

  const rangePx = size.width > 0 ? rangeRadius(size) : 0;
  const geometry: MapGeometry = {
    width: size.width,
    height: size.height,
    cx: size.width / 2,
    cy: size.height * aircraftY,
    rangePx,
  };

  /**
   * MAP SCALING & ZOOM CALCULATION
   *
   * The goal is to ensure that the visual distance from the ownship to the range (e.g. the outer
   * compass ring) exactly matches the selected 'rangeNM' (nautical miles).
   *
   * 1. Resolution at Zoom 0:
   *    Web Mercator maps (MapLibre/Mapbox) use a standard tile size of 512px.
   *    At zoom 0, the entire world (360° longitude) fits into one 512px tile.
   *    The Earth's circumference at the equator is ~40,075,017 meters.
   *    Ground Resolution (meters/pixel) = (WorldCircumference * cos(lat)) / (tile_size * 2^zoom)
   *
   * 2. Zoom Level Formula:
   *    To fit a specific 'metersRadius' into a specific 'pixelsRadius':
   *    pixelsRadius = metersRadius / GroundResolution
   *    pixelsRadius = metersRadius / [ (WorldSizeAtZoom0 * cos(lat)) / (512 * 2^zoom) ]
   *    Solving for zoom:
   *    2^zoom = (WorldSizeAtZoom0 * cos(lat) * pixelsRadius) / (512 * metersRadius)
   *    zoom = log2( (metersPerPixelAtZoom0 * pixelsRadius) / metersRadius )
   */
  const zoom = (() => {
    const metersPerNM = 1852; // Standard International Nautical Mile
    const metersRadius = rangeNM * metersPerNM;

    // Earth's circumference in meters (Equatorial)
    const worldSizeAtZoom0 = 40075016.686;

    // Ground resolution at zoom 0 depends on latitude because Mercator projection
    // stretches as you move away from the equator.
    const metersPerPixelAtZoom0 = (worldSizeAtZoom0 * Math.cos((latitude * Math.PI) / 180)) / 512;

    // Calculate the zoom level where 'metersRadius' fits exactly into 'rangePx' pixels.
    return Math.log2((metersPerPixelAtZoom0 * rangePx) / metersRadius);
  })();

  // Below the centre, the aircraft is placed with top padding: MapLibre centres the position in
  // the area left inside the padding.
  const topPadding = Math.max(0, (2 * aircraftY - 1) * size.height);
  const viewState = useMemo(
    () => ({
      latitude,
      longitude,
      zoom,
      bearing: mapBearing,
      pitch: 0,
      padding: { top: topPadding, bottom: 0, left: 0, right: 0 },
    }),
    [latitude, longitude, zoom, mapBearing, topPadding]
  );

  const style = hide?.aviation ? STYLE_FLIGHT_PLAN_ONLY : hide?.land ? STYLE_NO_LAND : mapStyle;

  return (
    <div className="navigation-display" ref={containerRef}>
      {!snapshot || size.width === 0 || size.height === 0 ? (
        !snapshot ? (
          'WAITING FOR GPS...'
        ) : (
          'INITIALIZING MAP...'
        )
      ) : (
        <div className="map-container-wrapper">
          <Map
            ref={mapRef}
            pixelRatio={pixelRatio}
            {...viewState}
            style={{ width: '100%', height: '100%' }}
            mapStyle={style}
            attributionControl={false}
          >
            {/* Preview of a stored flight plan (white line) */}
            {previewGeoJSON && (
              <Source id="fpl-preview" type="geojson" data={previewGeoJSON}>
                <Layer
                  id="fpl-preview-line"
                  type="line"
                  layout={{ 'line-cap': 'round', 'line-join': 'round' }}
                  paint={{ 'line-color': '#ffffff', 'line-width': 3 }}
                />
              </Source>
            )}

            {/* Flight Plan Path (Magenta Line) */}
            {flightPlanGeoJSON && (
              <Source id="flightplan" type="geojson" data={flightPlanGeoJSON}>
                {/* Past Legs */}
                <Layer
                  id="fpl-past-legs"
                  type="line"
                  filter={['==', ['get', 'role'], 'pastLeg']}
                  layout={{ 'line-cap': 'round', 'line-join': 'round' }}
                  paint={{
                    'line-color': colors.universalMagenta,
                    'line-width': 3,
                    'line-opacity': 0.3,
                    'line-dasharray': [2, 4],
                  }}
                />

                {/* Active Leg */}
                <Layer
                  id="fpl-active-leg"
                  type="line"
                  filter={['==', ['get', 'role'], 'activeLeg']}
                  layout={{ 'line-cap': 'round', 'line-join': 'round' }}
                  paint={{ 'line-color': colors.universalMagenta, 'line-width': 5 }}
                />

                {/* GPS OBS course line: magenta into the active waypoint, white beyond it */}
                <Layer
                  id="fpl-obs-inbound"
                  type="line"
                  filter={['==', ['get', 'role'], 'obsInbound']}
                  layout={{ 'line-cap': 'round', 'line-join': 'round' }}
                  paint={{ 'line-color': colors.universalMagenta, 'line-width': 5 }}
                />
                <Layer
                  id="fpl-obs-outbound"
                  type="line"
                  filter={['==', ['get', 'role'], 'obsOutbound']}
                  layout={{ 'line-cap': 'round', 'line-join': 'round' }}
                  paint={{ 'line-color': colors.obsExtension, 'line-width': 5 }}
                />

                {/* Future Legs */}
                <Layer
                  id="fpl-future-legs"
                  type="line"
                  filter={['==', ['get', 'role'], 'futureLeg']}
                  layout={{ 'line-cap': 'round', 'line-join': 'round' }}
                  paint={{
                    'line-color': colors.universalMagenta,
                    'line-width': 3,
                    'line-opacity': 0.5,
                  }}
                />
              </Source>
            )}

            {/* Navigation Data (Waypoints, VORs, NDBs, etc) */}
            {navData && !hide?.aviation && (
              <Source id="navdata" type="geojson" data={navData}>
                <Layer
                  id="airport-icons-small"
                  type="circle"
                  filter={['==', ['get', 'type'], 'small_airport']}
                  minzoom={7}
                  paint={{
                    'circle-radius': ['interpolate', ['linear'], ['zoom'], 7, 5, 12, 5],
                    'circle-color': colors.universalMagenta,
                    'circle-stroke-width': 2,
                    'circle-stroke-color': colors.strokeColor,
                    'circle-opacity': ['interpolate', ['linear'], ['zoom'], 7, 0.7, 12, 1],
                  }}
                />
                <Layer
                  id="airport-icons-medium-large"
                  type="circle"
                  filter={['in', ['get', 'type'], ['literal', ['medium_airport', 'large_airport']]]}
                  paint={{
                    'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 6, 10, 10],
                    'circle-color': colors.universalMagenta,
                    'circle-stroke-width': 2.5,
                    'circle-stroke-color': colors.strokeColor,
                    'circle-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.8, 9, 1],
                  }}
                />
                <Layer
                  id="vor-icons"
                  type="circle"
                  filter={['==', ['get', 'type'], 'VOR']}
                  paint={{
                    'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 3.5, 10, 5],
                    'circle-color': colors.vorColor,
                    'circle-stroke-width': 1.5,
                    'circle-stroke-color': colors.strokeColor,
                    'circle-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.7, 9, 1],
                  }}
                />
                <Layer
                  id="ndb-icons"
                  type="circle"
                  filter={['==', ['get', 'type'], 'NDB']}
                  paint={{
                    'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 3, 10, 5],
                    'circle-color': '#00ffff', // cyan-ish
                    'circle-stroke-width': 1.5,
                    'circle-stroke-color': colors.strokeColor,
                    'circle-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.6, 9, 1],
                  }}
                />
                <Layer
                  id="fix-icons"
                  type="circle"
                  filter={['==', ['get', 'type'], 'FIX']}
                  paint={{
                    'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 2.5, 10, 4],
                    'circle-color': colors.defaultWaypointColor,
                    'circle-stroke-width': 1,
                    'circle-stroke-color': colors.strokeColor,
                    'circle-opacity': ['interpolate', ['linear'], ['zoom'], 8, 0.5, 10, 1],
                  }}
                />
                <Layer
                  id="airport-labels-small"
                  type="symbol"
                  filter={['==', ['get', 'type'], 'small_airport']}
                  minzoom={8.5}
                  layout={{
                    'text-field': ['get', 'ident'],
                    'text-size': 13,
                    'text-font': ['DIN Pro Bold'],
                    'text-offset': [0, 1],
                    'text-anchor': 'top',
                    'text-allow-overlap': false,
                  }}
                  paint={{
                    'text-color': colors.labelColor,
                    'text-halo-color': colors.labelHalo,
                    'text-halo-width': 3,
                    'text-halo-blur': 1,
                  }}
                />
                <Layer
                  id="airport-labels-major"
                  type="symbol"
                  filter={['in', ['get', 'type'], ['literal', ['medium_airport', 'large_airport']]]}
                  minzoom={6}
                  layout={{
                    'text-field': ['get', 'ident'],
                    'text-size': 15,
                    'text-font': ['DIN Pro Bold'],
                    'text-offset': [0, 1.3],
                    'text-anchor': 'top',
                  }}
                  paint={{
                    'text-color': colors.labelColor,
                    'text-halo-color': colors.labelHalo,
                    'text-halo-width': 3,
                    'text-halo-blur': 1,
                  }}
                />
                <Layer
                  id="navaid-labels"
                  type="symbol"
                  filter={['in', ['get', 'type'], ['literal', ['VOR', 'NDB']]]}
                  minzoom={7}
                  layout={{
                    'text-field': ['get', 'ident'],
                    'text-size': 14,
                    'text-font': ['DIN Pro Medium'],
                    'text-offset': [0, 1.2],
                    'text-anchor': 'top',
                  }}
                  paint={{
                    'text-color': colors.labelColor,
                    'text-halo-color': colors.labelHalo,
                    'text-halo-width': 2.5,
                    'text-halo-blur': 0.8,
                  }}
                />
                <Layer
                  id="fix-labels"
                  type="symbol"
                  filter={['==', ['get', 'type'], 'FIX']}
                  minzoom={10}
                  layout={{
                    'text-field': ['get', 'ident'],
                    'text-size': 12,
                    'text-font': ['DIN Pro Medium'],
                    'text-offset': [0, 1.0],
                    'text-anchor': 'top',
                  }}
                  paint={{
                    'text-color': colors.labelColor,
                    'text-halo-color': colors.labelHalo,
                    'text-halo-width': 2,
                    'text-halo-blur': 0.5,
                  }}
                />
              </Source>
            )}
          </Map>

          {children?.(geometry)}

          {ownship && (
            <div className="ownship-symbol" style={{ top: geometry.cy }}>
              <svg viewBox="0 0 24 24">
                <path d="M21,16L21,14L13,9L13,3.5A1.5,1.5 0 0,0 11.5,2A1.5,1.5 0 0,0 10,3.5L10,9L2,14L2,16L10,13.5L10,18L8,19.5L8,21L11.5,20L15,21L15,19.5L13,18L13,13.5L21,16Z" />
              </svg>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default MovingMap;
