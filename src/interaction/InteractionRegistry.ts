import { PASHUPATI_LANDMARKS } from '../geo/pashupatiData';
import type {
  HeritageDiagramKind,
  HeritageInfoCard,
  InteractableCategory,
  JournalSectionId,
  LandmarkCategory,
  WorldInfoBoardData,
} from '../types/explorer';
import { pagodaLocalToWorld, PAGODA_CENTER } from '../world/terrainMath';

export interface GateSpec {
  id: string;
  label: string;
  subtitle: string;
  x: number;
  z: number;
  rotY: number;
  halfWidth: number;
  initiallyOpen: boolean;
  journalSection: JournalSectionId;
  card?: HeritageInfoCard;
}

export interface LockedDoorSpec {
  id: string;
  label: string;
  subtitle: string;
  x: number;
  z: number;
  yOffset: number;
  rotY: number;
  mountVisualProxy: boolean;
  journalSection: JournalSectionId;
  reasonMessage: string;
  card: HeritageInfoCard;
}

export interface BellSpec {
  id: string;
  label: string;
  subtitle: string;
  x: number;
  z: number;
  yOffset: number;
  rotY: number;
  scale: number;
  pitch: number;
  deepTone: boolean;
  cooldownSec: number;
  attachedPagodaPivot?: 'north' | 'south';
  journalSection: JournalSectionId;
  card?: HeritageInfoCard;
}

export interface PrayerWheelSpec {
  id: string;
  label: string;
  subtitle: string;
  x: number;
  z: number;
  rotY: number;
  cylinderCount: number;
  cooldownSec: number;
  journalSection: JournalSectionId;
  card?: HeritageInfoCard;
}

export interface LampSpec {
  id: string;
  label: string;
  subtitle: string;
  x: number;
  z: number;
  flameYOffset: number;
  hasOwnStand: boolean;
  initiallyLit: boolean;
  cooldownSec: number;
  journalSection: JournalSectionId;
  card?: HeritageInfoCard;
}

export interface BenchSpec {
  id: string;
  label: string;
  subtitle: string;
  x: number;
  z: number;
  seatYaw: number;
}

export interface BoardSpec {
  id: string;
  x: number;
  z: number;
  rotY: number;
  kind: Extract<InteractableCategory, 'plaque' | 'inspect' | 'viewpoint'>;
  mountGeometry: 'board' | 'stele' | 'viewpoint-marker' | 'invisible-proxy';
  proxyRadius: number;
  proxyHeight: number;
  proxyYOffset: number;
  journalSection: JournalSectionId;
  actionLabel: string;
  data: WorldInfoBoardData;
  card: HeritageInfoCard;
}

const NORTH_BELL = pagodaLocalToWorld(-10.4, 6.9);
const SOUTH_BELL = pagodaLocalToWorld(-10.4, -6.9);
const SOUTH_LAMP = pagodaLocalToWorld(-11.8, -4.4);
const NORTH_LAMP = pagodaLocalToWorld(-11.8, 4.4);
const WEST_SILVER_DOOR = pagodaLocalToWorld(-4.82, 0);
const SOUTH_SILVER_DOOR = pagodaLocalToWorld(0, 4.82);
const NANDI_POS = pagodaLocalToWorld(-14.5, 0);
const TUNDAL_POS = pagodaLocalToWorld(-6.6, -2.9);
const VASUKI_PLAQUE_POS = pagodaLocalToWorld(12.2, 6.8);
const PAGODA_WORLD_ROT = -(PAGODA_CENTER.rotRad - Math.PI / 2);

export const WORLD_GATE_SPECS: GateSpec[] = [
  {
    id: 'gate-west-precinct',
    label: 'Western Timber Gate',
    subtitle: 'Precinct Entrance · Hinged Newari Frame',
    x: -32.8,
    z: -25.0,
    rotY: 0.08,
    halfWidth: 1.55,
    initiallyOpen: false,
    journalSection: 'architecture',
    card: {
      id: 'gate-west-precinct',
      title: 'Western Precinct Timber Gate',
      nepaliTitle: 'पश्चिम काष्ठ प्रवेशद्वार',
      subtitle: 'Deopatan Approach Gateway',
      categoryLabel: 'Architecture & Gates',
      overview:
        'A carved hardwood two-leaf gate framing the northwestern stone walkway into the Pashupatinath courtyard enclosure.',
      significance:
        'Traditional temple thresholds mark the transition from outer town streets into the quiet sacred flagstone precinct.',
      architectureNote:
        'Joined dark sal-timber leaves swing on bronze strap pivots between granite jamb posts capped with carved wood finials.',
      elevationNote: '1,313m ASL · Northwest Courtyard Approach',
      heritageNote: 'Open or close the gate to walk through; obstacle-aware hinge physics prevent clipping.',
      verification: 'provisional',
      diagramKind: 'door',
    },
  },
  {
    id: 'gate-guhyeshwari-west',
    label: 'Guhyeshwari Courtyard Gate',
    subtitle: 'Shakti Peetha Perimeter · Timber Portal',
    x: 439.14,
    z: -82.7,
    rotY: 0.0,
    halfWidth: 1.48,
    initiallyOpen: true,
    journalSection: 'architecture',
    card: {
      id: 'gate-guhyeshwari-west',
      title: 'Guhyeshwari Courtyard Timber Gate',
      nepaliTitle: 'गुह्येश्वरी प्रवेशद्वार',
      subtitle: 'OSM Precinct Wall Opening · Way 1363541450',
      categoryLabel: 'Architecture & Gates',
      overview:
        'A traditional hinged timber portal spanning the western entry gap in the brick perimeter wall of the Guhyeshwari enclosure.',
      significance:
        'Guides pilgrims descending from Mrigasthali Ridge or crossing from the Bagmati footbridge into the Shakti Peetha courtyard.',
      architectureNote:
        'Framed against weathered terracotta brick masonry jambs aligned with the surveyed Guhyeshwari precinct boundary.',
      elevationNote: '1,319m ASL · Eastern Bagmati Valley',
      heritageNote: 'Gate jambs align with the surveyed OSM perimeter wall entrance.',
      verification: 'osm-verified',
      osmRef: 'Precinct Way 1363541450',
      diagramKind: 'door',
    },
  },
];

