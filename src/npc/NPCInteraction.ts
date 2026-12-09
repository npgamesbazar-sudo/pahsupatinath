import type { ActiveNpcPrompt, NpcDialogueLine, NpcRole } from '../types/explorer';
import type { NpcZoneId } from './WaypointManager';

export const ROLE_LABELS: Record<NpcRole, string> = {
  'local-visitor': 'Local Visitor',
  pilgrim: 'Pilgrim',
  family: 'Family Visitor',
  elder: 'Elder Visitor',
  'young-adult': 'Young Visitor',
  priest: 'Temple Priest',
  'temple-staff': 'Precinct Staff',
  tourist: 'Traveler',
  'street-vendor': 'Avenue Vendor',
};

const ZONE_DISPLAY_NAMES: Record<NpcZoneId, string> = {
  'western-courtyard': 'Western Courtyard',
  'outer-west-approach': 'Pashupati Sadak Approach',
  'bagmati-bridges': 'Bagmati Footbridge',
  'pandra-shivalaya': 'Pandra Shivalaya Terraces',
  'ram-mandir-terrace': 'Ram Mandir Terrace',
  'mrigasthali-trail': 'Mrigasthali Steps',
  'goraknath-ridge': 'Goraknath Ridge',
  'guhyeshwari-precinct': 'Guhyeshwari Precinct',
};

const ROLE_DIALOGUES: Record<NpcRole, string[]> = {
  priest: [
    'Please walk clockwise around the courtyard and take in the carved wooden struts beneath the gilded pagoda roofs.',
    'Morning prayers begin well before sunrise here. The four silver cardinal doors face out across the flagstone enclosure.',
    'May your visit to Pashupatinath bring stillness and clarity.',
  ],
  pilgrim: [
    'We came from outside the valley to offer morning flowers and take darshan from the courtyard.',
    'From the eastern stone steps across the bridge, you can see the entire two-tier roof against the hills.',
    'Every visit feels peaceful when you pause near Nandi and listen to the temple bells.',
  ],
  'local-visitor': [
    'I live nearby in Deopatan and often walk across the footbridge toward Pandra Shivalaya in the afternoon.',
    'If you climb the stone stairway behind the river shrines, the trail opens into the quiet Sleshmantak forest.',
    'Notice how warm the afternoon light looks on the terracotta bricks and copper roofs.',
  ],
  family: [
    'We brought the family together today to walk around the courtyard and visit Guhyeshwari beyond the hill.',
    'The stone steps along the eastern terrace are a calm place to sit and look across the Bagmati.',
  ],
  elder: [
    'I have walked these courtyard flagstones for many decades. Even as the city grows, the river bend keeps its quiet rhythm.',
    'Take your time on the Mrigasthali stairs; the shaded forest breeze at Goraknath makes the climb worthwhile.',
  ],
  'young-adult': [
    'Meeting friends here after morning classes or before dusk has always been part of life in Kathmandu.',
    'The walk connecting Pashupatinath, Goraknath hilltop, and Guhyeshwari shows how closely these shrines sit on the ridge.',
  ],
  'temple-staff': [
    'Welcome to the UNESCO heritage precinct. Please keep respectful distance from active ritual platforms along Aryaghat.',
    'If you are heading to Guhyeshwari, follow the stone stairway east of the North Courtyard bridge up through Mrigasthali.',
  ],
  tourist: [
    'The craftsmanship on those carved sal-wood roof struts and silver doors is extraordinary up close.',
    'Crossing the Bagmati footbridge gives such a clear perspective of the courtyard geometry and eastern shrines.',
  ],
  'street-vendor': [
    'Fresh marigold garlands, clay oil lamps, and incense bundles along Pashupati Sadak before you enter the precinct gates.',
    'Namaste! Take a moment along the western approach path—flowers and puja offerings are prepared fresh every morning.',
  ],
};

export interface InteractableCandidate {
  id: string;
  speakerName: string;
  role: NpcRole;
  zoneId: NpcZoneId;
  x: number;
  z: number;
  y: number;
  lastGreetTime: number;
}

export class NPCInteraction {
  private readonly maxDistM = 3.6;
  private readonly cooldownSec = 2.0;

  /**
   * Finds the best nearby NPC within greeting distance, prioritizing NPCs
   * in front of the player's camera direction.
   */
  public findNearestPrompt(
    playerX: number,
    playerY: number,
    playerZ: number,
    playerYaw: number,
    candidates: readonly InteractableCandidate[],
  ): ActiveNpcPrompt | null {
    const fwdX = -Math.sin(playerYaw);
    const fwdZ = -Math.cos(playerYaw);

    let best: InteractableCandidate | null = null;
    let bestScore = Infinity;
    let bestDist = Infinity;

    for (const npc of candidates) {
      if (Math.abs(npc.y - playerY) > 2.2) continue;
      const dx = npc.x - playerX;
      const dz = npc.z - playerZ;
      const distSq = dx * dx + dz * dz;
      if (distSq > this.maxDistM * this.maxDistM) continue;

      const dist = Math.sqrt(distSq) || 0.01;
      const dot = (dx * fwdX + dz * fwdZ) / dist;
      // Ignore NPCs directly behind the camera beyond 1.4m
      if (dot < -0.15 && dist > 1.4) continue;

      const score = dist - dot * 1.1;
      if (score < bestScore) {
        bestScore = score;
        bestScore = score;
        best = npc;
        bestDist = dist;
      }
    }

    if (!best) return null;

    return {
      npcId: best.id,
      speakerName: best.speakerName,
      roleLabel: ROLE_LABELS[best.role],
      distanceM: +bestDist.toFixed(1),
    };
  }

  public buildDialogue(
    npc: InteractableCandidate,
    dialogueIndex: number,
    nowSec: number,
  ): { accepted: boolean; line?: NpcDialogueLine } {
    if (nowSec - npc.lastGreetTime < this.cooldownSec) {
      return { accepted: false };
    }

    const pool = ROLE_DIALOGUES[npc.role];
    const message = pool[Math.abs(dialogueIndex) % pool.length];
    const greeting =
      npc.role === 'tourist'
        ? 'Namaste! Hello.'
        : npc.role === 'priest'
          ? 'Namaste · Om Namah Shivaya'
          : 'Namaste!';

    return {
      accepted: true,
      line: {
        speakerName: npc.speakerName,
        roleLabel: ROLE_LABELS[npc.role],
        greeting,
        message,
        locationNote: ZONE_DISPLAY_NAMES[npc.zoneId],
      },
    };
  }
}
