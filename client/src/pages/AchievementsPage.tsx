import React, { useState, useEffect } from 'react';
import {
  Box,
  Container,
  Typography,
  Grid,
  Card,
  CardContent,
  LinearProgress,
  Chip,
  Avatar,
  Paper,
  CircularProgress,
  Alert
} from '@mui/material';
import {
  EmojiEvents,
  Star,
  Lock,
  CardGiftcard,
  Speed,
  Collections,
  Person,
  Group,
  Balance,
  LocalFireDepartment,
  GpsFixed,
  Diamond
} from '@mui/icons-material';
import { useAuth } from '../contexts/AuthContext';
import { 
  achievementService,
  Achievement,
  UserAchievement,
  AchievementProgress,
  UserAchievementSummary
} from '../services/achievementService';
import { AchievementCategory } from '../../../shared/types/achievement';

const getAchievementIcon = (iconName?: string, category?: AchievementCategory) => {
  switch (iconName) {
    case 'balance':
      return <Balance />;
    case 'fire':
      return <LocalFireDepartment />;
    case 'target':
      return <GpsFixed />;
    case 'noble-crown':
      return <Diamond />;
    default:
      return getCategoryIcon(category || AchievementCategory.VICTORIES);
  }
};

const getCategoryIcon = (category: AchievementCategory) => {
  switch (category) {
    case AchievementCategory.VICTORIES:
      return <EmojiEvents />;
    case AchievementCategory.CARDS:
      return <CardGiftcard />;
    case AchievementCategory.NOBLES:
      return <Person />;
    case AchievementCategory.EFFICIENCY:
      return <Speed />;
    case AchievementCategory.COLLECTION:
      return <Collections />;
    case AchievementCategory.SOCIAL:
      return <Group />;
    default:
      return <Star />;
  }
};

const getCategoryColor = (category: AchievementCategory) => {
  switch (category) {
    case AchievementCategory.VICTORIES:
      return '#FFD700';
    case AchievementCategory.CARDS:
      return '#4CAF50';
    case AchievementCategory.NOBLES:
      return '#9C27B0';
    case AchievementCategory.EFFICIENCY:
      return '#FF5722';
    case AchievementCategory.COLLECTION:
      return '#2196F3';
    case AchievementCategory.SOCIAL:
      return '#FF9800';
    default:
      return '#757575';
  }
};