export const LOCKED_DOOR_SPECS: LockedDoorSpec[] = [
  {
    id: 'door-sanctum-west',
    label: 'Western Silver Sanctum Door',
    subtitle: 'Pashupatinath Garbhagriha · Restricted Entry',
    x: WEST_SILVER_DOOR.x,
    z: WEST_SILVER_DOOR.z,
    yOffset: 2.0,
    rotY: PAGODA_WORLD_ROT - Math.PI / 2,
    mountVisualProxy: false,
    journalSection: 'architecture',
    reasonMessage:
      'Sanctum threshold remains closed in keeping with temple custom; observe the silver repoussé doorway and gilded torana from the veranda.',
    card: {
      id: 'door-sanctum-west',
      title: 'Pashupatinath Silver Sanctum Door',
      nepaliTitle: 'रजत गर्भगृह द्वार',
      subtitle: 'Western Cardinal Portal · Garbhagriha',
      categoryLabel: 'Sacred Thresholds',
      architecturalClass: 'Malla Newar Pagoda Sanctum Portal',
      overview:
        'Facing Nandi along the principal courtyard axis, this repoussé silver-clad doorway frames the western threshold to the central Garbhagriha.',
      significance:
        'By living temple custom at Pashupatinath, entry inside the inner Garbhagriha sanctuary is restricted; visitors honor the doorway from the outer veranda.',
      documentedHistory:
        'Silver sheet cladding and ornate arched toranas were installed and periodically renewed under Malla and early Shah royal patronage surrounding the 1697 CE pagoda reconstruction.',
      traditionAndLegend:
        'In Shaiva liturgical tradition, the western portal faces the Sadyojata aspect of the five-faced Mukhalinga and stands in direct gaze of Nandi.',
      architectureNote:
        'Flanked by triple-stepped carved timber frames, repoussé silver relief panels, and an arched gilded copper torana bearing guardian and lotus motifs.',
      materialsNote: 'Repoussé hammered silver cladding over sal timber, brass lock plates, gilded copper torana.',
      dimensionsNote: 'Sanctum portal opening ~2.4m wide × 2.8m tall within main 19.48m × 19.20m plinth.',
      elevationNote: '1,315m ASL · Main Pagoda Plinth',
      heritageNote: 'Permanently closed in respect for living sanctuary tradition.',
      sourceAttribution: 'UNESCO WHC #121 · PADT Architectural Documentation',
      verification: 'osm-verified',
      osmRef: 'Way 913170315 · UNESCO WHC #121',
      diagramKind: 'door',
    },
  },
  {
    id: 'door-sanctum-south',
    label: 'Southern Silver Sanctum Door',
    subtitle: 'Pashupatinath Garbhagriha · Restricted Entry',
    x: SOUTH_SILVER_DOOR.x,
    z: SOUTH_SILVER_DOOR.z,
    yOffset: 2.0,
    rotY: PAGODA_WORLD_ROT,
    mountVisualProxy: false,
    journalSection: 'architecture',
    reasonMessage:
      'Sanctum doorways remain closed to non-officiating visitors in accordance with Pashupatinath tradition.',
    card: {
      id: 'door-sanctum-south',
      title: 'Southern Sanctum Silver Portal',
      nepaliTitle: 'दक्षिण रजत द्वार',
      subtitle: 'Main Pagoda · Four-Faced Mukhalinga Axis',
      categoryLabel: 'Sacred Thresholds',
      architecturalClass: 'Malla Newar Pagoda Sanctum Portal',
      overview:
        'One of four cardinal doorways oriented symmetrically around the central brick sanctum, matching the four cardinal faces of the Pashupati Mukhalinga inside.',
      significance:
        'Each cardinal portal traditionally aligns with an aspect of Shiva—Sadyojata, Vamadeva, Aghora, and Tatpurusha.',
      documentedHistory:
        'Integral to the symmetrical square plan of the 1697 CE pagoda core, echoed in the raised four-sided ambulatory veranda.',
      traditionAndLegend:
        'Ritual texts associate the southern opening with Aghora-rudra and daily southern circumambulation offerings.',
      architectureNote:
        'Inset within thick Newari brick walls framed by mortise-and-tenon sal timber and repoussé silver metal cladding.',
      materialsNote: 'Silver-plated wooden door leaves, brass door bosses, Telia brick jambs.',
      elevationNote: '1,315m ASL · Southern Veranda',
      heritageNote: 'Observe from the circumambulation veranda.',
      sourceAttribution: 'PADT Heritage Inventory · UNESCO WHC #121',
      verification: 'osm-verified',
      osmRef: 'Way 913170315',
      diagramKind: 'pagoda',
    },
  },
];

export const TEMPLE_BELL_SPECS: BellSpec[] = [
  {
    id: 'courtyard-north-bell',
    label: 'North Courtyard Bronze Bell',
    subtitle: 'Western Sanctuary Approach · Clear Mid Tone',
    x: NORTH_BELL.x,
    z: NORTH_BELL.z,
    yOffset: 1.65,
    rotY: PAGODA_WORLD_ROT,
    scale: 0.96,
    pitch: 1.04,
    deepTone: false,
    cooldownSec: 1.4,
    attachedPagodaPivot: 'north',
    journalSection: 'ritual-objects',
    card: {
      id: 'courtyard-north-bell',
      title: 'North Courtyard Temple Bell (Ghanta)',
      nepaliTitle: 'उत्तर प्राङ्गण घण्ट',
      subtitle: 'Cast Bronze Bell · Western Forecourt',
      categoryLabel: 'Bells & Acoustic Craft',
      overview:
        'Suspended from a carved sal-timber lintel beside the Dipastambha pillars, this medium cast-bronze bell rings clear harmonics across the stone courtyard.',
      significance:
        'In Himalayan temple architecture, bells produce resonant overtones marking respectful arrival before approaching the shrine steps.',
      architectureNote:
        'Supported by twin granite uprights, mortised timber yoke beam, and an iron-bronze clapper suspended from the crown ring.',
      elevationNote: '1,314m ASL · Western Courtyard',
      heritageNote: 'Press Interact to swing the bell cleanly on its top yoke pivot.',
      verification: 'provisional',
      diagramKind: 'bell',
    },
  },
  {
    id: 'courtyard-south-bell',
    label: 'South Courtyard Great Bell',
    subtitle: 'Western Sanctuary Approach · Deep Resonance',
    x: SOUTH_BELL.x,
    z: SOUTH_BELL.z,
    yOffset: 1.65,
    rotY: PAGODA_WORLD_ROT,
    scale: 1.12,
    pitch: 0.86,
    deepTone: true,
    cooldownSec: 1.6,
    attachedPagodaPivot: 'south',
    journalSection: 'ritual-objects',
    card: {
      id: 'courtyard-south-bell',
      title: 'South Courtyard Great Bronze Bell',
      nepaliTitle: 'दक्षिण महाघण्ट',
      subtitle: 'Heavy Cast Bronze · Low Harmonic Register',
      categoryLabel: 'Bells & Acoustic Craft',
      overview:
        'The heavier counterpart of the twin courtyard bells, cast with thicker bronze walls that sustain a deep, lingering fundamental pitch.',
      significance:
        'Deep courtyard bells carry across the Bagmati gorge, audible from the opposite eastern steps of Pandra Shivalaya.',
      architectureNote:
        'Wider flared sound-bow rim and heavier clapper produce slower pendulum oscillation and richer bass partials.',
      elevationNote: '1,314m ASL · Western Courtyard',
      heritageNote: 'Press Interact to ring and listen to its spatial decay across the courtyard.',
      verification: 'provisional',
      diagramKind: 'bell',
    },
  },
  {
    id: 'bhuwaneshwari-bell',
    label: 'Bhuwaneshwari Shrine Bell',
    subtitle: 'Southwest Precinct · Bright Tone',
    x: -15.4,
    z: 29.8,
    yOffset: 1.55,
    rotY: 0.4,
    scale: 0.78,
    pitch: 1.16,
    deepTone: false,
    cooldownSec: 1.2,
    journalSection: 'ritual-objects',
  },
  {
    id: 'ram-mandir-bell',
    label: 'Pandra Shivalaya Terrace Bell',
    subtitle: 'Eastern Bagmati Steps · Warm Tone',
    x: 45.2,
    z: 57.4,
    yOffset: 1.6,
    rotY: 1.98,
    scale: 0.9,
    pitch: 0.94,
    deepTone: true,
    cooldownSec: 1.4,
    journalSection: 'ritual-objects',
  },
  {
    id: 'goraknath-bell',
    label: 'Goraknath Hilltop Bell',
    subtitle: 'Mrigasthali Ridge · Crisp Mountain Tone',
    x: 273.5,
    z: -2.4,
    yOffset: 1.6,
    rotY: -1.1,
    scale: 0.84,
    pitch: 1.09,
    deepTone: false,
    cooldownSec: 1.3,
    journalSection: 'ritual-objects',
  },
  {
    id: 'guhyeshwari-bell',
    label: 'Guhyeshwari Enclosure Bell',
    subtitle: 'Shakti Peetha Courtyard · Deep Tone',
    x: 452.6,
    z: -86.6,
    yOffset: 1.65,
    rotY: -0.95,
    scale: 1.02,
    pitch: 0.9,
    deepTone: true,
    cooldownSec: 1.5,
    journalSection: 'ritual-objects',
  },
];

