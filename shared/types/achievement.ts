export interface Achievement {
  id: string;
  name: string;
  description: string;
  category: AchievementCategory;
  icon?: string;
  points: number;
  conditionType: AchievementConditionType;
  conditionValue: number;
  isHidden: boolean;
  isRepeatable: boolean;
  createdAt: Date;
}

export enum AchievementCategory {
  VICTORIES = 'victories',
  CARDS = 'cards',
  NOBLES = 'nobles',
  EFFICIENCY = 'efficiency',
  COLLECTION = 'collection',
  SOCIAL = 'social'
}

export interface UserAchievement {
  id: number;
  userId: string;
  achievementId: string;
  earnedAt: Date;
  progressValue: number;
  achievement?: Achievement;
}

export interface AchievementProgress {
  id: number;
  userId: string;
  achievementId: string;
  currentProgress: number;
  lastUpdated: Date;
  achievement?: Achievement;
}

export enum AchievementConditionType {
  GAMES_WON = 'games_won',
  GAMES_PLAYED = 'games_played',
  CARDS_PURCHASED = 'cards_purchased',
  NOBLES_ACQUIRED = 'nobles_acquired',
  PRESTIGE_POINTS = 'prestige_points',
  FASTEST_WIN = 'fastest_win',
  HIGHEST_SCORE = 'highest_score',
  CONSECUTIVE_WINS = 'consecutive_wins',
  FRIENDS_COUNT = 'friends_count',
  WIN_MARGIN = 'win_margin',
  COMEBACK_VICTORY = 'comeback_victory',
  TURNS_USED_TO_WIN = 'turns_used_to_win',
  NOBLES_IN_A_GAME = 'nobles_in_a_game'
}

export interface AchievementNotification {
  achievementId: string;
  achievementName: string;
  achievementDescription: string;
  points: number;
  category: AchievementCategory;
}

export interface UserAchievementSummary {
  totalAchievements: number;
  totalPoints: number;
  recentAchievements: UserAchievement[];
  progressList: AchievementProgress[];
}