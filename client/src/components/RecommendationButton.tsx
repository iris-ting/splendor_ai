import React, { useState } from 'react';
import { Button, Box } from '@mui/material';
import LightbulbIcon from '@mui/icons-material/Lightbulb';
import RecommendationOverlay from './RecommendationOverlay';

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:3001/api";

const RecommendationButton: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [recommendation, setRecommendation] = useState<any | null>(null);

  const handleOpen = async () => {
    // Open the overlay first and show loading state
    setRecommendation(null);
    setOpen(true);

    // Simple test prompt to validate Ollama Llama3 connectivity
    const prompt = 'what is apple? answer in 20 words';

    try {
      // Call our server-side proxy to avoid CORS and to centralize model calls
      const resp = await fetch(API_BASE_URL + '/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt })
      });

      if (!resp.ok) {
        const txt = await resp.text();
        throw new Error(`AI proxy error ${resp.status}: ${txt}`);
      }

      const json = await resp.json();
      const content = (json && (json.text || json.result || json.output)) ? (json.text || json.result || json.output) : JSON.stringify(json);

      setRecommendation({
        title: 'AI Response (proxy)',
        cardId: '',
        rationale: String(content).trim()
      });
    } catch (err: any) {
      setRecommendation({
        title: 'Error contacting AI proxy',
        cardId: '',
        rationale: err?.message || String(err)
      });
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
