import type { GeoLandmark } from '../types/explorer';
import { latLonToLocal } from './geoCoordinates';
import { PASHUPATI_OSM_SRTM } from './pashupatiOsmSrtm';

export const PASHUPATI_BOUNDS = {
  minX: -220,
  maxX: 540,
  minZ: -310,
  maxZ: 280,
} as const;

export const MAIN_TEMPLE_FOOTPRINT = PASHUPATI_OSM_SRTM.buildings.find(
  (b) => b.id === '913170315',
) ?? {
  id: '913170315',
  name: 'Pashupatinath Temple',
  cx: 3.48,
  cz: 0.7,
  width: 19.48,
  depth: 19.2,
  rotRad: 2.2217,
  heightTag: 6,
  colour: null,
  roofShape: null,
};

function makeLandmark(
  spec: Omit<GeoLandmark, 'localX' | 'localZ' | 'spawnX' | 'spawnZ'> & {
    spawnOffset?: [number, number];
  },
): GeoLandmark {
  const { x, z } = latLonToLocal(spec.lat, spec.lon);
  const [ox, oz] = spec.spawnOffset ?? [0, 0];
  return {
    ...spec,
    localX: +x.toFixed(2),
    localZ: +z.toFixed(2),
    spawnX: +(x + ox).toFixed(2),
    spawnZ: +(z + oz).toFixed(2),
  };
}

/**
 * Curated geographic landmark database grounded in verified OpenStreetMap geometry
 * and NASA SRTM 30m elevation data. Unsurveyed heights or approximated monument
 * associations are explicitly labeled (`heritage-approx` or `provisional`).
 */
