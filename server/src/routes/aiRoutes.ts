import express from 'express';
import { request } from 'undici';

const router = express.Router();

// POST /api/ai/generate
// Body: { prompt: string }
// Returns: { text: string }
router.post('/generate', async (req, res) => {
  // Extract prompt from request body
  const { prompt } = req.body;
  if (!prompt || typeof prompt !== 'string') {
    return res.status(400).json({ error: 'prompt is required and must be a string' });
  }

  try {
    // Forward request to local Ollama HTTP API using undici
    // This keeps CORS and streaming complexity on the server side.
    const ollamaResp = await request('http://host.docker.internal:11434/api/generate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: 'llama3.2:1b',
        prompt,
        max_tokens: 200,
        temperature: 0.2,
        stream: false
      })
    });

    // Read the full response body as text
    const text = await ollamaResp.body.text();

    // Try to parse common JSON shapes, otherwise return raw text
    let content = text;
    try {
      const json = JSON.parse(text);
      if (typeof json === 'string') content = json;
      else if (json.text) content = json.text;
      else if (json.response) content = typeof json.response === 'string' ? json.response : JSON.stringify(json.response);
      else if (json.choices && json.choices[0]) {
        content = json.choices[0].message?.content || json.choices[0].text || JSON.stringify(json.choices[0]);
      } else {
        content = JSON.stringify(json);
      }
    } catch {
      // not JSON, keep raw text
    }

    return res.json({ text: content.trim() });
  } catch (err: any) {
    return res.status(502).json({ error: 'Ollama request failed', details: err?.message || String(err) });
  }
});

export default router;
