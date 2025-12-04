// used Claude 4 for generating the code of this file
import axios from 'axios';
import { 
  Achievement, 
  UserAchievement, 
  AchievementProgress, 
  UserAchievementSummary
} from '../../../shared/types/achievement';

// Get URL
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001/api';

// Re-export types for convenience
export type { Achievement, UserAchievement, AchievementProgress, UserAchievementSummary };

class AchievementService {
  private baseURL: string;

  constructor() {
    this.baseURL = `${API_BASE_URL}/achievements`;
  }

  // Get all achievements
  async getAllAchievements(): Promise<Achievement[]> {
    try {
      const response = await axios.get(this.baseURL);
      return response.data;
    } catch (error) {
      console.error('Error fetching achievements:', error);
      throw error;
    }
  }

  // Get earned
  async getUserAchievements(userId: string): Promise<UserAchievement[]> {
    try {
      const response = await axios.get(`${this.baseURL}/user/${userId}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching user achievements:', error);
      throw error;
    }
  }

  // Get progress
  async getUserAchievementProgress(userId: string): Promise<AchievementProgress[]> {
    try {
      const response = await axios.get(`${this.baseURL}/user/${userId}/progress`);
      return response.data;
    } catch (error) {
      console.error('Error fetching user achievement progress:', error);
      throw error;
    }
  }

  // Get summary
  async getUserAchievementSummary(userId: string): Promise<UserAchievementSummary> {
    try {
      const response = await axios.get(`${this.baseURL}/user/${userId}/summary`);
      return response.data;
    } catch (error) {
      console.error('Error fetching user achievement summary:', error);
      throw error;
    }
  }
}

// Export singleton instance
export const achievementService = new AchievementService();
export default achievementService;