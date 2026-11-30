// Gamified feature modules index
// Daily Check-In, Quest/Milestone, Tap-to-Mine, Claim Tokens

export type {
  DailyReward,
  DailyCheckInState,
} from './dailyCheckin';
export type { Quest, QuestState } from './quests';
export type { TapToMineState } from './tapToMine';
export type { IdempotencyKey } from './claimTokens';

export {
  getDefaultDailyRewards,
  isSameDay,
  computeStreak,
  claimDailyReward,
  resetDailyRewards,
} from './dailyCheckin';

export {
  getDefaultQuests,
  updateQuestProgress,
  claimQuestReward,
  resetQuests,
} from './quests';

export {
  DEFAULT_TAP_TO_MINE,
  regenerateEnergy,
  tapMine,
  canTap,
  timeToFullRegen,
} from './tapToMine';

export {
  generateClaimToken,
  generateClaimTokenUrlSafe,
  isValidClaimToken,
  createIdempotencyKey,
  isIdempotencyKeyExpired,
} from './claimTokens';
