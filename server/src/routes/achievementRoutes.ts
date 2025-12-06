import { Router } from 'express';
import { AchievementController } from '../controllers/achievementController';
import { AchievementService } from '../services/achievementService';

export default function achievementRoutes(achievementService: AchievementService): Router {
  const router = Router();
  const controller = new AchievementController(achievementService);

  // Get achievements
  router.get('/', controller.getAllAchievements);
  router.get('/user/:userId', controller.getUserAchievements);
  router.get('/user/:userId/progress', controller.getUserAchievementProgress);
  router.get('/user/:userId/summary', controller.getUserAchievementSummary);
  
  // Process game achievements
  router.post('/process', controller.processGameAchievements);
  
  return router;
}