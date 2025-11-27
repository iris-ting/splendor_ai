import React from 'react';
import { Dialog, DialogTitle, DialogContent, DialogContentText, DialogActions, Button, Typography, Box } from '@mui/material';

interface RecommendationOverlayProps {
  open: boolean;
  onClose: () => void;
  recommendation: { title?: string; cardId?: string; rationale?: string } | null;
}

const RecommendationOverlay: React.FC<RecommendationOverlayProps> = ({ open, onClose, recommendation }) => {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>AI Recommendation</DialogTitle>
      <DialogContent>
        {recommendation ? (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>{recommendation.title}</Typography>
            <DialogContentText sx={{ color: 'rgba(0,0,0,0.75)' }}>
              <strong>Card:</strong> {recommendation.cardId}
            </DialogContentText>
            <DialogContentText sx={{ color: 'rgba(0,0,0,0.7)' }}>
              {recommendation.rationale}
            </DialogContentText>
          </Box>
        ) : (
          <DialogContentText>Loading recommendation...</DialogContentText>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
};

export default RecommendationOverlay;
