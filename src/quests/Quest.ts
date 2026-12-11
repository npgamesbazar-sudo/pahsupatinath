import { PASHUPATI_LANDMARKS } from '../geo/pashupatiData';
import type { ExplorationBadge, GuidedTourStop, QuestSpec } from '../types/explorer';

export const QUEST_CATALOG: QuestSpec[] = [
  {
    id: 'quest-sacred-heart',
    category: 'main-tour',
    title: 'I. The Sacred Heart of Pashupatinath',
    nepaliTitle: 'पशुपतिनाथ प्राङ्गण यात्रा',
    summary:
      'Begin in the western flagstone courtyard. Read verified heritage plaques, study the gilded bronze Nandi and silver sanctum doorway, ring a courtyard bell, and examine ancient stone epigraphy.',
    rewardPoints: 150,
    rewardBadgeId: 'badge-courtyard-pilgrim',
    prerequisiteQuestIds: [],
    objectives: [
      {
        id: 'obj-sh-plaque',
        title: 'Read the Courtyard Heritage Plaque',
        description:
          'Approach the bronze heritage board beside the western approach and press Interact to read about the 1697 CE gilded pagoda.',
        type: 'read-info',
        landmarkId: 'main-temple',
        anyInteractableIds: ['board-main-courtyard'],
        requiredCount: 1,
        guidanceNote: 'Located along the western stone walkway beside the main courtyard axis.',
      },
      {
        id: 'obj-sh-nandi',
        title: 'Inspect the Gilded Nandi Monument',
        description:
          'Examine the monumental recumbent bronze Nandi bull facing the western sanctum doorway.',
        type: 'read-info',
        landmarkId: 'courtyard-nandi',
        anyInteractableIds: ['inspect-nandi-statue'],
        requiredCount: 1,
        guidanceNote: 'Observe Nandi from around the stone plinth without climbing the pedestal.',
      },
      {
        id: 'obj-sh-door',
        title: 'Observe the Western Silver Sanctum Door',
        description:
          'Ascend the western pagoda steps onto the outer veranda and examine the closed silver Garbhagriha doorway.',
        type: 'interact',
        landmarkId: 'main-temple',
        anyInteractableIds: ['door-sanctum-west'],
        requiredCount: 1,
        guidanceNote: 'Inner Garbhagriha entry is respectfully restricted by living temple tradition.',
      },
      {
        id: 'obj-sh-bell',
        title: 'Ring a Courtyard Temple Bell',
        description:
          'Approach either the North or South Courtyard Bronze Bell beside the Dipastambha pillars and ring it.',
        type: 'interact',
        landmarkId: 'courtyard-nandi',
        anyInteractableIds: ['courtyard-north-bell', 'courtyard-south-bell'],
        requiredCount: 1,
        guidanceNote: 'Both twin bronze bells flank the western sanctuary steps.',
      },
      {
        id: 'obj-sh-stele',
        title: 'Read the Courtyard Stone Stele',
        description:
          'Visit the carved sandstone Shilalekh stele in the northwestern courtyard and inspect its epigraphy note.',
        type: 'read-info',
        landmarkId: 'courtyard-nandi',
        anyInteractableIds: ['inscription-courtyard-stele'],
        requiredCount: 1,
        guidanceNote: 'Sanskrit stone steles across the courtyard preserve Licchavi and Malla records.',
      },
    ],
  },
  {
    id: 'quest-bagmati-crossing',
    category: 'main-tour',
    title: 'II. Across the Sacred Bagmati',
    nepaliTitle: 'वागमती र पाञ्चायन तटीय मार्ग',
    summary:
      'Follow the western promenade to the public Bagmati overlook above Aryaghat, cross a verified stone arch bridge, and explore the fifteen Pandra Shivalaya shrines on the eastern bank.',
    rewardPoints: 180,
    rewardBadgeId: 'badge-river-explorer',
    prerequisiteQuestIds: ['quest-sacred-heart'],
    objectives: [
      {
        id: 'obj-bc-overlook',
        title: 'Observe the Bagmati & Aryaghat Overlook',
        description:
          'Walk south to the public riverside viewpoint overlooking the Bagmati channel and Aryaghat bridge, then inspect the overlook post.',
        type: 'read-info',
        landmarkId: 'aryaghat',
        anyInteractableIds: ['viewpoint-aryaghat'],
        requiredCount: 1,
        guidanceNote: 'Remain on the public west steps north of the bridge; cremation platforms stay reserved.',
      },
      {
        id: 'obj-bc-bridge',
        title: 'Cross a Verified Bagmati Arch Bridge',
        description:
          'Walk across either the Aryaghat Arch Bridge or the North Courtyard Footbridge to reach the eastern riverbank.',
        type: 'location',
        landmarkId: 'aryaghat-bridge',
        anyLandmarkIds: ['aryaghat-bridge', 'courtyard-bridge'],
        requiredCount: 1,
        arrivalRadiusM: 12,
        guidanceNote: 'Look for the stone arch spans linking west and east banks.',
      },
      {
        id: 'obj-bc-pandra',
        title: 'Read the Pandra Shivalaya Riverfront Plaque',
        description:
          'Climb the eastern viewing embankment to the white-domed Pandra Shivalaya terrace and read its riverside heritage plaque.',
        type: 'read-info',
        landmarkId: 'pandra-shivalaya',
        anyInteractableIds: ['board-pandra-promenade'],
        requiredCount: 1,
        guidanceNote: 'Located in front of the row of 19th-century chaitya shrines.',
      },
      {
        id: 'obj-bc-lamp',
        title: 'Kindle the Riverfront Brass Oil Lamp',
        description:
          'Approach the brass oil lamp stand on the Pandra Shivalaya terrace and kindle or inspect its ceremonial flame.',
        type: 'interact',
        landmarkId: 'pandra-shivalaya',
        anyInteractableIds: ['lamp-pandra-diya'],
        requiredCount: 1,
        guidanceNote: 'Evening oil lamps illuminate the river terraces facing Pashupatinath.',
      },
    ],
  },
  {
    id: 'quest-mrigasthali-ascent',
    category: 'main-tour',
    title: 'III. Mrigasthali Forest & Guhyeshwari',
    nepaliTitle: 'मृगस्थली र गुह्येश्वरी परिक्रमा',
    summary:
      'Ascend the 40-meter stone stairway into the wooded Sleshmantak ridge, take in the valley vista, visit Goraknath Temple, and continue onward to Guhyeshwari and Kirateshwar Mahadev.',
    rewardPoints: 220,
    rewardBadgeId: 'badge-ridge-scholar',
    prerequisiteQuestIds: ['quest-bagmati-crossing'],
    objectives: [
      {
        id: 'obj-ma-steps',
        title: 'Read the Mrigasthali Ascent Plaque',
        description:
          'Find the trail plaque at the base of the long granite stairway rising east from Pandra Shivalaya.',
        type: 'read-info',
        landmarkId: 'pandra-shivalaya',
        anyInteractableIds: ['board-mrigasthali-steps'],
        requiredCount: 1,
      },
      {
        id: 'obj-ma-viewpoint',
        title: 'Reach the Mrigasthali Ridge Viewpoint',
        description:
          'Climb the Sleshmantak forest steps to the Mrigasthali Shiva terrace (+40m) and inspect the ridge overlook.',
        type: 'read-info',
        landmarkId: 'shiva-mrigasthali',
        anyInteractableIds: ['viewpoint-mrigasthali'],
        requiredCount: 1,
      },
      {
        id: 'obj-ma-goraknath',
        title: 'Ring the Goraknath Hilltop Bell',
        description:
          'Follow the forest path northeast to Goraknath Temple (1,354m ASL) and ring the shrine bell.',
        type: 'interact',
        landmarkId: 'goraknath',
        anyInteractableIds: ['goraknath-bell'],
        requiredCount: 1,
      },
      {
        id: 'obj-ma-guhyeshwari',
        title: 'Visit the Guhyeshwari Temple Precinct',
        description:
          'Follow the eastern forest path down to the Guhyeshwari Shakti Peetha courtyard along the Bagmati bend.',
        type: 'location',
        landmarkId: 'guhyeshwari',
        anyLandmarkIds: ['guhyeshwari'],
        requiredCount: 1,
        arrivalRadiusM: 26,
      },
      {
        id: 'obj-ma-kirateshwar',
        title: 'Arrive at Kirateshwar Mahadev',
        description:
          'Complete the sacred circuit by visiting the hillside Shiva shrine at Kirateshwar overlooking Gaurighat.',
        type: 'location',
        landmarkId: 'kirateshwar',
        anyLandmarkIds: ['kirateshwar'],
        requiredCount: 1,
        arrivalRadiusM: 24,
      },
    ],
  },

  // ==========================================================================
  // Optional Discovery Challenges
  // ==========================================================================
  {
    id: 'challenge-five-landmarks',
    category: 'discovery-challenge',
    title: 'Valley Pilgrim: Five Landmarks',
    nepaliTitle: 'पञ्च तीर्थ दर्शन',
    summary:
      'Explore across the Pashupatinath complex on foot to discover five distinct verified geographic landmarks.',
    rewardPoints: 125,
    rewardBadgeId: 'badge-valley-pilgrim',
    prerequisiteQuestIds: [],
    objectives: [
      {
        id: 'obj-ch-five-lm',
        title: 'Discover 5 Distinct Landmarks',
        description:
          'Walk into five different named sanctuaries, bridges, ghats, or hillside temples across the complex.',
        type: 'landmark-count',
        requiredCount: 5,
        guidanceNote: 'Check the Geographic Map pins to plan your route across both riverbanks.',
      },
    ],
  },
  {
    id: 'challenge-architecture-study',
    category: 'discovery-challenge',
    title: 'Newari Timber & Bronze Study',
    nepaliTitle: 'नेवारी काष्ठ र धातुकला अध्ययन',
    summary:
      'Study traditional Newari pagoda craftsmanship by inspecting both the gilded Nandi monument and the angled sal-wood Tundal roof struts.',
    rewardPoints: 100,
    rewardBadgeId: 'badge-craft-student',
    prerequisiteQuestIds: [],
    objectives: [
      {
        id: 'obj-ch-nandi',
        title: 'Inspect the Gilded Bronze Nandi',
        description: 'Examine Nandi in the western forecourt.',
        type: 'read-info',
        landmarkId: 'courtyard-nandi',
        anyInteractableIds: ['inspect-nandi-statue'],
        requiredCount: 1,
      },
      {
        id: 'obj-ch-tundal',
        title: 'Inspect the Carved Sal-Wood Tundal Struts',
        description:
          'Stand near the southwestern pagoda veranda beneath the lower roof overhang to inspect the carved bracket struts.',
        type: 'read-info',
        landmarkId: 'main-temple',
        anyInteractableIds: ['inspect-tundal-struts'],
        requiredCount: 1,
      },
    ],
  },
  {
    id: 'challenge-bagmati-vista',
    category: 'discovery-challenge',
    title: 'Bagmati Riverfront Panorama',
    nepaliTitle: 'वागमती दृश्य अवलोकन',
    summary:
      'Find a public viewpoint overlooking the Bagmati River corridor and observe the architecture along both banks.',
    rewardPoints: 90,
    prerequisiteQuestIds: [],
    objectives: [
      {
        id: 'obj-ch-vista',
        title: 'Observe the Bagmati Overlook',
        description:
          'Visit either the Bagmati & Aryaghat Riverfront Overlook or the Pandra Shivalaya Riverfront Plaque.',
        type: 'read-info',
        landmarkId: 'aryaghat',
        anyInteractableIds: ['viewpoint-aryaghat', 'board-pandra-promenade'],
        requiredCount: 1,
      },
    ],
  },
  {
    id: 'challenge-courtyard-sections',
    category: 'discovery-challenge',
    title: 'Precinct Sectors & Crossroads',
    nepaliTitle: 'प्राङ्गण र तीर्थ परिपथ',
    summary:
      'Explore three distinct public precincts spanning the western enclosure, southern quadrangles, and eastern terraces.',
    rewardPoints: 110,
    prerequisiteQuestIds: [],
    objectives: [
      {
        id: 'obj-ch-sectors',
        title: 'Visit 3 Distinct Public Precincts',
        description:
          'Explore any three among Western Courtyard, Bhuwaneshwari Shrine, Pandra Shivalaya, Pancha Deval, or Kailash Ridge.',
        type: 'zone-set',
        anyLandmarkIds: [
          'courtyard-nandi',
          'bhuwaneshwari',
          'pandra-shivalaya',
          'pancha-deval',
          'kailash',
        ],
        requiredCount: 3,
      },
    ],
  },
  {
    id: 'challenge-epigraphy',
    category: 'discovery-challenge',
    title: 'Keeper of Stone & Bronze Records',
    nepaliTitle: 'अभिलेख र शिलालेख अध्ययन',
    summary:
      'Read three historical information plaques or stone steles placed along the pathways of Pashupatinath.',
    rewardPoints: 110,
    rewardBadgeId: 'badge-epigraphy-reader',
    prerequisiteQuestIds: [],
    objectives: [
      {
        id: 'obj-ch-plaques',
        title: 'Read 3 Heritage Plaques or Steles',
        description:
          'Read any three plaques among Main Courtyard, Courtyard Stone Stele, Pandra Shivalaya, and Mrigasthali Ascent.',
        type: 'read-info',
        landmarkId: 'main-temple',
        anyInteractableIds: [
          'board-main-courtyard',
          'inscription-courtyard-stele',
          'board-pandra-promenade',
          'board-mrigasthali-steps',
        ],
        requiredCount: 3,
      },
    ],
  },
  {
    id: 'challenge-sacred-soundscape',
    category: 'discovery-challenge',
    title: 'Courtyard Bells & Prayer Wheels',
    nepaliTitle: 'घण्ट र माने चक्र ध्वनि',
    summary:
      'Experience the living acoustic craft of the complex by ringing two different temple bells and turning a gallery of Mani prayer wheels.',
    rewardPoints: 115,
    prerequisiteQuestIds: [],
    objectives: [
      {
        id: 'obj-ch-bells',
        title: 'Ring 2 Different Temple Bells',
        description: 'Ring any two bronze temple bells across the courtyard or outer shrines.',
        type: 'interact',
        landmarkId: 'courtyard-nandi',
        anyInteractableIds: [
          'courtyard-north-bell',
          'courtyard-south-bell',
          'bhuwaneshwari-bell',
          'ram-mandir-bell',
          'goraknath-bell',
          'guhyeshwari-bell',
        ],
        requiredCount: 2,
      },
      {
        id: 'obj-ch-wheel',
        title: 'Spin a Mani Prayer Wheel Gallery',
        description:
          'Turn either the Courtyard Mani Prayer Wheels or the Mrigasthali Ridge Prayer Wheels.',
        type: 'interact',
        landmarkId: 'courtyard-nandi',
        anyInteractableIds: ['wheel-courtyard-north', 'wheel-mrigasthali-trail'],
        requiredCount: 1,
      },
    ],
  },
];