export const PASHUPATI_LANDMARKS: GeoLandmark[] = [
  makeLandmark({
    id: 'main-temple',
    name: 'Pashupatinath Temple',
    nepaliName: 'पशुपतिनाथ मन्दिर',
    category: 'temple',
    lat: 27.710465,
    lon: 85.348665,
    elevationAsl: 1314,
    dimensionsM: [19.48, 19.2],
    spawnOffset: [-15.95, -11.86],
    spawnYaw: -2.21,
    verification: 'osm-verified',
    osmRef: 'Way 913170315 · UNESCO WHC #121',
    assetRef: 'pagoda_main_pashupatinath',
    sourceNote:
      'Footprint & orientation verified via OSM Way 913170315; 2-tier gilded pagoda roof reconstructed from heritage proportions (OSM height=6m tag incomplete).',
    description:
      'Sacred 5th-century-origin Jyotirlinga Shiva sanctum with a two-tier gilded copper pagoda roof, carved sal-wood struts, and silver-plated four cardinal doors.',
  }),
  makeLandmark({
    id: 'courtyard-nandi',
    name: 'Western Courtyard & Nandi',
    nepaliName: 'पश्चिम प्राङ्गण',
    category: 'courtyard',
    lat: 27.71055,
    lon: 85.34848,
    elevationAsl: 1314,
    spawnOffset: [2.2, -2.4],
    spawnYaw: -2.21,
    verification: 'osm-verified',
    osmRef: 'Way 1328797215 · Node 6021457085',
    assetRef: 'courtyard_western_enclosure',
    sourceNote:
      'Courtyard boundary polygon verified via OSM Way 1328797215 & surrounding brick structures (Ways 913170301–317).',
    description:
      'Flagstone inner enclosure framed by Newari brick colonnades, Mulbhatt Niwas, Bhairav Mandir, and the gilded bronze Nandi bull statue facing the western sanctum door.',
  }),
  makeLandmark({
    id: 'bhuwaneshwari',
    name: 'Bhuwaneshwari Temple',
    nepaliName: 'भुवनेश्वरी मन्दिर',
    category: 'shrine',
    lat: 27.710198,
    lon: 85.348509,
    elevationAsl: 1314,
    spawnOffset: [-5, 5],
    spawnYaw: -2.2,
    verification: 'osm-verified',
    osmRef: 'Node 2624344224',
    assetRef: 'shrine_bhuwaneshwari',
    sourceNote: 'Exact coordinates verified via OSM Node 2624344224; 3D pagoda geometry is provisional.',
    description:
      'Historic Devi shrine immediately southwest of the main Pashupatinath courtyard.',
  }),
  makeLandmark({
    id: 'aryaghat',
    name: 'Aryaghat Cremation Steps',
    nepaliName: 'आर्यघाट',
    category: 'ghat',
    lat: 27.70948,
    lon: 85.34851,
    elevationAsl: 1310,
    dimensionsM: [23.7, 85.3],
    spawnOffset: [-3, -10],
    spawnYaw: -1.7,
    verification: 'osm-verified',
    osmRef: 'Way 80913711 · Node 6161727487',
    assetRef: 'ghat_aryaghat_west',
    sourceNote:
      'Ghat footprint & riverbank alignment verified via OSM Way 80913711; individual ritual platform heights interpolated.',
    description:
      'Ancient stone river ghats and sacred cremation platforms lining the western bank of the Bagmati River.',
  }),
  makeLandmark({
    id: 'courtyard-bridge',
    name: 'North Courtyard Footbridge',
    nepaliName: 'बागमती साँघु',
    category: 'bridge',
    lat: 27.710029,
    lon: 85.348876,
    elevationAsl: 1311,
    spawnOffset: [-7.5, -5.0],
    spawnYaw: -2.2,
    verification: 'osm-verified',
    osmRef: 'Way 112664331',
    assetRef: 'bridge_arch_north',
    sourceNote: 'Bridge endpoints & arch structure verified via OSM Way 112664331.',
    description:
      'Stone arch footbridge linking the eastern edge of Pashupatinath courtyard to the Pandra Shivalaya riverbank terraces.',
  }),
  makeLandmark({
    id: 'aryaghat-bridge',
    name: 'Aryaghat Arch Bridge',
    nepaliName: 'आर्यघाट पुल',
    category: 'bridge',
    lat: 27.70985,
    lon: 85.348757,
    elevationAsl: 1311,
    spawnOffset: [-9.5, -4.0],
    spawnYaw: -1.9,
    verification: 'osm-verified',
    osmRef: 'Way 37707651',
    assetRef: 'bridge_arch_aryaghat',
    sourceNote: 'Bridge span & orientation verified via OSM Way 37707651.',
    description:
      'Historic stone pedestrian bridge crossing the Bagmati directly between Aryaghat and the eastern viewing steps.',
  }),
  makeLandmark({
    id: 'pandra-shivalaya',
    name: 'Pandra Shivalaya',
    nepaliName: 'पन्ध्र शिवालय',
    category: 'shrine',
    lat: 27.71029,
    lon: 85.34928,
    elevationAsl: 1315,
    spawnOffset: [-2, 34],
    spawnYaw: -0.35,
    verification: 'osm-verified',
    osmRef: 'Ways 1032548353–1032548363',
    assetRef: 'shrines_pandra_shivalaya',
    sourceNote:
      'Row of 11 individual 6×6m shrine footprints & white-domed roof tags verified via OSM Ways 1032548353–363.',
    description:
      'Iconic row of 19th-century chaitya shrines on the eastern Bagmati embankment offering a direct panorama of the Main Temple and Aryaghat.',
  }),
  makeLandmark({
    id: 'ram-mandir',
    name: 'Ram Mandir Terrace',
    nepaliName: 'राम मन्दिर क्षेत्र',
    category: 'shrine',
    lat: 27.70986,
    lon: 85.34928,
    elevationAsl: 1315,
    spawnOffset: [-9, 6],
    spawnYaw: 1.2,
    verification: 'heritage-approx',
    osmRef: 'Pyramidal terrace shrines Ways 258616171–192',
    assetRef: 'shrine_ram_mandir_terrace',
    sourceNote:
      'Heritage-approximated association at the verified east-bank pyramidal shrine terrace (OSM tags height=8, roof:shape=pyramidal without English name tag).',
    description:
      'Eastern riverbank Ramghat sanctuary terrace crowned by stone pyramidal-shikhara shrines overlooking the Bagmati ghats.',
  }),
  makeLandmark({
    id: 'shiva-mrigasthali',
    name: 'Mrigasthali Shiva Shrine',
    nepaliName: 'मृगस्थली शिव मन्दिर',
    category: 'shrine',
    lat: 27.710005,
    lon: 85.350845,
    elevationAsl: 1351,
    dimensionsM: [22.3, 10.1],
    spawnOffset: [-15, 6],
    spawnYaw: -1.4,
    verification: 'osm-verified',
    osmRef: 'Way 111956443',
    assetRef: 'shrine_mrigasthali_shiva',
    sourceNote: 'Building footprint verified via OSM Way 111956443; elevation 1352m via SRTM 30m.',
    description:
      'Quadrangular shrine complex perched atop the stone staircase climbing eastward into the wooded Mrigasthali hill.',
  }),
  makeLandmark({
    id: 'goraknath',
    name: 'Goraknath Temple',
    nepaliName: 'गोरखनाथ मन्दिर',
    category: 'temple',
    lat: 27.710523,
    lon: 85.351466,
    elevationAsl: 1354,
    dimensionsM: [5.5, 4.2],
    spawnOffset: [-9, 6],
    spawnYaw: -1.0,
    verification: 'osm-verified',
    osmRef: 'Way 112664329',
    assetRef: 'temple_goraknath',
    sourceNote: 'Exact footprint verified via OSM Way 112664329; elevation 1354m via NASA SRTM 30m.',
    description:
      'Sacred Nath-tradition hilltop temple nestled high inside the Sleshmantak (Mrigasthali) forest grove.',
  }),
  makeLandmark({
    id: 'vishwarupa',
    name: 'Vishwarupa Temple',
    nepaliName: 'विश्वरूप मन्दिर',
    category: 'temple',
    lat: 27.70909,
    lon: 85.352654,
    elevationAsl: 1351,
    dimensionsM: [20.6, 19.4],
    spawnOffset: [-17, 0],
    spawnYaw: -Math.PI / 2,
    verification: 'osm-verified',
    osmRef: 'Way 112664373',
    assetRef: 'temple_vishwarupa',
    sourceNote: 'Large square courtyard footprint verified via OSM Way 112664373; 3D superstructure provisional.',
    description:
      'Monumental 19th-century quadrangular Shiva-Shakti temple complex at the southeastern crest of Mrigasthali hill.',
  }),
  makeLandmark({
    id: 'guhyeshwari',
    name: 'Guhyeshwari Temple',
    nepaliName: 'गुह्येश्वरी मन्दिर',
    category: 'temple',
    lat: 27.711223,
    lon: 85.353298,
    elevationAsl: 1324,
    dimensionsM: [8.5, 7.7],
    spawnOffset: [-18, -6],
    spawnYaw: -1.8,
    verification: 'osm-verified',
    osmRef: 'Way 112664308 · Precinct 1363541450',
    assetRef: 'temple_guhyeshwari',
    sourceNote:
      'Sanctum & walled precinct verified via OSM Ways 112664308 & 1363541450; 3D brass-roofed courtyard model provisional.',
    description:
      'Ancient Shakti Peetha revered alongside Pashupatinath, seated in an enclosed courtyard on the Bagmati bend east of Mrigasthali.',
  }),
  makeLandmark({
    id: 'kirateshwar',
    name: 'Kirateshwar Mahadev',
    nepaliName: 'किरातेश्वर महादेव',
    category: 'shrine',
    lat: 27.712705,
    lon: 85.352757,
    elevationAsl: 1315,
    spawnOffset: [-8, 8],
    spawnYaw: -2.4,
    verification: 'osm-verified',
    osmRef: 'Node 2085375290',
    assetRef: 'shrine_kirateshwar',
    sourceNote: 'Exact coordinates verified via OSM Node 2085375290; shrine height & courtyard wall provisional.',
    description:
      'Hillside Shiva shrine overlooking the northern Gaurighat–Guhyeshwari stretch of the Bagmati River.',
  }),
  makeLandmark({
    id: 'pancha-deval',
    name: 'Pancha Deval & Rajarajeshwari',
    nepaliName: 'पञ्च देवल',
    category: 'courtyard',
    lat: 27.70838,
    lon: 85.34795,
    elevationAsl: 1311,
    spawnOffset: [-10, -14],
    spawnYaw: 2.8,
    verification: 'heritage-approx',
    osmRef: 'Ways 913244104/4105 · Pond 951468052',
    assetRef: 'courtyard_pancha_deval',
    sourceNote:
      'Building quadrangle & Rajarajeshwari Pokhari verified in OSM south of Aryaghat; Pancha Deval dome detailing is provisional.',
    description:
      'Five-shrine 19th-century Shah-era sattal quadrangle beside the historic Rajarajeshwari pond south of Aryaghat.',
  }),
  makeLandmark({
    id: 'kailash',
    name: 'Kailash Ridge',
    nepaliName: 'कैलाश डाँडा',
    category: 'hill',
    lat: 27.71198,
    lon: 85.34842,
    elevationAsl: 1331,
    spawnOffset: [0, 12],
    spawnYaw: 0,
    verification: 'osm-verified',
    osmRef: 'Way 201527615',
    assetRef: 'terrain_kailash_hill',
    sourceNote: 'Hill perimeter verified via OSM Way 201527615; SRTM 30m elevation 1330–1334m.',
    description:
      'Sacred elevated plateau north of the Main Temple overlooking Gaurighat and the northern bend of the Bagmati.',
  }),
  makeLandmark({
    id: 'bhasmeshwar-gaurighat',
    name: 'Gaurighat & Bhasmeshwar',
    nepaliName: 'गौरीघाट भस्मेश्वर',
    category: 'bridge',
    lat: 27.712865,
    lon: 85.349585,
    elevationAsl: 1315,
    spawnOffset: [-12, 8],
    spawnYaw: -1.4,
    verification: 'osm-verified',
    osmRef: 'Node 2613093223 · Bridge 112664385',
    assetRef: 'ghat_gaurighat_north',
    sourceNote: 'Shrine node & northern river bridge verified via OSM Node 2613093223 & Way 112664385.',
    description:
      'Northern river crossing and sacred Gaurighat bathing bank where the Bagmati curves southward past Kailash Hill.',
  }),
];

/**
 * Even-odd point-in-polygon check in local XZ space.
 */
export function pointInPolygon(x: number, z: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    const intersect =
      zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}