export const PRAYER_WHEEL_SPECS: PrayerWheelSpec[] = [
  {
    id: 'wheel-courtyard-north',
    label: 'Courtyard Mani Prayer Wheels',
    subtitle: 'Carved Timber Gallery · 5 Brass Cylinders',
    x: -16.2,
    z: -19.5,
    rotY: -0.98,
    cylinderCount: 5,
    cooldownSec: 0.85,
    journalSection: 'ritual-objects',
    card: {
      id: 'wheel-courtyard-north',
      title: 'Himalayan Mani Prayer Wheel Gallery',
      nepaliTitle: 'माने चक्र पङ्क्ति',
      subtitle: 'Embossed Copper & Brass Cylinders',
      categoryLabel: 'Sacred Craft & Objects',
      overview:
        'A timber-framed bank of embossed copper and brass cylinders mounted on vertical iron spindles along the northern pilgrim walkway.',
      significance:
        'Used by Himalayan Buddhist and syncretic Kathmandu Valley pilgrims who turn the wheels clockwise while walking past sacred precincts.',
      architectureNote:
        'Each hammered brass drum turns smoothly on brass bearing collars beneath a sloped Newari timber shingle canopy.',
      elevationNote: '1,313m ASL · North Courtyard Approach',
      heritageNote: 'Press Interact to set all five cylinders spinning with natural inertia.',
      verification: 'provisional',
      diagramKind: 'wheel',
    },
  },
  {
    id: 'wheel-mrigasthali-trail',
    label: 'Mrigasthali Ridge Prayer Wheels',
    subtitle: 'Sleshmantak Path · Embossed Brass Cylinders',
    x: 269.6,
    z: 5.2,
    rotY: -1.12,
    cylinderCount: 4,
    cooldownSec: 0.85,
    journalSection: 'ritual-objects',
  },
];

export const SACRED_LAMP_SPECS: LampSpec[] = [
  {
    id: 'lamp-dipastambha-south',
    label: 'Southern Dipastambha Pillar',
    subtitle: 'Stone & Gilded Copper Oil Lamp Pillar',
    x: SOUTH_LAMP.x,
    z: SOUTH_LAMP.z,
    flameYOffset: 3.68,
    hasOwnStand: false,
    initiallyLit: true,
    cooldownSec: 1.0,
    journalSection: 'ritual-objects',
    card: {
      id: 'lamp-dipastambha-south',
      title: 'Twin Dipastambha Oil Pillars',
      nepaliTitle: 'दीपस्तम्भ',
      subtitle: 'Carved Stone Shafts & Gilded Copper Bowls',
      categoryLabel: 'Sacred Lamps & Courtyards',
      overview:
        'Standing symmetrically on either side of the Nandi axis, these carved stone columns support hammered bronze and gilded-copper oil lamp basins.',
      significance:
        'Lit during evening Sandhya Aarti and major festivals, oil lamps illuminate the western temple facade and courtyard.',
      architectureNote:
        'Octagonal granite pedestal, tapered monolithic shaft, lotus-molded collar, and tiered copper oil bowl.',
      elevationNote: '1,314m ASL · Western Courtyard Forecourt',
      heritageNote: 'Interact to observe or kindle the ceremonial wick flame.',
      verification: 'provisional',
      diagramKind: 'shrine',
    },
  },
  {
    id: 'lamp-dipastambha-north',
    label: 'Northern Dipastambha Pillar',
    subtitle: 'Stone & Gilded Copper Oil Lamp Pillar',
    x: NORTH_LAMP.x,
    z: NORTH_LAMP.z,
    flameYOffset: 3.68,
    hasOwnStand: false,
    initiallyLit: true,
    cooldownSec: 1.0,
    journalSection: 'ritual-objects',
  },
  {
    id: 'lamp-pandra-diya',
    label: 'Riverfront Brass Oil Lamp Stand',
    subtitle: 'Pandra Shivalaya Terrace · Evening Offering Stand',
    x: 45.4,
    z: 53.2,
    flameYOffset: 1.24,
    hasOwnStand: true,
    initiallyLit: false,
    cooldownSec: 1.0,
    journalSection: 'ritual-objects',
  },
];

export const WORLD_BENCH_SPECS: BenchSpec[] = [
  {
    id: 'bench-courtyard-west',
    label: 'Courtyard Stone Bench',
    subtitle: 'Quiet view of Pashupatinath & Nandi',
    x: -17.4,
    z: -2.4,
    seatYaw: -Math.PI / 2,
  },
  {
    id: 'bench-pandra-overlook',
    label: 'Bagmati Viewing Bench',
    subtitle: 'Overlooking the sacred river & ghats',
    x: 44.6,
    z: 39.2,
    seatYaw: Math.PI * 0.62,
  },
  {
    id: 'bench-goraknath-ridge',
    label: 'Mrigasthali Ridge Bench',
    subtitle: 'Rest beneath Sleshmantak canopy',
    x: 263.8,
    z: 11.4,
    seatYaw: -1.0,
  },
];

