import axios from 'axios';
import { API_BASE_URL } from '../constants/api';
import { 
  Achievement, 
  UserAchievement, 
  AchievementProgress, 
  UserAchievementSummary 
} from '../../../shared/types/achievement';

class AchievementServiceClient {
  private baseURL: string;

  constructor() {
    this.baseURL = `${API_BASE_URL}/achievements`;
  }

  // Get all available
  async getAllAchievements(): Promise<Achievement[]> {
    const response = await axios.get(this.baseURL);
    return response.data;
  }
  // Get earned
  async getUserAchievements(userId: string): Promise<UserAchievement[]> {
    const response = await axios.get(`${this.baseURL}/user/${userId}`);
    return response.data;
  }

  // Get progress
  async getUserAchievementProgress(userId: string): Promise<AchievementProgress[]> {
    const response = await axios.get(`${this.baseURL}/user/${userId}/progress`);
    return response.data;
  }

  // Get summary
  async getUserAchievementSummary(userId: string): Promise<UserAchievementSummary> {
    const response = await axios.get(`${this.baseURL}/user/${userId}/summary`);
    return response.data;
  }
}
export const achievementService = new AchievementServiceClient();