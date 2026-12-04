#!/usr/bin/env python3
"""Extract ILS localizers, glideslopes, ILS DMEs and marker beacons from FlightGear's nav.dat.

Usage:
    python3 backend/scripts/extract_localizers.py nav.dat.gz \
        backend/src/main/resources/data/runways.csv \
        backend/src/main/resources/data/localizers.csv \
        backend/src/main/resources/data/markers.csv

Input: `Navaids/nav.dat.gz` from FlightGear's fgdata (https://gitlab.com/flightgear/fgdata),
Robin A. Peel's navaid data, cycle 2013.10, X-Plane NAV810 format, licensed GPL v2 or later.
The outputs are derived works under the same licence; see localizers.NOTICE beside them.

Rows used:
- 4 (ILS localizer) and 5 (localizer-only): lat lon elev_ft freq_10khz range_nm course_true
  ident airport runway name.
- 6 (glideslope): the same columns, but the course field packs the glide angle as
  angle x 100000 + course, so 300217.160 is 3.00 degrees on 217.160.
- 12 (DME) named DME-ILS: the same columns, with the DME bias in NM in the course field (the
  distance the DME reads at its zero point, usually the threshold). VOR-DMEs and VORTACs are left
  out: OurAirports' navaids.csv already has them.
- 7, 8, 9 (outer, middle, inner marker): lat lon elev_ft 0 0 course_true ---- airport runway name.
The glideslope and the DME join their localizer on airport, runway, ident and frequency.

course_width_deg is the full localizer course width. It's tailored so the course is 700 ft wide
at the landing threshold, with the half-width 350 ft, and never more than 6 degrees. The
threshold comes from OurAirports' runways.csv. Without one, or when the antenna isn't 1,000 to
20,000 ft from it, the width is 5 degrees. These are the usual ICAO Annex 10 values; nav.dat
doesn't carry the width.

Rows with a missing field, and glideslopes steeper than 8 or flatter than 1 degree, are skipped
and listed on stderr.
"""

import csv
import gzip
import math
import sys

EARTH_RADIUS_FT = 20_902_231  # mean Earth radius
HALF_WIDTH_AT_THRESHOLD_FT = 350
MAX_COURSE_WIDTH_DEG = 6.0
DEFAULT_COURSE_WIDTH_DEG = 5.0
# The longest runways are about 18,000 ft; the antenna stands a little past the far end.
MIN_ANTENNA_TO_THRESHOLD_FT = 1_000
MAX_ANTENNA_TO_THRESHOLD_FT = 20_000
# Glideslopes outside this are data errors (one 20-degree one exists) and are left out.
MIN_GS_ANGLE_DEG, MAX_GS_ANGLE_DEG = 1.0, 8.0

MARKER_TYPES = {"7": "OM", "8": "MM", "9": "IM"}

COLUMNS = [
    "airport",
    "runway",
    "ident",
    "name",
    "frequency_khz",
    "latitude",
    "longitude",
    "elevation_ft",
    "course_true",
    "course_width_deg",
    "gs_latitude",
    "gs_longitude",
    "gs_elevation_ft",
    "gs_angle_deg",
    "dme_latitude",
    "dme_longitude",
    "dme_elevation_ft",
    "dme_bias_nm",
]

MARKER_COLUMNS = [
    "type",
    "airport",
    "runway",
    "latitude",
    "longitude",
    "elevation_ft",
    "course_true",
]


def distance_ft(lat1, lon1, lat2, lon2):
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * EARTH_RADIUS_FT * math.asin(math.sqrt(a))


def runway_key(name):
    """'04L' and '4L' name the same runway end."""
    return name.lstrip("0") or "0"