export const BADGE_CATALOG: ExplorationBadge[] = [
  {
    id: 'badge-courtyard-pilgrim',
    title: 'Courtyard Custodian',
    description: 'Completed the guided survey of Pashupatinath’s western courtyard.',
    icon: 'mdi-temple-hindu',
    pointsBonus: 50,
  },
  {
    id: 'badge-river-explorer',
    title: 'Bagmati Wayfarer',
    description: 'Crossed the sacred Bagmati bridges and illuminated the Pandra Shivalaya steps.',
    icon: 'mdi-bridge',
    pointsBonus: 60,
  },
  {
    id: 'badge-ridge-scholar',
    title: 'Sleshmantak Scholar',
    description: 'Completed the ridge ascent through Mrigasthali, Goraknath, Guhyeshwari, and Kirateshwar.',
    icon: 'mdi-pine-tree',
    pointsBonus: 80,
  },
  {
    id: 'badge-valley-pilgrim',
    title: 'Five-Shrine Pilgrim',
    description: 'Discovered at least five verified landmarks across the complex.',
    icon: 'mdi-compass-outline',
    pointsBonus: 40,
  },
  {
    id: 'badge-craft-student',
    title: 'Newari Artisan Student',
    description: 'Studied the gilded Nandi monument and cantilevered Tundal timber struts.',
    icon: 'mdi-hammer-wrench',
    pointsBonus: 35,
  },
  {
    id: 'badge-epigraphy-reader',
    title: 'Epigraphy Reader',
    description: 'Read historical plaques and steles documenting Kathmandu Valley heritage.',
    icon: 'mdi-script-text-outline',
    pointsBonus: 40,
  },
  {
    id: 'badge-guided-graduate',
    title: 'Guided Heritage Fellow',
    description: 'Visited every stop of the Pashupatinath Educational Tour.',
    icon: 'mdi-school-outline',
    pointsBonus: 100,
  },
];

