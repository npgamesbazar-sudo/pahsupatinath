import type { ExplorationBadge, ExplorationStats, QuestSpec } from '../types/explorer';
import { BADGE_CATALOG } from './Quest';

export const POINTS_PER_LANDMARK = 50;
export const POINTS_PER_OBJECTIVE = 25;
export const POINTS_PER_TOUR_STOP = 30;
export const POINTS_TOUR_COMPLETION = 150;

export class QuestRewardManager {
  public getBadgeCatalog(unlockedMap: Record<string, string>): ExplorationBadge[] {
    return BADGE_CATALOG.map((badge) => ({
      ...badge,
      unlockedAtIso: unlockedMap[badge.id],
    }));
  }

  public unlockBadge(
    unlockedMap: Record<string, string>,
    stats: ExplorationStats,
    badgeId: string,
    nowIso = new Date().toISOString(),
  ): { badge: ExplorationBadge | null; newlyUnlocked: boolean; pointsAwarded: number } {
    const def = BADGE_CATALOG.find((b) => b.id === badgeId);
    if (!def) {
      return { badge: null, newlyUnlocked: false, pointsAwarded: 0 };
    }
    if (unlockedMap[badgeId]) {
      return {
        badge: { ...def, unlockedAtIso: unlockedMap[badgeId] },
        newlyUnlocked: false,
        pointsAwarded: 0,
      };
    }

    unlockedMap[badgeId] = nowIso;
    stats.explorationPoints += def.pointsBonus;
    return {
      badge: { ...def, unlockedAtIso: nowIso },
      newlyUnlocked: true,
      pointsAwarded: def.pointsBonus,
    };
  }

  public awardQuestCompletion(
    quest: QuestSpec,
    unlockedMap: Record<string, string>,
    stats: ExplorationStats,
    nowIso = new Date().toISOString(),
  ): { pointsAwarded: number; unlockedBadge: ExplorationBadge | null } {
    let pointsAwarded = quest.rewardPoints;
    stats.explorationPoints += quest.rewardPoints;

    if (quest.category === 'main-tour') {
      stats.questsCompletedCount += 1;
    } else {
      stats.challengesCompletedCount += 1;
    }

    let unlockedBadge: ExplorationBadge | null = null;
    if (quest.rewardBadgeId) {
      const badgeRes = this.unlockBadge(unlockedMap, stats, quest.rewardBadgeId, nowIso);
      if (badgeRes.newlyUnlocked && badgeRes.badge) {
        unlockedBadge = badgeRes.badge;
        pointsAwarded += badgeRes.pointsAwarded;
      }
    }

    return { pointsAwarded, unlockedBadge };
  }
}