def load_thresholds(path):
    """(airport, runway) -> (lat, lon) of each runway end's threshold."""
    thresholds = {}
    with open(path, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            for end in ("le", "he"):
                ident = row.get(f"{end}_ident") or ""
                lat, lon = row.get(f"{end}_latitude_deg"), row.get(f"{end}_longitude_deg")
                if ident and lat and lon:
                    key = (row["airport_ident"], runway_key(ident))
                    thresholds[key] = (float(lat), float(lon))
    return thresholds


def parse_nav(path):
    localizers, glideslopes, dmes, markers, skipped = [], {}, {}, [], []
    with gzip.open(path, "rt", encoding="latin-1") as f:
        for line in f:
            fields = line.split()
            if len(fields) < 10 or fields[0] not in ("4", "5", "6", "7", "8", "9", "12"):
                continue
            code, lat, lon, elev, freq, _range, heading, ident, airport, runway = fields[:10]
            name = " ".join(fields[10:])
            if code == "12" and name != "DME-ILS":
                continue
            key = (airport, runway, ident, freq)
            try:
                if code in MARKER_TYPES:
                    markers.append(
                        {
                            "type": MARKER_TYPES[code],
                            "airport": airport,
                            "runway": runway,
                            "latitude": float(lat),
                            "longitude": float(lon),
                            "elevation_ft": int(elev),
                            "course_true": float(heading),
                        }
                    )
                elif code == "12":
                    dmes[key] = {
                        "dme_latitude": float(lat),
                        "dme_longitude": float(lon),
                        "dme_elevation_ft": int(elev),
                        "dme_bias_nm": float(heading),
                    }
                elif code == "6":
                    packed = float(heading)
                    angle = math.floor(packed / 1000) / 100
                    if not MIN_GS_ANGLE_DEG <= angle <= MAX_GS_ANGLE_DEG:
                        skipped.append(line.strip())
                        continue
                    glideslopes[key] = {
                        "gs_latitude": float(lat),
                        "gs_longitude": float(lon),
                        "gs_elevation_ft": int(elev),
                        "gs_angle_deg": angle,
                    }
                else:
                    localizers.append(
                        {
                            "airport": airport,
                            "runway": runway,
                            "ident": ident,
                            "name": name,
                            "frequency_khz": int(freq) * 10,
                            "latitude": float(lat),
                            "longitude": float(lon),
                            "elevation_ft": int(elev),
                            "course_true": float(heading),
                            "_key": key,
                        }
                    )
            except ValueError:
                # A few rows miss a field (e.g. a glideslope without its frequency).
                skipped.append(line.strip())
    for line in skipped:
        print(f"skipped malformed row: {line}", file=sys.stderr)
    return localizers, glideslopes, dmes, markers


def course_width(loc, thresholds):
    threshold = thresholds.get((loc["airport"], runway_key(loc["runway"])))
    if threshold is None:
        return DEFAULT_COURSE_WIDTH_DEG
    d = distance_ft(loc["latitude"], loc["longitude"], *threshold)
    # Not a plausible antenna-to-threshold distance: a moved airport, an offset or LDA course.
    if not MIN_ANTENNA_TO_THRESHOLD_FT <= d <= MAX_ANTENNA_TO_THRESHOLD_FT:
        return DEFAULT_COURSE_WIDTH_DEG
    width = 2 * math.degrees(math.atan(HALF_WIDTH_AT_THRESHOLD_FT / d))
    return round(min(MAX_COURSE_WIDTH_DEG, width), 2)


def main(nav_path, runways_path, out_path, markers_path):
    thresholds = load_thresholds(runways_path)
    localizers, glideslopes, dmes, markers = parse_nav(nav_path)
    localizers.sort(key=lambda l: (l["airport"], l["runway"], l["ident"]))
    with_gs = with_dme = 0
    with open(out_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=COLUMNS, lineterminator="\n")
        writer.writeheader()
        for loc in localizers:
            key = loc.pop("_key")
            gs, dme = glideslopes.get(key, {}), dmes.get(key, {})
            with_gs += bool(gs)
            with_dme += bool(dme)
            row = {**loc, **gs, **dme, "course_width_deg": course_width(loc, thresholds)}
            writer.writerow(row)
    print(
        f"{len(localizers)} localizers, {with_gs} with a glideslope, "
        f"{with_dme} with a DME -> {out_path}"
    )
    markers.sort(key=lambda m: (m["airport"], m["runway"], m["type"]))
    with open(markers_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=MARKER_COLUMNS, lineterminator="\n")
        writer.writeheader()
        writer.writerows(markers)
    print(f"{len(markers)} marker beacons -> {markers_path}")


if __name__ == "__main__":
    if len(sys.argv) != 5:
        sys.exit(__doc__)
    main(*sys.argv[1:])