export const HERITAGE_INFO_SPECS: BoardSpec[] = [
  {
    id: 'board-main-courtyard',
    x: -16.8,
    z: -13.8,
    rotY: -2.2,
    kind: 'plaque',
    mountGeometry: 'board',
    proxyRadius: 0.9,
    proxyHeight: 1.9,
    proxyYOffset: 1.0,
    journalSection: 'landmarks',
    actionLabel: 'Read Heritage Plaque',
    data: {
      id: 'board-main-courtyard',
      title: 'Pashupatinath Courtyard & Main Pagoda',
      subtitle: 'UNESCO World Heritage Site · Way 913170315',
      body: 'Dating back to the 5th century and rebuilt in 1697 CE, the two-tier gilded copper pagoda houses the sacred Jyotirlinga facing four cardinal silver doors. Visitors may walk the flagstone courtyard around Nandi and the Dipastambha oil pillars; entry inside the inner Garbhagriha sanctum remains restricted to devotees in keeping with temple custom.',
      elevationNote: '1,312m – 1,314m ASL · Western Precinct Enclosure',
      heritageNote: 'Observe quietly and preserve ritual boundaries along the inner portico.',
    },
    card: {
      id: 'board-main-courtyard',
      title: 'Pashupatinath Main Pagoda',
      nepaliTitle: 'पशुपतिनाथ मन्दिर',
      subtitle: 'UNESCO World Heritage Monument · Kathmandu',
      categoryLabel: 'Verified Landmark Plaque',
      architecturalClass: 'Two-Tier Nepalese Newar Pagoda',
      overview:
        'A two-tier gilded copper Nepalese pagoda seated on an elevated stone plinth overlooking the Bagmati River, standing in its present form since 1697 CE.',
      significance:
        'Revered as one of the premier Shiva sanctuaries of South Asia, set within a courtyard rich in Licchavi-period stone inscriptions.',
      documentedHistory:
        'Epigraphic records from the Licchavi era attest to a prominent sanctuary here by at least the 5th–7th centuries CE; after severe timber decay, the current two-tier pagoda was rebuilt in 1697 CE during the reign of King Bhupatindra Malla.',
      traditionAndLegend:
        'Sacred chronicles (Nepala Mahatmya and Himavatkhanda) recount Lord Shiva taking the form of a golden deer in Sleshmantak Forest before revealing himself along the Bagmati banks.',
      architectureNote:
        'Gilded copper standing-seam roofs, curved corner eaves, 24 carved sal-wood veranda columns, angled Tundal roof struts, triple-bay Sanjhya windows, and crowned Pataka banner & Gajur pinnacle.',
      materialsNote: 'Dressed basalt & sandstone plinth, Telia clay brick, mortised sal timber, hammered gilded copper, silver door sheeting.',
      dimensionsNote: 'Base plinth 19.48m × 19.20m · Reconstructed pinnacle height ~23.5m (documented ~23.6m).',
      elevationNote: '1,314m ASL · Western Courtyard Plinth',
      heritageNote: 'Footprint & orientation verified from OpenStreetMap Way 913170315.',
      sourceAttribution: 'Nepal Tourism Board · UNESCO WHC #121 · OpenStreetMap',
      verification: 'osm-verified',
      osmRef: 'Way 913170315 · UNESCO WHC #121',
      diagramKind: 'pagoda',
    },
  },
  {
    id: 'board-pandra-promenade',
    x: 38.6,
    z: 50.8,
    rotY: 1.95,
    kind: 'plaque',
    mountGeometry: 'board',
    proxyRadius: 0.9,
    proxyHeight: 1.9,
    proxyYOffset: 1.0,
    journalSection: 'landmarks',
    actionLabel: 'Read Heritage Plaque',
    data: {
      id: 'board-pandra-promenade',
      title: 'Pandra Shivalaya & Bagmati Riverfront',
      subtitle: 'Eastern Viewing Terrace · 15 Shiva Shrines',
      body: 'Constructed across tiered stone embankments on the eastern bank, the Pandra Shivalaya shrines look directly across the Bagmati River toward the Main Temple and Aryaghat. Two pedestrian stone arch bridges span the current below, linking the eastern terrace to the north courtyard path.',
      elevationNote: '1,311m – 1,315m ASL · East Bank Promenade',
      heritageNote: 'Active Aryaghat cremation platforms on the opposite bank remain off-limits out of respect.',
    },
    card: {
      id: 'board-pandra-promenade',
      title: 'Pandra Shivalaya Terraces',
      nepaliTitle: 'पन्ध्र शिवालय',
      subtitle: 'Eastern Riverbank Row Shrines',
      categoryLabel: 'Verified Landmark Plaque',
      architecturalClass: '19th-Century Rana-Era Chaitya & Pyramidal Shivalaya Row',
      overview:
        'A rhythmic stone colonnade of square Shiva shrines aligned along the eastern embankment directly facing the Main Pagoda across the Bagmati.',
      significance:
        'These uniform riverfront memorials form the primary eastern terrace overlooking the Bagmati ghats and evening Aarati.',
      documentedHistory:
        'Erected during the mid-19th-century Shah and Rana periods by court patrons along the terraced east bank north of the Ram Mandir enclosure.',
      traditionAndLegend:
        'Each small sanctuary houses a consecrated Shivalinga dedicated in memory of forebears beside the sacred waters of the Bagmati.',
      architectureNote:
        'Whitewashed bajra-plastered brick cubes crowned with hemispherical domes and lotus finials, backed by stepped pyramidal shrines along the upper terrace.',
      materialsNote: 'Brick masonry, breathable lime-surkhi (bajra) plaster, carved granite plinth steps, brass Gajur.',
      dimensionsNote: 'Lower chaitya footprints ~4.6m × 4.5m; upper pyramidal shrines ~5.8m × 5.6m.',
      elevationNote: '1,315m ASL · East Bank Promenade',
      heritageNote: 'Active Aryaghat steps across the river remain respectfully restricted.',
      sourceAttribution: 'Kathmandu Valley Heritage Documentation · OSM Survey',
      verification: 'osm-verified',
      osmRef: 'Ways 1032548353–1032548363',
      diagramKind: 'shrine',
    },
  },
  {
    id: 'board-mrigasthali-steps',
    x: 45.2,
    z: 64.2,
    rotY: -1.15,
    kind: 'plaque',
    mountGeometry: 'board',
    proxyRadius: 0.9,
    proxyHeight: 1.9,
    proxyYOffset: 1.0,
    journalSection: 'landmarks',
    actionLabel: 'Read Heritage Plaque',
    data: {
      id: 'board-mrigasthali-steps',
      title: 'Mrigasthali Ridge Ascent',
      subtitle: 'Sleshmantak Woodland Stairway · Way 32911668',
      body: 'This long carved stone stairway climbs roughly 40 meters up the sacred wooded ridge of Mrigasthali (Sleshmantak Forest), leading to the hilltop Shiva shrine, Goraknath Temple, Vishwarupa Quadrangle, and the forested trail down to Guhyeshwari Shakti Peetha.',
      elevationNote: '1,313m → 1,354m ASL · ~41m vertical climb',
      heritageNote: 'Follow the stone stairways and cleared woodland footpaths.',
    },
    card: {
      id: 'board-mrigasthali-steps',
      title: 'Mrigasthali (Sleshmantak) Stairway',
      nepaliTitle: 'मृगस्थली सिँढी मार्ग',
      subtitle: 'Hillside Forest Ascent · Way 32911668',
      categoryLabel: 'Trail & Terrain Plaque',
      architecturalClass: 'Stepped Granite Hillside Processional Way',
      overview:
        'Flagstone steps ascending steeply from the eastern Pandra Shivalaya terrace into the shaded woodland of Mrigasthali Hill.',
      significance:
        'Links the riverside ghats to ancient hilltop sanctuaries including Mrigasthali Shiva Temple, Goraknath Mandir, and Vishwarupa.',
      documentedHistory:
        'Maintained as a traditional pilgrimage corridor within the PADT-protected Sleshmantak grove connecting riverside shrines with hilltop Nath & Shiva monuments.',
      traditionAndLegend:
        'Known as Sleshmantak Van, where Shiva wandered in deer form and where spotted deer still inhabit the protected woodland reserve.',
      architectureNote:
        'Dressed granite treads and low stone retaining walls stepped directly into the 40m-high hillside ridge verified by NASA SRTM 30m elevation data.',
      elevationNote: '1,313m → 1,354m ASL · East Bank Ridge',
      heritageNote: 'Follow cleared woodland stairways and trails.',
      sourceAttribution: 'PADT Master Plan · NASA SRTM 30m · OSM Way 32911668',
      verification: 'osm-verified',
      osmRef: 'Way 32911668 · NASA SRTM 30m',
      diagramKind: 'ghat',
    },
  },
  {
    id: 'inscription-courtyard-stele',
    x: -9.5,
    z: -17.2,
    rotY: -2.2,
    kind: 'plaque',
    mountGeometry: 'stele',
    proxyRadius: 0.75,
    proxyHeight: 1.7,
    proxyYOffset: 0.85,
    journalSection: 'architecture',
    actionLabel: 'Read Stone Inscription',
    data: {
      id: 'inscription-courtyard-stele',
      title: 'Courtyard Stone Stele (Shilalekh)',
      subtitle: 'Inscribed Stone Pillar · Licchavi–Malla Epigraphy',
      body: 'Carved basalt and sandstone steles across the Pashupatinath courtyard record temple endowments, shrine repairs, and civic inscriptions dating back to the Licchavi era (5th–8th centuries CE).',
      elevationNote: '1,314m ASL · Northwest Courtyard',
      heritageNote: 'Representative courtyard epigraphy marker based on Pashupatinath courtyard records.',
    },
    card: {
      id: 'inscription-courtyard-stele',
      title: 'Courtyard Shilalekh Stone Stele',
      nepaliTitle: 'प्राङ्गण शिलालेख',
      subtitle: 'Carved Sandstone Epigraphic Stele',
      categoryLabel: 'Stone Inscription',
      architecturalClass: 'Licchavi & Malla Commemorative Shilalekh',
      overview:
        'An arched stone stele carved in relief, commemorating historic temple endowments and courtyard stonework.',
      significance:
        'Pashupatinath preserves some of the earliest dated Sanskrit inscriptions in the Kathmandu Valley, documenting centuries of unbroken patronage.',
      documentedHistory:
        'Inscriptions including King Jayadeva II’s 733 CE stele and earlier 5th–6th century Licchavi charters establish continuous historical records of endowments and repairs.',
      architectureNote:
        'Monolithic dressed sandstone slab mounted on a stepped granite lotus plinth with a carved chaitya-arch crest.',
      materialsNote: 'Fine-grained local sandstone slab on granite base.',
      elevationNote: '1,314m ASL · Western Forecourt',
      heritageNote: 'Exact script placement is representative; historical tradition is documented in Kathmandu Valley epigraphy.',
      sourceAttribution: 'Department of Archaeology Nepal · Licchavi Epigraphy Corpus',
      verification: 'heritage-approx',
      diagramKind: 'shrine',
    },
  },
  {
    id: 'inspect-nandi-statue',
    x: NANDI_POS.x,
    z: NANDI_POS.z,
    rotY: PAGODA_WORLD_ROT,
    kind: 'inspect',
    mountGeometry: 'invisible-proxy',
    proxyRadius: 1.9,
    proxyHeight: 2.2,
    proxyYOffset: 1.1,
    journalSection: 'architecture',
    actionLabel: 'Inspect Nandi Monument',
    data: {
      id: 'inspect-nandi-statue',
      title: 'Great Gilded Nandi Bull Monument',
      subtitle: 'Guardian Vahana Facing the Western Sanctum',
      body: 'Seated recumbent on an elevated carved stone plinth directly along the western axis of Pashupatinath, the gilded bronze bull Nandi gazes unwaveringly toward the western silver doorway.',
      elevationNote: '1,314m ASL · Main Courtyard Axis',
      heritageNote: 'Inspect architectural craftsmanship around the pedestal without climbing the plinth.',
    },
    card: {
      id: 'inspect-nandi-statue',
      title: 'Gilded Bronze Nandi Monument',
      nepaliTitle: 'नन्दी प्रतिमा',
      subtitle: 'Recumbent Sacred Bull · Western Forecourt',
      categoryLabel: 'Monument Inspection',
      architecturalClass: 'Monumental Repoussé Gilded Copper Sculpture',
      overview:
        'A monumental gilded-copper and bronze sculpture of Nandi resting on an ornate carved stone pedestal aligned straight toward the western sanctum door.',
      significance:
        'As Shiva’s eternal mount and doorkeeper, Nandi anchors the visual centerpiece of the western courtyard.',
      documentedHistory:
        'Cast and clad in gilded metal sheets on the central forecourt plinth during historic royal renovations of the western plaza.',
      traditionAndLegend:
        'Devotees traditionally greet Nandi first and look toward the western sanctum portal across his shoulder in reverence.',
      architectureNote:
        'Repoussé gilded copper sheets hammered over a structural core atop stepped granite molding and lotus-carved base relief.',
      materialsNote: 'Gilded copper sheeting, cast bronze trimmings, carved basalt & granite pedestal.',
      elevationNote: '1,314m ASL · Western Axis',
      heritageNote: 'Courtyard location matches Node/Way alignment directly west of Way 913170315.',
      sourceAttribution: 'UNESCO WHC #121 · Kathmandu Valley Inventory',
      verification: 'heritage-approx',
      osmRef: 'Way 1328797215 Precinct',
      diagramKind: 'nandi',
    },
  },
  {
    id: 'inspect-tundal-struts',
    x: TUNDAL_POS.x,
    z: TUNDAL_POS.z,
    rotY: PAGODA_WORLD_ROT,
    kind: 'inspect',
    mountGeometry: 'invisible-proxy',
    proxyRadius: 1.5,
    proxyHeight: 3.4,
    proxyYOffset: 2.2,
    journalSection: 'architecture',
    actionLabel: 'Inspect Carved Timber Struts',
    data: {
      id: 'inspect-tundal-struts',
      title: 'Newari Carved Sal-Wood Tundal Struts',
      subtitle: '45° Load-Bearing Roof Brackets & Eaves',
      body: 'Angled hardwood struts transfer the wide overhanging copper roof loads down onto the carved timber veranda frieze, sculpted with guardian figures, floral scrolls, and temple iconography.',
      elevationNote: '1,315m ASL · Main Pagoda Veranda',
      heritageNote: 'Look upward beneath the lower gilded eave to study the bracket geometry.',
    },
    card: {
      id: 'inspect-tundal-struts',
      title: 'Carved Tundal Roof Struts & Colonnade',
      nepaliTitle: 'टुँडाल र काष्ठकला',
      subtitle: 'Cantilevered Newari Timber Craftsmanship',
      categoryLabel: 'Architectural Detail',
      architecturalClass: 'Newari Pegged Timber-Frame Cantilever System',
      overview:
        'Deeply overhanging pagoda roofs rely on diagonal sal-wood struts (tundal) mortised into wall cornices without iron nails.',
      significance:
        'This flexible interlocking timber system helps traditional Kathmandu Valley pagodas withstand monsoon rain and seismic tremors.',
      documentedHistory:
        'Replaced selectively during heritage conservation cycles using seasoned Shorea robusta (sal) timber carved by hereditary Kathmandu Valley artisans.',
      architectureNote:
        'Joined sal-wood beams, projecting rafter ends (dhalin), gilded corbel brackets, and turned veranda pillars seated on stone column bases.',
      materialsNote: 'Seasoned sal hardwood (Shorea robusta), carved timber pegs, stone column bases.',
      elevationNote: '1,315m ASL · Main Temple Veranda',
      heritageNote: 'Timber proportions follow documented Malla-period Newari pagoda construction.',
      sourceAttribution: 'UNESCO Seismic Heritage Conservation Guidelines',
      verification: 'heritage-approx',
      osmRef: 'Way 913170315 Facade',
      diagramKind: 'pagoda',
    },
  },
  {
    id: 'viewpoint-aryaghat',
    x: -17.8,
    z: 72.5,
    rotY: 1.85,
    kind: 'viewpoint',
    mountGeometry: 'viewpoint-marker',
    proxyRadius: 0.9,
    proxyHeight: 1.6,
    proxyYOffset: 0.9,
    journalSection: 'viewpoints',
    actionLabel: 'Observe Riverfront Overlook',
    data: {
      id: 'viewpoint-aryaghat',
      title: 'Bagmati River & Aryaghat Overlook',
      subtitle: 'West Bank Promenade · Sacred Ghats Panorama',
      body: 'From the public steps north of the Aryaghat bridge, the Bagmati flows southward beneath carved stone arches flanked by ritual ghats on the west and the fifteen Shivalaya shrines on the east.',
      elevationNote: '1,310m ASL · West Riverbank Overlook',
      heritageNote: 'Maintain respectful distance from active cremation platforms south of the bridge.',
    },
    card: {
      id: 'viewpoint-aryaghat',
      title: 'Bagmati & Aryaghat Riverfront Overlook',
      nepaliTitle: 'वागमती र आर्यघाट दृश्य',
      subtitle: 'Public Stone Steps · OSM Way 80913711',
      categoryLabel: 'Heritage Viewpoint',
      architecturalClass: 'Stepped Ashlar Stone Riverbank Ghat & Arch Bridge',
      overview:
        'A stepped granite overlook above the Aryaghat arch bridge framing both riverbanks of the sacred Bagmati corridor.',
      significance:
        'For centuries, Kathmandu Valley life, prayer, and final rites have met beside these flowing waters at the foot of Pashupatinath.',
      documentedHistory:
        'Expanded with carved stone embankments, royal bathing steps, and arched crossings through the late Malla, Shah, and Rana eras; restored periodically by PADT.',
      traditionAndLegend:
        'Hindu tradition in Nepal regards cremation along Aryaghat beside Pashupatinath as an auspicious final passage along the sacred Bagmati.',
      architectureNote:
        'Granite retaining steps, stone-paved ceremonial aprons, and carved Hiti water spouts flanking arched stone footbridges across the 14m–18m Bagmati channel.',
      elevationNote: '1,310m ASL · West Bank',
      heritageNote: 'River curve and bridge geometry match verified OSM mapping.',
      sourceAttribution: 'PADT Riverfront Conservation · OSM Way 80913711',
      verification: 'osm-verified',
      osmRef: 'Way 80913711 · Bridge 37707651',
      diagramKind: 'ghat',
    },
  },
  {
    id: 'viewpoint-mrigasthali',
    x: 208.5,
    z: 53.5,
    rotY: -1.45,
    kind: 'viewpoint',
    mountGeometry: 'viewpoint-marker',
    proxyRadius: 0.9,
    proxyHeight: 1.6,
    proxyYOffset: 0.9,
    journalSection: 'viewpoints',
    actionLabel: 'Observe Mrigasthali Crest View',
    data: {
      id: 'viewpoint-mrigasthali',
      title: 'Mrigasthali Woodland Terrace Overlook',
      subtitle: 'Sleshmantak Forest Ridge · +40m Elevation',
      body: 'High above the Bagmati valley floor, the terrace beside Mrigasthali Shiva Shrine looks back westward across the gilded pagoda spires against Kathmandu’s surrounding hills.',
      elevationNote: '1,351m ASL · Mrigasthali Upper Ridge',
      heritageNote: 'Elevation grounded in NASA SRTM 30m terrain model.',
    },
    card: {
      id: 'viewpoint-mrigasthali',
      title: 'Mrigasthali Sleshmantak Ridge Viewpoint',
      nepaliTitle: 'मृगस्थली शिखर दृश्य',
      subtitle: 'Upper Woodland Sanctuary Terrace',
      categoryLabel: 'Heritage Viewpoint',
      architecturalClass: 'Hilltop Woodland Sanctuary Terrace',
      overview:
        'An elevated stone terrace beneath mature Himalayan woodland canopy overlooking the Bagmati valley and Main Pagoda roofs below.',
      significance:
        'Named Sleshmantak Van in tradition, this quiet forested sanctuary forms the natural eastern counterpart to the bustling temple courtyard.',
      documentedHistory:
        'Surveyed within the eastern core zone of the UNESCO World Heritage buffer area enclosing Sleshmantak hilltop monuments.',
      architectureNote:
        'Leveled stone terrace fronting the quadrangular Mrigasthali Shiva courtyard shrine at +40m above the river.',
      elevationNote: '1,351m ASL · NASA SRTM 30m Ridge',
      heritageNote: 'Continue east along the ridge footpath toward Goraknath Mandir or Guhyeshwari.',
      sourceAttribution: 'NASA SRTM 30m · OSM Way 111956443 · UNESCO WHC #121',
      verification: 'osm-verified',
      osmRef: 'Way 111956443',
      diagramKind: 'shrine',
    },
  },
  {
    id: 'board-vasuki-shrine',
    x: VASUKI_PLAQUE_POS.x,
    z: VASUKI_PLAQUE_POS.z,
    rotY: -0.9,
    kind: 'plaque',
    mountGeometry: 'stele',
    proxyRadius: 0.8,
    proxyHeight: 1.75,
    proxyYOffset: 0.9,
    journalSection: 'landmarks',
    actionLabel: 'Read Vasuki Shrine Plaque',
    data: {
      id: 'board-vasuki-shrine',
      title: 'Vasuki Naga Temple Enclosure',
      subtitle: 'Northeast Main Courtyard · Serpent Deity Shrine',
      body: 'Located directly northeast of the Main Pashupatinath Pagoda inside the inner stone courtyard, Vasuki Mandir honors the guardian serpent king Vasuki and forms an essential part of the daily temple worship circuit.',
      elevationNote: '1,314m ASL · Northeast Inner Courtyard',
      heritageNote: 'Tradition holds that devotees pay homage at Vasuki Mandir before circumambulating the main sanctum.',
    },
    card: {
      id: 'board-vasuki-shrine',
      title: 'Vasuki Naga Mandir',
      nepaliTitle: 'वासुकि नाग मन्दिर',
      subtitle: 'Inner Courtyard Serpent Sanctuary',
      categoryLabel: 'Verified Heritage Plaque',
      architecturalClass: 'Newar Courtyard Single-Tier Gilded Shrine',
      overview:
        'A compact square brick-and-timber shrine standing immediately northeast of the main temple plinth within the western courtyard.',
      significance:
        'Dedicated to Vasuki, king of the Nagas associated with Kathmandu Valley water springs, rainfall, and temple protection.',
      documentedHistory:
        'Maintained within the inner core complex and renewed alongside main courtyard brick paving and gilded shrine canopies under PADT stewardship.',
      traditionAndLegend:
        'According to Kathmandu Valley lore, honoring Vasuki at the northeast corner ensures timely monsoon rains and harmony across the valley.',
      architectureNote:
        'Elevated dressed-stone platform supporting carved wooden entrance jambs, serpent-crest torana, and single-tier gilded copper pagoda roof.',
      materialsNote: 'Stone plinth, carved sal-wood shrine frame, Telia brick walls, gilded copper roof & Gajur.',
      elevationNote: '1,314m ASL · Northeast Inner Courtyard',
      heritageNote: 'Positioned along the documented northeastern courtyard axis adjacent to the Main Pagoda.',
      sourceAttribution: 'Pashupati Area Development Trust (PADT) · Kathmandu Valley Heritage Survey',
      verification: 'heritage-approx',
      osmRef: 'Way 1328797215 Core Courtyard',
      diagramKind: 'pagoda',
    },
  },
  {
    id: 'board-bhairav-mandir',
    x: -11.4,
    z: 17.5,
    rotY: 1.55,
    kind: 'plaque',
    mountGeometry: 'board',
    proxyRadius: 0.85,
    proxyHeight: 1.8,
    proxyYOffset: 0.95,
    journalSection: 'landmarks',
    actionLabel: 'Read Bhairav Mandir Plaque',
    data: {
      id: 'board-bhairav-mandir',
      title: 'Unmatta Bhairav Temple',
      subtitle: 'South Forecourt · OSM Way 913170316',
      body: 'Standing prominently on the southern side of the western courtyard enclosure, this historic two-tier shrine houses a stone image of Unmatta Bhairav, a fierce manifestation of Lord Shiva traditionally worshipped during major Shivaratri observances.',
      elevationNote: '1,314m ASL · Southern Inner Forecourt',
      heritageNote: 'Footprint and orientation grounded to OpenStreetMap Way 913170316.',
    },
    card: {
      id: 'board-bhairav-mandir',
      title: 'Bhairav Mandir (Unmatta Bhairav)',
      nepaliTitle: 'उन्मत्त भैरव मन्दिर',
      subtitle: 'OSM Way 913170316 · Southern Courtyard',
      categoryLabel: 'Verified Landmark Plaque',
      architecturalClass: 'Newar Courtyard Brick & Timber Pagoda Shrine',
      overview:
        'A two-tier square temple positioned south of the main western courtyard plaza, forming a key subsidiary sanctuary within the inner enclosure.',
      significance:
        'Dedicated to Unmatta Bhairav, regarded in Kathmandu Valley Shakta-Shaiva custom as a guardian deity of the southern courtyard.',
      documentedHistory:
        'Surveyed at 9.76m × 9.13m within the inner precinct walls; restored using traditional brick masonry and carved timber eaves.',
      traditionAndLegend:
        'Local temple tradition links Unmatta Bhairav with ancient Tantric rites and guardians surrounding the Pashupati sanctuary.',
      architectureNote:
        'Thick terracotta brick facade framed by carved timber lintels, multi-tiered sloped roofs, and a brass pinnacle.',
      materialsNote: 'Telia clay brick, mortised sal wood, gilded copper roof trimmings.',
      dimensionsNote: 'Surveyed OSM footprint ~9.76m × 9.13m.',
      elevationNote: '1,314m ASL · South Courtyard Enclosure',
      heritageNote: 'Footprint & orientation verified directly from OSM Way 913170316.',
      sourceAttribution: 'OpenStreetMap Way 913170316 · Kathmandu Valley Heritage Inventory',
      verification: 'osm-verified',
      osmRef: 'Way 913170316',
      diagramKind: 'pagoda',
    },
  },
  {
    id: 'board-panchadewal',
    x: -57.5,
    z: 224.0,
    rotY: -1.1,
    kind: 'plaque',
    mountGeometry: 'board',
    proxyRadius: 0.9,
    proxyHeight: 1.85,
    proxyYOffset: 0.95,
    journalSection: 'landmarks',
    actionLabel: 'Read Panchadewal Plaque',
    data: {
      id: 'board-panchadewal',
      title: 'Panchadewal Five-Domed Complex',
      subtitle: 'Southern Precinct · OSM Ways 913244104–1094633488',
      body: 'Located south of Aryaghat overlooking Rajarajeshwari Pokhari, the Panchadewal quadrangle centers on a five-domed Shah/Rana-period brick sanctuary surrounded by elder-care Sattal courtyard wings and tranquil riverside gardens.',
      elevationNote: '1,310m ASL · Southern Bagmati Bank',
      heritageNote: 'Five-dome arrangement preserved from 19th-century Kathmandu stone and lime-plaster architecture.',
    },
    card: {
      id: 'board-panchadewal',
      title: 'Panchadewal Temple & Sattal Quadrangle',
      nepaliTitle: 'पञ्चदेवल परिसर',
      subtitle: 'Five-Domed Complex · Southern Precinct',
      categoryLabel: 'Verified Landmark Plaque',
      architecturalClass: '19th-Century Quincunx Five-Domed Sanctuary & Brick Sattal',
      overview:
        'A monumental quincunx (five-domed) Shiva shrine flanked by rectangular dharamshala residential wings along the southern riverbank promenade.',
      significance:
        'Represents the architectural shift toward whitewashed lime-plaster domes and symmetrical charitable Sattal courtyards in 19th-century Kathmandu.',
      documentedHistory:
        'Constructed in the 19th century as a charitable shrine and Briddhashram (elder shelter) complex along the southern Pashupatinath approach.',
      architectureNote:
        'Elevated terrace supporting four corner pavilions around a taller central bulbous dome with lotus finial, framed by brick arcade Sattals.',
      materialsNote: 'Whitewashed bajra lime plaster over fired brick, carved stone arch plinths, brass finials.',
      dimensionsNote: 'Central five-dome footprint ~14.08m × 12.13m within southern quadrangle.',
      elevationNote: '1,310m ASL · Rajarajeshwari South Precinct',
      heritageNote: 'Surrounding wing footprints match OSM Ways 913244104–1094633488.',
      sourceAttribution: 'PADT Southern Precinct Map · OpenStreetMap',
      verification: 'osm-verified',
      osmRef: 'Way 913244104',
      diagramKind: 'shrine',
    },
  },
  {
    id: 'board-guhyeshwari-precinct',
    x: 446.5,
    z: -80.2,
    rotY: -1.5,
    kind: 'plaque',
    mountGeometry: 'board',
    proxyRadius: 0.9,
    proxyHeight: 1.85,
    proxyYOffset: 0.95,
    journalSection: 'landmarks',
    actionLabel: 'Read Guhyeshwari Plaque',
    data: {
      id: 'board-guhyeshwari-precinct',
      title: 'Guhyeshwari Mata Shakti Peetha',
      subtitle: 'Eastern Bagmati Courtyard · OSM Way 112664308',
      body: 'Set within a walled terracotta-brick enclosure on the eastern curve of the Bagmati, Guhyeshwari Temple features a tiered brass-and-gilded open Mandapa pavilion enclosing a sacred sunken spring shrine.',
      elevationNote: '1,319m ASL · East Bagmati Sanctuary',
      heritageNote: 'Observe courtyard perimeter boundaries and gilded torana entrance respectfully.',
    },
    card: {
      id: 'board-guhyeshwari-precinct',
      title: 'Guhyeshwari Temple Precinct',
      nepaliTitle: 'गुह्येश्वरी शक्तिपीठ',
      subtitle: 'Shakti Peetha · Eastern Bagmati Bend',
      categoryLabel: 'Verified Landmark Plaque',
      architecturalClass: 'Gilded Open-Mandapa Shakti Peetha Sanctuary',
      overview:
        'An ancient Goddess sanctuary enclosed within brick perimeter courtyards, crowned by a gleaming gilded canopy rising above a central ritual pit.',
      significance:
        'Revered by both Hindu Shakta devotees and Vajrayana Buddhists (as Vajrayogini/Nairatmya) as one of Kathmandu Valley’s foremost sacred sites.',
      documentedHistory:
        'Restored and clad in gilded bronze plates during King Pratap Malla’s 17th-century patronage, with courtyard Sattal walls renewed across later centuries.',
      traditionAndLegend:
        'Puranic Shakti Peetha tradition identifies Guhyeshwari as the sacred spot along the Bagmati where Sati’s form sanctified the spring.',
      architectureNote:
        'Walled terracotta-brick compound entered via a western timber portal and gilded arched Torana leading to a brass-canopied pagoda pavilion.',
      materialsNote: 'Gilded copper canopy ribs, brass lions & Naga struts, fired clay brick walls, granite flagstones.',
      dimensionsNote: 'Mandapa sanctuary ~8.51m × 7.67m inside 46m walled courtyard.',
      elevationNote: '1,319m ASL · Eastern Bagmati Valley',
      heritageNote: 'Sanctuary & perimeter walls verified from OSM Ways 112664308 & 1363541450.',
      sourceAttribution: 'Nepal Tourism Board · UNESCO WHC #121 · OpenStreetMap',
      verification: 'osm-verified',
      osmRef: 'Way 112664308',
      diagramKind: 'pagoda',
    },
  },
  {
    id: 'board-vishwarupa',
    x: 382.5,
    z: 151.3,
    rotY: -1.55,
    kind: 'plaque',
    mountGeometry: 'board',
    proxyRadius: 0.9,
    proxyHeight: 1.85,
    proxyYOffset: 0.95,
    journalSection: 'landmarks',
    actionLabel: 'Read Vishwarupa Plaque',
    data: {
      id: 'board-vishwarupa',
      title: 'Vishwarupa Temple Quadrangle',
      subtitle: 'Southeast Mrigasthali Crest · OSM Way 112664373',
      body: 'Crowning a cleared hilltop terrace on southeastern Mrigasthali ridge, this large 20.5m × 19.4m quadrangle temple encloses a central courtyard pavilion housing a multi-armed standing sculpture of Vishwarupa Shiva.',
      elevationNote: '1,354m ASL · Southeast Mrigasthali Crest',
      heritageNote: 'Restored brick quadrangle architecture verified on OSM Way 112664373.',
    },
    card: {
      id: 'board-vishwarupa',
      title: 'Vishwarupa (Bishworupa) Temple Quadrangle',
      nepaliTitle: 'विश्वरूप मन्दिर',
      subtitle: 'OSM Way 112664373 · Mrigasthali Ridge',
      categoryLabel: 'Verified Landmark Plaque',
      architecturalClass: 'Neoclassical-Malla Hollow Brick Courtyard Quadrangle',
      overview:
        'A monumental quadrangular hilltop sanctuary featuring perimeter brick wings opening onto an inner shrine terrace with a gilded spire.',
      significance:
        'Houses a rare colossal stone sculpture depicting the cosmic Vishwarupa manifestation alongside Shiva-Parvati imagery.',
      documentedHistory:
        'Built during the 19th-century Shah-Rana architectural period on Mrigasthali’s eastern ridge and surveyed at 20.58m × 19.38m.',
      architectureNote:
        'Four-sided brick-and-plaster quadrangle walls punctuated by arched portals surrounding a stepped central shrine pavilion.',
      materialsNote: 'Fired brick, lime stucco arches, granite terrace flagging, brass Kalasha spire.',
      dimensionsNote: 'Quadrangle footprint ~20.58m × 19.38m · Ridge crest +42.5m above courtyard.',
      elevationNote: '1,354m ASL · NASA SRTM 30m Ridge Crest',
      heritageNote: 'Footprint & elevation grounded to OSM Way 112664373 and NASA SRTM 30m.',
      sourceAttribution: 'Department of Archaeology Nepal · OpenStreetMap Way 112664373',
      verification: 'osm-verified',
      osmRef: 'Way 112664373 · NASA SRTM 30m',
      diagramKind: 'shrine',
    },
  },
];

