import { v4 as uuidv4 } from 'uuid';
import { DatabaseConnection } from '../infrastructure/database';
import { 
  Achievement, 
  UserAchievement, 
  AchievementProgress, 
  AchievementCategory, 
  AchievementConditionType,
  AchievementNotification,
  UserAchievementSummary
} from '../../../shared/types/achievement';
import { NotificationService } from './notificationService';

export class AchievementService {
  private db: DatabaseConnection;
  private notificationService: NotificationService;

  constructor() {
    this.db = DatabaseConnection.getInstance();
    this.notificationService = new NotificationService();
    this.initializeDefaultAchievements();
  }

  // Initial achievements
  private async initializeDefaultAchievements(): Promise<void> {
    const defaultAchievements = this.getDefaultAchievements();
    
    // Get current achievement IDs from database
    const currentAchievements = this.db.query(
      'SELECT id FROM achievements'
    ) as { id: string }[];
    
    const defaultIds = new Set(defaultAchievements.map(a => a.id));
    
    // Remove achievements that are no longer in the default list
    for (const current of currentAchievements) {
      if (!defaultIds.has(current.id)) {
        console.log(`Removing deprecated achievement: ${current.id}`);
        this.db.run('DELETE FROM achievements WHERE id = ?', [current.id]);
        this.db.run('DELETE FROM user_achievements WHERE achievement_id = ?', [current.id]);
        this.db.run('DELETE FROM achievement_progress WHERE achievement_id = ?', [current.id]);
      }
    }
    
    // Add or update achievements
    for (const achievement of defaultAchievements) {
      const existing = this.db.get(
        'SELECT id FROM achievements WHERE id = ?',
        [achievement.id]
      );
      
      if (!existing) {
        this.db.run(
          `INSERT INTO achievements 
           (id, name, description, category, icon, points, condition_type, condition_value, is_hidden, is_repeatable, created_at) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            achievement.id,
            achievement.name,
            achievement.description,
            achievement.category,
            achievement.icon || null,
            achievement.points,
            achievement.conditionType,
            achievement.conditionValue,
            achievement.isHidden ? 1 : 0,
            achievement.isRepeatable ? 1 : 0,
            Date.now()
          ]
        );
      } else {
        // Update existing achievement in case of changes
        this.db.run(
          `UPDATE achievements SET 
           name = ?, description = ?, category = ?, icon = ?, points = ?, 
           condition_type = ?, condition_value = ?, is_hidden = ?, is_repeatable = ?
           WHERE id = ?`,
          [
            achievement.name,
            achievement.description,
            achievement.category,
            achievement.icon || null,
            achievement.points,
            achievement.conditionType,
            achievement.conditionValue,
            achievement.isHidden ? 1 : 0,
            achievement.isRepeatable ? 1 : 0,
            achievement.id
          ]
        );
      }
    }
  }

  private getDefaultAchievements(): Achievement[] {
    const now = new Date();
    return [
    // all categories achievements setup
      // Victory achievements
      {
        id: 'first_victory',
        name: 'First Victory',
        description: 'Win your first game of Splendor',
        category: AchievementCategory.VICTORIES,
        icon: 'trophy',
        points: 10,
        conditionType: AchievementConditionType.GAMES_WON,
        conditionValue: 1,
        isHidden: false,
        isRepeatable: false,
        createdAt: now
      },
      {
        id: 'veteran_player',
        name: 'Veteran Player',
        description: 'Win 10 games',
        category: AchievementCategory.VICTORIES,
        icon: 'medal',
        points: 25,
        conditionType: AchievementConditionType.GAMES_WON,
        conditionValue: 10,
        isHidden: false,
        isRepeatable: false,
        createdAt: now
      },
      {
        id: 'champion',
        name: 'Champion',
        description: 'Win 50 games',
        category: AchievementCategory.VICTORIES,
        icon: 'crown',
        points: 100,
        conditionType: AchievementConditionType.GAMES_WON,
        conditionValue: 50,
        isHidden: false,
        isRepeatable: false,
        createdAt: now
      },
      
      // Card achievements
      {
        id: 'card_collector',
        name: 'Card Collector',
        description: 'Purchase 100 cards across all games',
        category: AchievementCategory.CARDS,
        icon: 'cards',
        points: 15,
        conditionType: AchievementConditionType.CARDS_PURCHASED,
        conditionValue: 100,
        isHidden: false,
        isRepeatable: false,
        createdAt: now
      },
      {
        id: 'card_master',
        name: 'Card Master',
        description: 'Purchase 500 cards across all games',
        category: AchievementCategory.CARDS,
        icon: 'cards-stack',
        points: 50,
        conditionType: AchievementConditionType.CARDS_PURCHASED,
        conditionValue: 500,
        isHidden: false,
        isRepeatable: false,
        createdAt: now
      },

      // Noble achievements
      {
        id: 'noble_friend',
        name: 'Noble Friend',
        description: 'Acquire 10 nobles across all games',
        category: AchievementCategory.NOBLES,
        icon: 'noble',
        points: 20,
        conditionType: AchievementConditionType.NOBLES_ACQUIRED,
        conditionValue: 10,
        isHidden: false,
        isRepeatable: false,
        createdAt: now
      },

      // Efficiency achievements
      {
        id: 'speed_demon',
        name: 'Speed Demon',
        description: 'Win a game in under 10 minutes',
        category: AchievementCategory.EFFICIENCY,
        icon: 'clock',
        points: 30,
        conditionType: AchievementConditionType.FASTEST_WIN,
        conditionValue: 600, // 10 minutes in seconds
        isHidden: false,
        isRepeatable: false,
        createdAt: now
      },

      // Participation achievements
      {
        id: 'dedicated_player',
        name: 'Dedicated Player',
        description: 'Play 25 games',
        category: AchievementCategory.COLLECTION,
        icon: 'gamepad',
        points: 15,
        conditionType: AchievementConditionType.GAMES_PLAYED,
        conditionValue: 25,
        isHidden: false,
        isRepeatable: false,
        createdAt: now
      },

      // Prestige achievements
      {
        id: 'prestige_collector',
        name: 'Prestige Collector',
        description: 'Accumulate 1000 prestige points across all games',
        category: AchievementCategory.COLLECTION,
        icon: 'gem',
        points: 40,
        conditionType: AchievementConditionType.PRESTIGE_POINTS,
        conditionValue: 1000,
        isHidden: false,
        isRepeatable: false,
        createdAt: now
      },

      // New achievements
      {
        id: 'close_call',
        name: 'Close Call',
        description: 'Win a game by exactly 1 prestige point',
        category: AchievementCategory.EFFICIENCY,
        icon: 'balance',
        points: 30,
        conditionType: AchievementConditionType.WIN_MARGIN,
        conditionValue: 1,
        isHidden: false,
        isRepeatable: false,
        createdAt: now
      },
      {
        id: 'comeback_king',
        name: 'Comeback King',
        description: 'Win a game after being 5 prestige points behind at any moment',
        category: AchievementCategory.EFFICIENCY,
        icon: 'fire',
        points: 35,
        conditionType: AchievementConditionType.COMEBACK_VICTORY,
        conditionValue: 5,
        isHidden: true, // 彩蛋
        isRepeatable: false,
        createdAt: now
      },
      {
        id: 'perfect_efficiency',
        name: 'Perfect Efficiency',
        description: 'Win a game using 30 turns or fewer',
        category: AchievementCategory.EFFICIENCY,
        icon: 'target',
        points: 40,
        conditionType: AchievementConditionType.TURNS_USED_TO_WIN,
        conditionValue: 30,
        isHidden: false,
        isRepeatable: false,
        createdAt: now
      },
      {
        id: 'noble_rush',
        name: 'Noble Rush',
        description: 'Acquire 2 nobles in a single game',
        category: AchievementCategory.NOBLES,
        icon: 'noble-crown',
        points: 35,
        conditionType: AchievementConditionType.NOBLES_IN_A_GAME,
        conditionValue: 2,
        isHidden: false,
        isRepeatable: false,
        createdAt: now
      }
    ];
  }

  // Get all achievements
  async getAllAchievements(): Promise<Achievement[]> {
    const rows = this.db.query(
      'SELECT * FROM achievements ORDER BY category, points'
    );

    return rows.map(this.mapAchievementFromRow);
  }

  // Get user's achievements
  async getUserAchievements(userId: string): Promise<UserAchievement[]> {
    const rows = this.db.query(
      `SELECT ua.*, a.name, a.description, a.category, a.icon, a.points, a.condition_type, a.condition_value, a.is_hidden, a.is_repeatable, a.created_at as achievement_created_at
       FROM user_achievements ua
       JOIN achievements a ON ua.achievement_id = a.id
       WHERE ua.user_id = ?
       ORDER BY ua.earned_at DESC`,
      [userId]
    );

    return rows.map(this.mapUserAchievementFromRow);
  }

  // Get user's progress
  async getUserAchievementProgress(userId: string): Promise<AchievementProgress[]> {
    const rows = this.db.query(
      `SELECT ap.*, a.name, a.description, a.category, a.icon, a.points, a.condition_type, a.condition_value, a.is_hidden, a.is_repeatable, a.created_at as achievement_created_at
       FROM achievement_progress ap
       JOIN achievements a ON ap.achievement_id = a.id
       WHERE ap.user_id = ? AND ap.current_progress < a.condition_value
       ORDER BY a.category, a.points`,
      [userId]
    );

    return rows.map(this.mapAchievementProgressFromRow);
  }

  // Get summary
  async getUserAchievementSummary(userId: string): Promise<UserAchievementSummary> {
    const userAchievements = await this.getUserAchievements(userId);
    const progressList = await this.getUserAchievementProgress(userId);
    
    const totalPoints = userAchievements.reduce((sum, ua) => sum + (ua.achievement?.points || 0), 0);
    const recentAchievements = userAchievements.slice(0, 5);

    return {
      totalAchievements: userAchievements.length,
      totalPoints,
      recentAchievements,
      progressList
    };
  }

  // Update achievement progress
  async updateAchievementProgress(userId: string, statType: AchievementConditionType, newValue: number): Promise<AchievementNotification[]> {
    const notifications: AchievementNotification[] = [];
    const achievements = this.db.query(
      'SELECT * FROM achievements WHERE condition_type = ?',
      [statType]
    );

    for (const achievementRow of achievements) {
      const achievement = this.mapAchievementFromRow(achievementRow);
      
      // Check if user already has
      const existingAchievement = this.db.get(
        'SELECT id FROM user_achievements WHERE user_id = ? AND achievement_id = ?',
        [userId, achievement.id]
      );

      if (!existingAchievement) {
        // Update or create progress
        const existingProgress = this.db.get(
          'SELECT * FROM achievement_progress WHERE user_id = ? AND achievement_id = ?',
          [userId, achievement.id]
        );

        const now = Date.now();
        
        if (existingProgress) {
          // Update existing progress
          this.db.run(
            'UPDATE achievement_progress SET current_progress = ?, last_updated = ? WHERE user_id = ? AND achievement_id = ?',
            [newValue, now, userId, achievement.id]
          );
        } else {
          // Create new progress
          this.db.run(
            'INSERT INTO achievement_progress (user_id, achievement_id, current_progress, last_updated) VALUES (?, ?, ?, ?)',
            [userId, achievement.id, newValue, now]
          );
        }

        // Check if achievement is completed
        if (this.checkAchievementCondition(achievement, newValue)) {
          await this.awardAchievement(userId, achievement.id, newValue);
          notifications.push({
            achievementId: achievement.id,
            achievementName: achievement.name,
            achievementDescription: achievement.description,
            points: achievement.points,
            category: achievement.category
          });
        }
      }
    }

    return notifications;
  }

  // Award achievement to user
  private async awardAchievement(userId: string, achievementId: string, progressValue: number): Promise<void> {
    const now = Date.now();
    
    try {
      this.db.run(
        'INSERT INTO user_achievements (user_id, achievement_id, earned_at, progress_value) VALUES (?, ?, ?, ?)',
        [userId, achievementId, now, progressValue]
      );

      // Remove from progress table since it's completed
      this.db.run(
        'DELETE FROM achievement_progress WHERE user_id = ? AND achievement_id = ?',
        [userId, achievementId]
      );

      // Get achievement details for notification
      const achievement = this.db.get(
        'SELECT * FROM achievements WHERE id = ?',
        [achievementId]
      );

      if (achievement) {
        // Send achievement notification
        await this.notificationService.createNotification({
          userId,
          type: 'achievement_earned',
          title: `Achievement Unlocked!`,
          message: `You earned "${achievement.name}" for ${achievement.points} points!`,
          data: {
            achievementId: achievement.id,
            achievementName: achievement.name,
            achievementDescription: achievement.description,
            points: achievement.points,
            category: achievement.category
          }
        });

        console.log(`Achievement awarded: ${achievement.name} to user ${userId}`);
      }

    } catch (error) {
      console.error('Error awarding achievement:', error);
    }
  }

  // Check if condition is met
  private checkAchievementCondition(achievement: Achievement, currentValue: number): boolean {
    switch (achievement.conditionType) {
      case AchievementConditionType.FASTEST_WIN:
        // For fastest win, condition is met if current time < target
        return currentValue <= achievement.conditionValue && currentValue > 0;
      default:
        // For most achievements, condition is met if current value >= target
        return currentValue >= achievement.conditionValue;
    }
  }

  // Process achievements after game finish
  async processGameAchievements(
    userId: string, 
    gameStats: {
      won: boolean;
      prestige: number;
      cardsPurchased: number;
      noblesAcquired: number;
      duration?: number;
      winMargin?: number;
      wasComeback?: boolean;
      maxDeficit?: number;
      turnsUsed?: number;
      noblesInGame?: number;
    }
  ): Promise<AchievementNotification[]> {
    const notifications: AchievementNotification[] = [];
    
    // Get current user stats
    const currentStats = this.db.get(
      'SELECT * FROM user_stats WHERE user_id = ?',
      [userId]
    );

    if (currentStats) {
      // Update various achievement progress
      if (gameStats.won) {
        const wonNotifications = await this.updateAchievementProgress(
          userId, 
          AchievementConditionType.GAMES_WON, 
          currentStats.games_won
        );
        notifications.push(...wonNotifications);
      }

      const playedNotifications = await this.updateAchievementProgress(
        userId, 
        AchievementConditionType.GAMES_PLAYED, 
        currentStats.games_played
      );
      notifications.push(...playedNotifications);

      const cardsNotifications = await this.updateAchievementProgress(
        userId, 
        AchievementConditionType.CARDS_PURCHASED, 
        currentStats.total_cards_purchased
      );
      notifications.push(...cardsNotifications);

      const noblesNotifications = await this.updateAchievementProgress(
        userId, 
        AchievementConditionType.NOBLES_ACQUIRED, 
        currentStats.total_nobles_acquired
      );
      notifications.push(...noblesNotifications);

      const prestigeNotifications = await this.updateAchievementProgress(
        userId, 
        AchievementConditionType.PRESTIGE_POINTS, 
        currentStats.total_prestige_points
      );
      notifications.push(...prestigeNotifications);

      // Check single-game achievements
      if (gameStats.duration && gameStats.won) {
        const speedNotifications = await this.updateAchievementProgress(
          userId, 
          AchievementConditionType.FASTEST_WIN, 
          gameStats.duration
        );
        notifications.push(...speedNotifications);
      }

      // Check new achievements
      if (gameStats.won && gameStats.winMargin === 1) {
        // Close Call achievement
        const closeCallNotifications = await this.updateAchievementProgress(
          userId,
          AchievementConditionType.WIN_MARGIN,
          1
        );
        notifications.push(...closeCallNotifications);
      }

      if (gameStats.won && gameStats.wasComeback && gameStats.maxDeficit && gameStats.maxDeficit >= 5) {
        // Comeback King achievement  
        const comebackNotifications = await this.updateAchievementProgress(
          userId,
          AchievementConditionType.COMEBACK_VICTORY,
          gameStats.maxDeficit
        );
        notifications.push(...comebackNotifications);
      }

      if (gameStats.won && gameStats.turnsUsed && gameStats.turnsUsed <= 30) {
        // Perfect Efficiency achievement
        const efficiencyNotifications = await this.updateAchievementProgress(
          userId,
          AchievementConditionType.TURNS_USED_TO_WIN,
          gameStats.turnsUsed
        );
        notifications.push(...efficiencyNotifications);
      }

      if (gameStats.noblesInGame && gameStats.noblesInGame >= 2) {
        // Noble Rush achievement
        const nobleRushNotifications = await this.updateAchievementProgress(
          userId,
          AchievementConditionType.NOBLES_IN_A_GAME,
          gameStats.noblesInGame
        );
        notifications.push(...nobleRushNotifications);
      }
    }

    return notifications;
  }

  // Mmapping database rows to objects
  private mapAchievementFromRow(row: any): Achievement {
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      category: row.category as AchievementCategory,
      icon: row.icon,
      points: row.points,
      conditionType: row.condition_type as AchievementConditionType,
      conditionValue: row.condition_value,
      isHidden: row.is_hidden === 1,
      isRepeatable: row.is_repeatable === 1,
      createdAt: new Date(row.created_at)
    };
  }

  private mapUserAchievementFromRow(row: any): UserAchievement {
    return {
      id: row.id,
      userId: row.user_id,
      achievementId: row.achievement_id,
      earnedAt: new Date(row.earned_at),
      progressValue: row.progress_value,
      achievement: {
        id: row.achievement_id,
        name: row.name,
        description: row.description,
        category: row.category as AchievementCategory,
        icon: row.icon,
        points: row.points,
        conditionType: row.condition_type as AchievementConditionType,
        conditionValue: row.condition_value,
        isHidden: row.is_hidden === 1,
        isRepeatable: row.is_repeatable === 1,
        createdAt: new Date(row.achievement_created_at)
      }
    };
  }

  private mapAchievementProgressFromRow(row: any): AchievementProgress {
    return {
      id: row.id,
      userId: row.user_id,
      achievementId: row.achievement_id,
      currentProgress: row.current_progress,
      lastUpdated: new Date(row.last_updated),
      achievement: {
        id: row.achievement_id,
        name: row.name,
        description: row.description,
        category: row.category as AchievementCategory,
        icon: row.icon,
        points: row.points,
        conditionType: row.condition_type as AchievementConditionType,
        conditionValue: row.condition_value,
        isHidden: row.is_hidden === 1,
        isRepeatable: row.is_repeatable === 1,
        createdAt: new Date(row.achievement_created_at)
      }
    };
  }
}