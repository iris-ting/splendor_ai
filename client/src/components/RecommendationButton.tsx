import React, { useState } from 'react';
import { Button, Box } from '@mui/material';
import LightbulbIcon from '@mui/icons-material/Lightbulb';
import RecommendationOverlay from './RecommendationOverlay';

const RecommendationButton: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [recommendation, setRecommendation] = useState<any | null>(null);

  const handleOpen = async () => {
    // For now, stub a recommendation. In future this will call the AI service.
    setRecommendation({
      title: 'Consider buying the top visible card',
      cardId: 'stub-card-123',
      rationale: 'This card gives a bonus that matches your most-needed gem and grants immediate prestige.'
    });
    setOpen(true);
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
          onClick={handleOpen}
          size="small"
        >
          Recommend
        </Button>
      </Box>

      <RecommendationOverlay open={open} onClose={handleClose} recommendation={recommendation} />
    </>
  );
};

export default RecommendationButton;
