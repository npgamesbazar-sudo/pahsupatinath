// Local Tangent Plane (Equirectangular) Projection anchored at Main Pashupatinath Temple
// Origin: 27.710471° N, 85.348630° E (OSM Way 913170315, UNESCO WHC #121)
// +X = East (meters), -Z = North (meters), +Y = Up (meters above BASE_ELEVATION_M = 1312m ASL)

export const ORIGIN_LAT = 27.710471;
export const ORIGIN_LON = 85.34863;
export const BASE_ELEVATION_M = 1312;

const METERS_PER_DEG_LAT = 110815;
const METERS_PER_DEG_LON = 111320 * Math.cos((ORIGIN_LAT * Math.PI) / 180);

export interface LocalPoint2D {
  x: number;
  z: number;
}

export interface LatLonPoint {
  lat: number;
  lon: number;
}

/**
 * Converts WGS84 (latitude, longitude) to local Three.js horizontal meters (x East, -z North).
 */
export function latLonToLocal(lat: number, lon: number): LocalPoint2D {
  return {
    x: (lon - ORIGIN_LON) * METERS_PER_DEG_LON,
    z: -(lat - ORIGIN_LAT) * METERS_PER_DEG_LAT,
  };
}

/**
 * Converts local Three.js horizontal meters (x East, z South) back to WGS84 (lat, lon).
 */
export function localToLatLon(x: number, z: number): LatLonPoint {
  return {
    lat: ORIGIN_LAT - z / METERS_PER_DEG_LAT,
    lon: ORIGIN_LON + x / METERS_PER_DEG_LON,
  };
}

/**
 * Converts scene local Y coordinate to meters above sea level (ASL).
 */
export function localYToElevationAsl(localY: number): number {
  return BASE_ELEVATION_M + localY;
}

/**
 * Great-circle distance in meters between two WGS84 coordinates (Haversine formula).
 */
export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371000;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dp = ((lat2 - lat1) * Math.PI) / 180;
  const dl = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dp / 2) * Math.sin(dp / 2) +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Compass bearing (0° = North, 90° = East, 180° = South, 270° = West) in local XZ space.
 */
export function bearingDegrees(fromX: number, fromZ: number, toX: number, toZ: number): number {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  // North is -Z, East is +X
  const deg = (Math.atan2(dx, -dz) * 180) / Math.PI;
  return (deg + 360) % 360;
}

export function bearingToCardinal(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
}

export function formatLatLon(lat: number, lon: number): string {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(5)}° ${ns}, ${Math.abs(lon).toFixed(5)}° ${ew}`;
}