export interface DiscoverableDefinition {
  id: string;
  section: JournalSectionId;
  category: InteractableCategory | 'zone';
  title: string;
  subtitle: string;
  card?: HeritageInfoCard;
}

/**
 * Complete canonical catalog of discoverable entries tracked in the Exploration Journal.
 */
export function buildDiscoverableCatalog(): DiscoverableDefinition[] {
  const list: DiscoverableDefinition[] = [];
  const seen = new Set<string>();

  const pushUnique = (item: DiscoverableDefinition) => {
    if (seen.has(item.id)) return;
    seen.add(item.id);
    list.push(item);
  };

  for (const board of HERITAGE_INFO_SPECS) {
    pushUnique({
      id: board.id,
      section: board.journalSection,
      category: board.kind,
      title: board.card.title,
      subtitle: board.card.subtitle,
      card: board.card,
    });
  }

  for (const bell of TEMPLE_BELL_SPECS) {
    pushUnique({
      id: bell.id,
      section: bell.journalSection,
      category: 'bell',
      title: bell.label,
      subtitle: bell.subtitle,
      card: bell.card,
    });
  }

  for (const wheel of PRAYER_WHEEL_SPECS) {
    pushUnique({
      id: wheel.id,
      section: wheel.journalSection,
      category: 'prayer-wheel',
      title: wheel.label,
      subtitle: wheel.subtitle,
      card: wheel.card,
    });
  }

  for (const lamp of SACRED_LAMP_SPECS) {
    pushUnique({
      id: lamp.id,
      section: lamp.journalSection,
      category: 'lamp',
      title: lamp.label,
      subtitle: lamp.subtitle,
      card: lamp.card,
    });
  }

  for (const gate of WORLD_GATE_SPECS) {
    pushUnique({
      id: gate.id,
      section: gate.journalSection,
      category: 'gate',
      title: gate.label,
      subtitle: gate.subtitle,
      card: gate.card,
    });
  }

  for (const door of LOCKED_DOOR_SPECS) {
    pushUnique({
      id: door.id,
      section: door.journalSection,
      category: 'locked-door',
      title: door.label,
      subtitle: door.subtitle,
      card: door.card,
    });
  }

  for (const lm of PASHUPATI_LANDMARKS) {
    const diagramKind: HeritageDiagramKind =
      lm.id === 'main-temple'
        ? 'pagoda'
        : lm.category === 'ghat' || lm.category === 'bridge'
          ? 'ghat'
          : lm.id === 'courtyard-nandi'
            ? 'nandi'
            : 'shrine';
    const categoryLabelMap: Record<LandmarkCategory, string> = {
      temple: 'Sacred Temple Complex',
      courtyard: 'Heritage Courtyard',
      ghat: 'Bagmati River Ghat',
      bridge: 'Bagmati Arch Crossing',
      shrine: 'Historic Shrine',
      hill: 'Sacred Forest Ridge',
    };
    pushUnique({
      id: `landmark-${lm.id}`,
      section: 'landmarks',
      category: 'zone',
      title: lm.name,
      subtitle: lm.nepaliName ? `${lm.nepaliName} · ${lm.elevationAsl}m ASL` : `${lm.elevationAsl}m ASL`,
      card: {
        id: `landmark-${lm.id}`,
        title: lm.name,
        nepaliTitle: lm.nepaliName,
        subtitle: lm.osmRef ?? `${lm.elevationAsl}m ASL · Pashupatinath Precinct`,
        categoryLabel: categoryLabelMap[lm.category],
        overview: lm.description,
        significance: lm.sourceNote,
        architectureNote: lm.dimensionsM
          ? `Surveyed footprint spans approximately ${lm.dimensionsM[0].toFixed(1)}m × ${lm.dimensionsM[1].toFixed(1)}m.`
          : 'Grounded directly to verified Pashupatinath OpenStreetMap and NASA SRTM 30m coordinates.',
        elevationNote: `${lm.elevationAsl}m ASL · ${lm.lat.toFixed(5)}°N, ${lm.lon.toFixed(5)}°E`,
        heritageNote: 'Discovered by exploring the Pashupatinath complex.',
        verification: lm.verification,
        osmRef: lm.osmRef,
        diagramKind,
      },
    });
  }

  return list;
}

export const DISCOVERABLE_CATALOG = buildDiscoverableCatalog();

export function getInteractableWorldPosition(id: string): { x: number; z: number; title: string } | null {
  for (const b of HERITAGE_INFO_SPECS) {
    if (b.id === id) return { x: b.x, z: b.z, title: b.card.title };
  }
  for (const bell of TEMPLE_BELL_SPECS) {
    if (bell.id === id) return { x: bell.x, z: bell.z, title: bell.label };
  }
  for (const wheel of PRAYER_WHEEL_SPECS) {
    if (wheel.id === id) return { x: wheel.x, z: wheel.z, title: wheel.label };
  }
  for (const lamp of SACRED_LAMP_SPECS) {
    if (lamp.id === id) return { x: lamp.x, z: lamp.z, title: lamp.label };
  }
  for (const gate of WORLD_GATE_SPECS) {
    if (gate.id === id) return { x: gate.x, z: gate.z, title: gate.label };
  }
  for (const door of LOCKED_DOOR_SPECS) {
    if (door.id === id) return { x: door.x, z: door.z, title: door.label };
  }
  return null;
}
