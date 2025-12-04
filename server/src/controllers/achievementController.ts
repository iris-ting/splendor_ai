// used Claude 4 for generating the code of this file
import { Request, Response } from 'express';
import { AchievementService } from '../services/achievementService';

export class AchievementController {
  private achievementService: AchievementService;

  constructor(achievementService: AchievementService) {
    this.achievementService = achievementService;
  }
  // Get all available
  getAllAchievements = async (req: Request, res: Response) => {
    try {
      const achievements = await this.achievementService.getAllAchievements();
      res.json(achievements);
    } catch (error) {
      console.error('Error fetching achievements:', error);
      res.status(500).json({ error: 'Failed to fetch achievements' });
    }
  };

  // Get earned
  getUserAchievements = async (req: Request, res: Response) => {
    try {
      const { userId } = req.params;
      
      if (!userId) {
        return res.status(400).json({ error: 'User ID is required' });
      }

      const achievements = await this.achievementService.getUserAchievements(userId);
      res.json(achievements);
    } catch (error) {
      console.error('Error fetching user achievements:', error);
      res.status(500).json({ error: 'Failed to fetch user achievements' });
    }
  };

  // Get progress
  getUserAchievementProgress = async (req: Request, res: Response) => {
    try {
      const { userId } = req.params;
      
      if (!userId) {
        return res.status(400).json({ error: 'User ID is required' });
      }

      const progress = await this.achievementService.getUserAchievementProgress(userId);
      res.json(progress);
    } catch (error) {
      console.error('Error fetching user achievement progress:', error);
      res.status(500).json({ error: 'Failed to fetch user achievement progress' });
    }
  };

  // Get summary
  getUserAchievementSummary = async (req: Request, res: Response) => {
    try {
      const { userId } = req.params;
      
      if (!userId) {
        return res.status(400).json({ error: 'User ID is required' });
      }

      const summary = await this.achievementService.getUserAchievementSummary(userId);
      res.json(summary);
    } catch (error) {
      console.error('Error fetching user achievement summary:', error);
      res.status(500).json({ error: 'Failed to fetch user achievement summary' });
    }
  };

  // Process game achievements
  processGameAchievements = async (req: Request, res: Response) => {
    try {
      const { userId, gameData } = req.body;
      
      if (!userId || !gameData) {
        return res.status(400).json({ error: 'User ID and game data are required' });
      }

      const notifications = await this.achievementService.processGameAchievements(userId, gameData);
      res.json({ notifications });
    } catch (error) {
      console.error('Error processing game achievements:', error);
      res.status(500).json({ error: 'Failed to process achievements' });
    }
  };
}