const AchievementCard: React.FC<{ 
  achievement: Achievement; 
  isEarned?: boolean; 
  progress?: number;
}> = ({ achievement, isEarned = false, progress = 0 }) => {
  const progressPercentage = Math.min((progress / achievement.conditionValue) * 100, 100);
  
  return (
    <Card 
      sx={{ 
        height: '100%',
        position: 'relative',
        background: isEarned ? 'linear-gradient(135deg, #FFD700 0%, #FFA000 100%)' : 'rgba(255, 255, 255, 0.05)',
        borderColor: isEarned ? getCategoryColor(achievement.category) : 'rgba(255, 255, 255, 0.1)',
      }}
    >
      {isEarned && (
        <Box
          sx={{
            position: 'absolute',
            top: -10,
            right: -10,
            zIndex: 1
          }}
        >
          <Avatar
            sx={{
              bgcolor: getCategoryColor(achievement.category),
              width: 32,
              height: 32
            }}
          >
            <EmojiEvents sx={{ fontSize: 18, color: 'white' }} />
          </Avatar>
        </Box>
      )}
      
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
          <Avatar 
            sx={{ 
              bgcolor: getCategoryColor(achievement.category), 
              mr: 2,
              opacity: isEarned ? 1 : 0.6
            }}
          >
            {getAchievementIcon(achievement.icon, achievement.category)}
          </Avatar>
          <Box sx={{ flexGrow: 1 }}>
            <Typography 
              variant="h6" 
              sx={{ 
                color: isEarned ? '#000' : 'white',
                fontWeight: 600
              }}
            >
              {achievement.name}
            </Typography>
            <Chip 
              label={achievement.category}
              size="small"
              sx={{ 
                mt: 0.5,
                bgcolor: getCategoryColor(achievement.category),
                color: 'white',
                fontSize: '0.7rem'
              }}
            />
          </Box>
        </Box>
        
        <Typography 
          variant="body2" 
          sx={{ 
            color: isEarned ? 'rgba(0,0,0,0.8)' : 'rgba(255, 255, 255, 0.8)',
            mb: 2,
            minHeight: 40
          }}
        >
          {achievement.description}
        </Typography>
        
        {!isEarned && progress > 0 && (
          <Box sx={{ mb: 2 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
              <Typography variant="caption" color="rgba(255, 255, 255, 0.7)">
                Progress
              </Typography>
              <Typography variant="caption" color="rgba(255, 255, 255, 0.7)">
                {progress} / {achievement.conditionValue}
              </Typography>
            </Box>
            <LinearProgress 
              variant="determinate" 
              value={progressPercentage}
              sx={{
                height: 6,
                borderRadius: 3,
                backgroundColor: 'rgba(255, 255, 255, 0.1)',
                '& .MuiLinearProgress-bar': {
                  backgroundColor: getCategoryColor(achievement.category),
                  borderRadius: 3,
                }
              }}
            />
          </Box>
        )}
        
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Chip 
            label={`${achievement.points} pts`}
            size="small"
            icon={<Star sx={{ fontSize: 16 }} />}
            sx={{ 
              bgcolor: 'rgba(255, 193, 7, 0.2)',
              color: '#FFC107',
              fontWeight: 600
            }}
          />
          {!isEarned && progress === 0 && (
            <Lock sx={{ color: 'rgba(255, 255, 255, 0.3)', fontSize: 20 }} />
          )}
        </Box>
      </CardContent>
    </Card>
  );
};

const AchievementsPage: React.FC = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const [allAchievements, setAllAchievements] = useState<Achievement[]>([]);
  const [userAchievements, setUserAchievements] = useState<UserAchievement[]>([]);
  const [achievementProgress, setAchievementProgress] = useState<AchievementProgress[]>([]);
  const [achievementSummary, setAchievementSummary] = useState<UserAchievementSummary | null>(null);

  useEffect(() => {
    const loadAchievements = async () => {
      if (!user?.id) {
        setError('Please log in to view achievements');
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError(null);

        const [all, userEarned, progress, summary] = await Promise.all([
          achievementService.getAllAchievements(),
          achievementService.getUserAchievements(user.id),
          achievementService.getUserAchievementProgress(user.id),
          achievementService.getUserAchievementSummary(user.id)
        ]);

        setAllAchievements(all);
        setUserAchievements(userEarned);
        setAchievementProgress(progress);
        setAchievementSummary(summary);
      } catch (error) {
        console.error('Error loading achievements:', error);
        setError('Failed to load achievements. Please try again.');
      } finally {
        setLoading(false);
      }
    };

    loadAchievements();
  }, [user]);

  if (loading) {
    return (
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Box sx={{ display: 'flex', justifyContent: 'center', mt: 4 }}>
          <CircularProgress />
        </Box>
      </Container>
    );
  }

  if (error) {
    return (
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Alert severity="error">{error}</Alert>
      </Container>
    );
  }

  const earnedAchievementIds = new Set(userAchievements.map(ua => ua.achievementId));
  const progressMap = new Map(achievementProgress.map(ap => [ap.achievementId, ap.currentProgress]));

  return (
    <Box sx={{ 
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)',
      py: 4
    }}>
      <Container maxWidth="lg">
        <Typography 
          variant="h3" 
          sx={{ 
            color: 'white', 
            mb: 4, 
            fontFamily: '"Cinzel", serif',
            textAlign: 'center',
            fontWeight: 600
          }}
        >
          Achievements
        </Typography>
        
        {achievementSummary && (
          <Paper sx={{ 
            p: 3, 
            mb: 4, 
            background: 'rgba(255, 255, 255, 0.1)',
            backdropFilter: 'blur(10px)',
            border: '1px solid rgba(255, 255, 255, 0.2)',
            textAlign: 'center'
          }}>
            <Grid container spacing={3}>
              <Grid item xs={12} sm={4}>
                <Typography variant="h4" sx={{ color: '#FFD700', fontWeight: 'bold' }}>
                  {achievementSummary.totalAchievements}
                </Typography>
                <Typography variant="body2" sx={{ color: 'rgba(255, 255, 255, 0.7)' }}>
                  Achievements Earned
                </Typography>
              </Grid>
              <Grid item xs={12} sm={4}>
                <Typography variant="h4" sx={{ color: '#FFC107', fontWeight: 'bold' }}>
                  {achievementSummary.totalPoints}
                </Typography>
                <Typography variant="body2" sx={{ color: 'rgba(255, 255, 255, 0.7)' }}>
                  Achievement Points
                </Typography>
              </Grid>
              <Grid item xs={12} sm={4}>
                <Typography variant="h4" sx={{ color: '#2196F3', fontWeight: 'bold' }}>
                  {achievementSummary.progressList.length}
                </Typography>
                <Typography variant="body2" sx={{ color: 'rgba(255, 255, 255, 0.7)' }}>
                  In Progress
                </Typography>
              </Grid>
            </Grid>
          </Paper>
        )}

        <Grid container spacing={3}>
          {allAchievements.map((achievement) => {
            const isEarned = earnedAchievementIds.has(achievement.id);
            const progress = progressMap.get(achievement.id) || 0;
            
            return (
              <Grid item xs={12} sm={6} md={4} key={achievement.id}>
                <AchievementCard
                  achievement={achievement}
                  isEarned={isEarned}
                  progress={progress}
                />
              </Grid>
            );
          })}
        </Grid>
      </Container>
    </Box>
  );
};

export default AchievementsPage;