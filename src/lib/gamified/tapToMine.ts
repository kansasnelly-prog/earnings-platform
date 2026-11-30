// Tap-to-Mine threshold mechanic (with energy pool & regeneration)
// Gamified feature module - ready to wire into UI after admin Settings panel enables it.

export interface TapToMineState {
  energy: number;
  maxEnergy: number;
  regenRatePerSecond: number;
  lastRegenTimestamp: number;
  totalMined: number;
  tapReward: number;
}

export const DEFAULT_TAP_TO_MINE: TapToMineState = {
  energy: 100,
  maxEnergy: 100,
  regenRatePerSecond: 1, // 1 energy per second
  lastRegenTimestamp: Date.now(),
  totalMined: 0,
  tapReward: 0.01, // reward per tap
};

export const regenerateEnergy = (state: TapToMineState): TapToMineState => {
  const now = Date.now();
  const elapsedSeconds = (now - state.lastRegenTimestamp) / 1000;
  const regenerated = Math.floor(elapsedSeconds * state.regenRatePerSecond);

  if (regenerated <= 0) return state;

  const newEnergy = Math.min(state.maxEnergy, state.energy + regenerated);
  return {
    ...state,
    energy: newEnergy,
    lastRegenTimestamp: now,
  };
};

export const tapMine = (
  state: TapToMineState,
  taps: number = 1
): { newState: TapToMineState; mined: boolean; rewardEarned: number; energyUsed: number } => {
  const regenerated = regenerateEnergy(state);
  const energyAvailable = regenerated.energy;
  const energyUsed = Math.min(taps, energyAvailable);

  if (energyUsed <= 0) {
    return { newState: regenerated, mined: false, rewardEarned: 0, energyUsed: 0 };
  }

  const rewardEarned = energyUsed * (regenerated.tapReward || 0);

  return {
    newState: {
      ...regenerated,
      energy: regenerated.energy - energyUsed,
      totalMined: regenerated.totalMined + rewardEarned,
    },
    mined: true,
    rewardEarned,
    energyUsed,
  };
};

export const canTap = (state: TapToMineState): boolean => {
  const regenerated = regenerateEnergy(state);
  return regenerated.energy >= 1;
};

export const timeToFullRegen = (state: TapToMineState): number => {
  const regenerated = regenerateEnergy(state);
  const missing = regenerated.maxEnergy - regenerated.energy;
  return missing > 0 ? missing / (regenerated.regenRatePerSecond || 1) : 0;
};