function landmarkElevation(id: string, fallback: number): number {
  return PASHUPATI_LANDMARKS.find((l) => l.id === id)?.elevationAsl ?? fallback;
}

export const GUIDED_TOUR_STOPS: GuidedTourStop[] = [
  {
    id: 'tour-stop-1',
    order: 1,
    landmarkId: 'courtyard-nandi',
    title: 'Western Courtyard & Gilded Nandi',
    nepaliTitle: 'पश्चिम प्राङ्गण र नन्दी',
    subtitle: 'UNESCO Precinct · Western Forecourt',
    architecturalNote:
      'Flagstone enclosure surrounded by two-story Newari brick colonnades, granite Dipastambha oil pillars, and the recumbent gilded Nandi aligned with the western door.',
    historicalNote:
      'For centuries, visitors have paused beside Nandi and the courtyard steles before circumambulating the main sanctum clockwise.',
    narrationSubtitle:
      'Tour Stop 1: You stand in the western forecourt facing Nandi, Shiva’s guardian mount looking toward the gilded pagoda.',
    suggestedInteractableId: 'inspect-nandi-statue',
    elevationAsl: landmarkElevation('courtyard-nandi', 1314),
    verification: 'osm-verified',
    osmRef: 'Way 1328797215',
  },
  {
    id: 'tour-stop-2',
    order: 2,
    landmarkId: 'main-temple',
    title: 'Pashupatinath Main Pagoda',
    nepaliTitle: 'पशुपतिनाथ मुख्य मन्दिर',
    subtitle: 'Two-Tier Gilded Copper Sanctuary',
    architecturalNote:
      'Two sweeping gilded copper roofs supported by twenty-eight angled sal-wood Tundal struts, triple-bay Sanjhya lattice windows, and four cardinal silver doorways.',
    historicalNote:
      'Originating in at least the 5th century CE and rebuilt in 1697 CE under King Bhupatindra Malla, the inner Garbhagriha holds the four-faced Mukhalinga and remains restricted to officiating worship.',
    narrationSubtitle:
      'Tour Stop 2: Notice the cantilevered sal-wood Tundal struts supporting the gilded roofs; outer circumambulation welcomes all observers.',
    suggestedInteractableId: 'board-main-courtyard',
    elevationAsl: landmarkElevation('main-temple', 1314),
    verification: 'osm-verified',
    osmRef: 'Way 913170315 · UNESCO WHC #121',
  },
  {
    id: 'tour-stop-3',
    order: 3,
    landmarkId: 'aryaghat',
    title: 'Bagmati River & Aryaghat Overlook',
    nepaliTitle: 'वागमती र आर्यघाट दृश्य',
    subtitle: 'Sacred Riverbank & Stone Steps',
    architecturalNote:
      'Granite embankment stairs descend to twin arched stone pedestrian bridges spanning the 15-meter Bagmati channel.',
    historicalNote:
      'Aryaghat is one of Nepal’s most revered riverside ghat complexes; visitors observe respectfully from public steps and the eastern terraces without stepping onto active cremation platforms.',
    narrationSubtitle:
      'Tour Stop 3: From this public overlook above the bridge, observe how the Bagmati winds past the stone ghats and eastern shrine steps.',
    suggestedInteractableId: 'viewpoint-aryaghat',
    elevationAsl: landmarkElevation('aryaghat', 1310),
    verification: 'osm-verified',
    osmRef: 'Way 80913711 · Bridge 37707651',
  },
  {
    id: 'tour-stop-4',
    order: 4,
    landmarkId: 'pandra-shivalaya',
    title: 'Pandra Shivalaya Eastern Terraces',
    nepaliTitle: 'पन्ध्र शिवालय',
    subtitle: 'East Bank Panorama & Fifteen Chaitya Shrines',
    architecturalNote:
      'A rhythmic colonnade of square plaster-and-brick Shiva shrines topped with hemispherical domes and gilded brass finials.',
    historicalNote:
      'Commissioned in the 19th century on the eastern riverbank, these terraces serve as the signature public viewing gallery for evening Sandhya Aarti across the water.',
    narrationSubtitle:
      'Tour Stop 4: Looking west from Pandra Shivalaya frames the entire two-tier Pashupatinath pagoda rising above the Bagmati.',
    suggestedInteractableId: 'board-pandra-promenade',
    elevationAsl: landmarkElevation('pandra-shivalaya', 1315),
    verification: 'osm-verified',
    osmRef: 'Ways 1032548353–1032548363',
  },
  {
    id: 'tour-stop-5',
    order: 5,
    landmarkId: 'ram-mandir',
    title: 'Ram Mandir Sanctuary Terrace',
    nepaliTitle: 'राम मन्दिर क्षेत्र',
    subtitle: 'East Bank Pyramidal Shikhara Shrines',
    architecturalNote:
      'Stepped stone sanctuary terrace crowned with slender pyramidal shikhara roofs overlooking the eastern river promenade.',
    historicalNote:
      'Part of the southern east-bank cluster of pilgrimage rest-houses and Vaishnava-Shaiva shrines flanking Ramghat.',
    narrationSubtitle:
      'Tour Stop 5: Just south of Pandra Shivalaya stand the pyramidal stone shrines of the Ram Mandir river terrace.',
    elevationAsl: landmarkElevation('ram-mandir', 1315),
    verification: 'heritage-approx',
    osmRef: 'Ways 258616171–258616192',
  },
  {
    id: 'tour-stop-6',
    order: 6,
    landmarkId: 'goraknath',
    title: 'Mrigasthali Ridge & Goraknath Temple',
    nepaliTitle: 'मृगस्थली र गोरखनाथ मन्दिर',
    subtitle: 'Sleshmantak Forest Sanctuary (+42m Climb)',
    architecturalNote:
      'A compact hilltop shrine seated amid mature Himalayan woodland above the 40-meter granite stairway ascending from the Bagmati valley floor.',
    historicalNote:
      'Dedicated to Guru Gorakhnath of the Nath Yogi tradition, Sleshmantak Van links forested quietude with panoramic views back toward Kathmandu.',
    narrationSubtitle:
      'Tour Stop 6: High atop Sleshmantak Ridge at 1,354 meters elevation stands Goraknath Temple beneath old-growth canopy.',
    suggestedInteractableId: 'goraknath-bell',
    elevationAsl: landmarkElevation('goraknath', 1354),
    verification: 'osm-verified',
    osmRef: 'Way 112664329 · SRTM 30m',
  },
  {
    id: 'tour-stop-7',
    order: 7,
    landmarkId: 'guhyeshwari',
    title: 'Guhyeshwari Temple Precinct',
    nepaliTitle: 'गुह्येश्वरी मन्दिर',
    subtitle: 'Ancient Shakti Peetha · East Bagmati Bend',
    architecturalNote:
      'An enclosed brick courtyard entered through a western timber gateway, centering on a brass-and-gilded-roof sanctuary courtyard.',
    historicalNote:
      'Revered alongside Pashupatinath as one of the premier Shakti Peethas of the Kathmandu Valley; visitors explore the outer walled enclosure respectfully.',
    narrationSubtitle:
      'Tour Stop 7: Descending east from Mrigasthali brings you to the walled courtyard of Guhyeshwari beside the upstream Bagmati bend.',
    suggestedInteractableId: 'gate-guhyeshwari-west',
    elevationAsl: landmarkElevation('guhyeshwari', 1324),
    verification: 'osm-verified',
    osmRef: 'Ways 112664308 & 1363541450',
  },
  {
    id: 'tour-stop-8',
    order: 8,
    landmarkId: 'kirateshwar',
    title: 'Kirateshwar Mahadev & Gaurighat Trail',
    nepaliTitle: 'किरातेश्वर महादेव',
    subtitle: 'Northern Bagmati Overlook',
    architecturalNote:
      'Hillside shrine terrace overlooking the northern bend where the Bagmati sweeps past Gaurighat toward the main temple complex.',
    historicalNote:
      'Associated in local tradition with Kirat-era Shiva veneration, Kirateshwar forms a serene northern cultural landmark along the river trail.',
    narrationSubtitle:
      'Tour Stop 8 (Final Stop): Kirateshwar Mahadev overlooks Gaurighat, completing the grand heritage loop of Pashupatinath.',
    elevationAsl: landmarkElevation('kirateshwar', 1315),
    verification: 'osm-verified',
    osmRef: 'Node 2085375290',
  },
];
