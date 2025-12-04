// Supported by Sonnet 5.4 for e2e test-ids and debugging.

import React from 'react';
import { Dialog, DialogTitle, DialogContent, DialogContentText, DialogActions, Button, Typography, Box } from '@mui/material';
import DevCard from './DevCard';
import { Card as CardType } from '../../../shared/types/game';

interface RecommendationOverlayProps {
  open: boolean;
  onClose: () => void;
  recommendation: { 
    title?: string; 
    cardId?: string; 
    rationale?: string; 
    card?: CardType | null;
    aiUnavailable?: boolean;
    message?: string;
  } | null;
}

const RecommendationOverlay: React.FC<RecommendationOverlayProps> = ({ open, onClose, recommendation }) => {
  // Helper to convert plain cost object into DevCard costs format
  const convertCostToPips = (cost: Partial<Record<string, number>>) => {
    const pips: { gem: any; n: number }[] = [];
    const gemMapping: Record<string, any> = {
      diamond: 'diamond',
      sapphire: 'sapphire',
      emerald: 'emerald',
      ruby: 'ruby',
      onyx: 'onyx',
      gold: 'gold'
    };
    Object.entries(cost || {}).forEach(([k, v]) => {
      if (v && v > 0) {
        const gem = gemMapping[k];
        if (gem) pips.push({ gem, n: v });
      }
    });
    return pips;
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth data-testid="ai-recommendation-dialog">
      <DialogTitle>AI Recommendation</DialogTitle>
      <DialogContent>
        {recommendation ? (
          recommendation.aiUnavailable ? (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'center', py: 3 }} data-testid="ai-unavailable-message">
              <Typography variant="h6" sx={{ fontWeight: 500, color: 'text.secondary' }}>
                💤 AI is sleeping now
              </Typography>
              <DialogContentText sx={{ color: 'rgba(0,0,0,0.6)', textAlign: 'center' }}>
                {recommendation.message || 'The AI service is currently unavailable. Please try again later.'}
              </DialogContentText>
            </Box>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'center' }} data-testid="ai-recommendation-content">
              <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>{recommendation.title}</Typography>

              {recommendation.card ? (
                <Box sx={{ display: 'flex', justifyContent: 'center' }} data-testid="recommended-card">
                  <DevCard
                    value={recommendation.card.prestige}
                    artUrl={`/card-art/${recommendation.card.gemBonus.toLowerCase()}-tier${recommendation.card.tier}.png`}
                    costs={convertCostToPips(recommendation.card.cost)}
                    bonusGem={recommendation.card.gemBonus as any}
                  />
                </Box>
              ) : (
                <DialogContentText sx={{ color: 'rgba(0,0,0,0.75)' }} data-testid="card-id-text">
                  <strong>Card:</strong> {recommendation.cardId || '(unknown)'}
                </DialogContentText>
              )}

              <DialogContentText sx={{ color: 'rgba(0,0,0,0.7)', textAlign: 'center' }} data-testid="recommendation-rationale">
                {recommendation.rationale}
              </DialogContentText>
            </Box>
          )
        ) : (
          <DialogContentText data-testid="loading-recommendation">Loading recommendation...</DialogContentText>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} data-testid="close-recommendation-dialog" aria-label="Close recommendation dialog">Close</Button>
      </DialogActions>
    </Dialog>
  );
};

export default RecommendationOverlay;
