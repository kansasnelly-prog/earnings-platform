// Quest / Milestone Claims
// Gamified feature module - ready to wire into UI after admin Settings panel enables it.

export interface Quest {
  id: string;
  title: string;
  description: string;
  category: 'daily' | 'weekly' | 'milestone';
  targetValue: number;
  currentValue: number;
  rewardAmount: number;
  rewardCurrency: string;
  completed: boolean;
  claimed: boolean;
}

export interface QuestState {
  quests: Quest[];
  totalClaimed: number;
}

export const getDefaultQuests = (): Quest[] => [
  {
    id: 'quest_1',
    title: 'First Steps',
    description: 'Complete your first task',
    category: 'daily',
    targetValue: 1,
    currentValue: 0,
    rewardAmount: 5,
    rewardCurrency: 'USDT',
    completed: false,
    claimed: false,
  },
  {
    id: 'quest_2',
    title: 'Dedicated Worker',
    description: 'Complete 5 tasks',
    category: 'daily',
    targetValue: 5,
    currentValue: 0,
    rewardAmount: 15,
    rewardCurrency: 'USDT',
    completed: false,
    claimed: false,
  },
  {
    id: 'quest_3',
    title: 'Milestone Achiever',
    description: 'Complete 10 tasks',
    category: 'milestone',
    targetValue: 10,
    currentValue: 0,
    rewardAmount: 30,
    rewardCurrency: 'USDT',
    completed: false,
    claimed: false,
  },
  {
    id: 'quest_4',
    title: 'Weekly Grinder',
    description: 'Complete 25 tasks in a week',
    category: 'weekly',
    targetValue: 25,
    currentValue: 0,
    rewardAmount: 50,
    rewardCurrency: 'USDT',
    completed: false,
    claimed: false,
  },
];

export const updateQuestProgress = (
  state: QuestState,
  questId: string,
  increment: number
): QuestState => {
  const quests = state.quests.map(q => {
    if (q.id !== questId || q.completed || q.claimed) return q;
    const newValue = Math.min(q.currentValue + increment, q.targetValue);
    return { ...q, currentValue: newValue, completed: newValue >= q.targetValue };
  });
  return { ...state, quests };
};

export const claimQuestReward = (
  state: QuestState,
  questId: string
): { newState: QuestState; claimed: boolean; reward?: Quest } => {
  const quest = state.quests.find(q => q.id === questId);
  if (!quest || !quest.completed || quest.claimed) {
    return { newState: state, claimed: false };
  }

  const quests = state.quests.map(q =>
    q.id === questId ? { ...q, claimed: true } : q
  );

  return {
    newState: { ...state, quests, totalClaimed: state.totalClaimed + (quest.rewardAmount || 0) },
    claimed: true,
    reward: quest,
  };
};

export const resetQuests = (): QuestState => ({
  quests: getDefaultQuests(),
  totalClaimed: 0,
});
