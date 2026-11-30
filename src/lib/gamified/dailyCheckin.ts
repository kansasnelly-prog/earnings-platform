// Daily Check-In Streak + 7-Day Daily Rewards
// Gamified feature module - ready to wire into UI after admin Settings panel enables it.

export interface DailyReward {
  day: number;
  rewardAmount: number;
  rewardCurrency: string;
  claimed: boolean;
}

export interface DailyCheckInState {
  streak: number;
  lastCheckInDate: string | null;
  rewards: DailyReward[];
  isClaimedToday: boolean;
}

const DAILY_REWARDS: DailyReward[] = [
  { day: 1, rewardAmount: 1, rewardCurrency: 'USDT', claimed: false },
  { day: 2, rewardAmount: 2, rewardCurrency: 'USDT', claimed: false },
  { day: 3, rewardAmount: 3, rewardCurrency: 'USDT', claimed: false },
  { day: 4, rewardAmount: 5, rewardCurrency: 'USDT', claimed: false },
  { day: 5, rewardAmount: 7, rewardCurrency: 'USDT', claimed: false },
  { day: 6, rewardAmount: 10, rewardCurrency: 'USDT', claimed: false },
  { day: 7, rewardAmount: 25, rewardCurrency: 'USDT', claimed: false },
];

export const getDefaultDailyRewards = (): DailyReward[] =>
  DAILY_REWARDS.map(r => ({ ...r }));

export const isSameDay = (dateA: string, dateB: string): boolean => {
  const a = new Date(dateA).toISOString().split('T')[0];
  const b = new Date(dateB).toISOString().split('T')[0];
  return a === b;
};

export const computeStreak = (
  lastCheckInDate: string | null,
  currentStreak: number,
  today: string
): number => {
  if (!lastCheckInDate) return 0;
  if (isSameDay(lastCheckInDate, today)) return currentStreak;
  const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
  return isSameDay(lastCheckInDate, yesterday) ? currentStreak : 0;
};

export const claimDailyReward = (
  state: DailyCheckInState,
  dayIndex: number
): { newState: DailyCheckInState; claimed: boolean; reward?: DailyReward } => {
  const today = new Date().toISOString();
  const reward = state.rewards[dayIndex];
  if (!reward || reward.claimed || state.isClaimedToday) {
    return { newState: state, claimed: false };
  }

  const newRewards = state.rewards.map((r, i) =>
    i === dayIndex ? { ...r, claimed: true } : r
  );

  const newStreak = computeStreak(state.lastCheckInDate, state.streak, today) + 1;

  return {
    newState: {
      ...state,
      streak: newStreak,
      lastCheckInDate: today,
      rewards: newRewards,
      isClaimedToday: true,
    },
    claimed: true,
    reward,
  };
};

export const resetDailyRewards = (): DailyCheckInState => ({
  streak: 0,
  lastCheckInDate: null,
  rewards: getDefaultDailyRewards(),
  isClaimedToday: false,
});
