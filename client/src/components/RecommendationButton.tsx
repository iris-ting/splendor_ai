// Supported by Sonnet 5.4 for e2e test-ids and debugging.

import React, { useState } from 'react';
import { Button, Box } from '@mui/material';
import LightbulbIcon from '@mui/icons-material/Lightbulb';
import RecommendationOverlay from './RecommendationOverlay';
import { Game } from '../../../shared/types/game';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

interface RecommendationButtonProps {
  game?: Game | null;
  currentPlayerId?: string | null;
}

const RecommendationButton: React.FC<RecommendationButtonProps> = ({ game, currentPlayerId }) => {
  const [open, setOpen] = useState(false);
  const [recommendation, setRecommendation] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);

  // Handle click: if we have game + playerId send full game state to server recommendation route
  const handleOpen = async () => {

    // open overlay and show loading
    setRecommendation(null);
    setOpen(true);
    setLoading(true);   

    // If we don't have full game context, show a simple error message.
    if (!game || !currentPlayerId) {
      setRecommendation({ title: "Couldn't get game state", card: null, cardId: '', rationale: "Can't get current game state." });
      setLoading(false);
      return;
    }

    // Compose payload with full game and current player id
    const payload = { game, playerId: currentPlayerId };

    try {
      const resp = await fetch(`${API_BASE_URL}/ai/recommendation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!resp.ok) {
        const txt = await resp.text();
        throw new Error(`AI recommendation error ${resp.status}: ${txt}`);
      }

      const json = await resp.json();

      // Check if AI is unavailable
      if (json?.aiUnavailable) {
        setRecommendation({ 
          aiUnavailable: true, 
          message: json.message || 'AI is currently unavailable'
        });
        return;
      }

      // Expecting { cardId, rationale }
      const cardId: string | undefined = json?.cardId;
      const rationale: string = json?.rationale || '';

      // Try to find the recommended card object in the provided game DTO
      let foundCard: any = null;
      if (cardId) {
        // search visible cards on board
        const tiers = ['tier1', 'tier2', 'tier3'] as const;
        for (const t of tiers) {
          const arr = (game.board.availableCards as any)[t] || [];
          const c = arr.find((x: any) => x.id === cardId);
          if (c) { foundCard = c; break; }
        }

        // if still not found, check players' purchased/reserved cards
        if (!foundCard) {
          for (const p of game.players) {
            const c = (p.cards || []).find((x: any) => x.id === cardId) || (p.reservedCards || []).find((x: any) => x.id === cardId);
            if (c) { foundCard = c; break; }
          }
        }
      }

      setRecommendation({ title: 'Recommended Card', card: foundCard, cardId: cardId || '', rationale });
    } catch (err: any) {
      setRecommendation({ title: 'Error getting recommendation', card: null, cardId: '', rationale: err?.message || String(err) });
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setOpen(false);
  };

  return (
    <>
      <Box>
        <Button
          variant="contained"
          color="secondary"
          startIcon={<LightbulbIcon />}
          onClick={() => {
            // console.log('>>> Button CLICKED!');
            handleOpen();
          }}
          size="small"
          disabled={loading}
          data-testid="ai-recommend-button"
          aria-label="Get AI recommendation"
        >
          Recommend
        </Button>
      </Box>

      <RecommendationOverlay open={open} onClose={handleClose} recommendation={recommendation} />
    </>
  );
};

export default RecommendationButton;
