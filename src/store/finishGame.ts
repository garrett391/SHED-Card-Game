/**
 * What this device keeps of a finished game: the win streak, a page in the
 * record book, and whatever achievements the result earned. The game store
 * calls it for games played here, the online store for games played at an
 * online table.
 */
import { AchievementId, gameOverAchievements, GameStats } from '../achievements/achievements';
import { PRESET_ORDER } from '../campaign/presets';
import { GameState } from '../engine/types';
import { summarizeGame } from '../records/records';
import { useAchievementStore } from './achievementStore';
import { useCampaignStore } from './campaignStore';
import { useRecordStore } from './recordStore';

/** Returns the achievements the result earned, for the caller to unlock. */
export function finishGame(
  game: GameState,
  stats: GameStats,
  from: {
    /** The campaign table this was played at, or null for free play. */
    campaignId: string | null;
    /** The player on this device, at an online table. */
    me?: number;
  },
): AchievementId[] {
  const { campaignId, me } = from;
  const ach = useAchievementStore.getState();
  const result = gameOverAchievements(game, stats, {
    streak: ach.streak,
    campaign: campaignId
      ? {
          presetId: campaignId,
          completed: useCampaignStore.getState().completed,
          order: PRESET_ORDER,
          losses: ach.campaignLosses,
        }
      : null,
  }, me);
  if (result.humanPlayed) {
    ach.recordResult(result.humanWon, !!campaignId);
    const record = summarizeGame(game, {
      turns: stats.turns,
      campaign: !!campaignId,
      at: new Date().toISOString(),
      me,
    });
    if (record) {
      useRecordStore.getState().add(record, result.humanWon ? ach.streak + 1 : 0);
    }
  }
  return result.earned;
}
