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
    console.log('prompt to Ollama:', prompt.substring(0, 50) + (prompt.length > 50 ? '...' : ''));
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

// Helper: limit rationale to 15 words
function shortenRationale(r: string): string {
  return r.split(/\s+/).slice(0, 15).join(' ');
}

// POST /api/ai/recommendation
// Body: { game: <full game dto>, playerId: string }
// Returns: { cardId: string, rationale: string }
router.post('/recommendation', async (req, res) => {
  const { game, playerId } = req.body;
  if (!game || !playerId) {
    return res.status(400).json({ error: 'Missing game or playerId in request body' });
  }

  try {
    // Build compact pieces for the prompt with explicit labels.
    // The following variables are used to compose the prompt. They are labeled
    // so it's obvious what is injected into the prompt. Keep comments in English.

    // bank_token
    const bank_token = game.board?.tokens || {};

    // player_card
    // include current player's visible cards (purchased/reserved) summary
    const myPlayer = (game.players || []).find((p: any) => p.id === playerId) || {};
    const player_card = {
      tokens: myPlayer.tokens || {},
      cards: (myPlayer.cards || []).map((c: any) => ({ id: c.id, tier: c.tier, prestige: c.prestige, gemBonus: c.gemBonus, cost: c.cost })),
      reserved: (myPlayer.reservedCards || []).map((c: any) => ({ id: c.id, tier: c.tier, prestige: c.prestige, gemBonus: c.gemBonus, cost: c.cost })),
      prestige: myPlayer.prestige || 0
    };

    // opponent_card
    const opponents = (game.players || []).filter((p: any) => p.id !== playerId).map((op: any) => ({
      id: op.id,
      tokens: op.tokens || {},
      cards: (op.cards || []).map((c: any) => ({ id: c.id, tier: c.tier, prestige: c.prestige, gemBonus: c.gemBonus })),
      prestige: op.prestige || 0
    }));

    // nobles
    const nobles = (game.board?.nobles || []).map((n: any) => ({ id: n.id, requirements: n.requirements, prestige: n.prestige }));

    // scores
    const scores = (game.players || []).map((p: any) => ({ id: p.id, prestige: p.prestige }));

    // available cards: flatten visible cards from board tiers
    const availableCards = [
      ...(game.board?.availableCards?.tier1 || []),
      ...(game.board?.availableCards?.tier2 || []),
      ...(game.board?.availableCards?.tier3 || [])
    ].map((c: any) => ({ id: c.id, tier: c.tier, prestige: c.prestige, gemBonus: c.gemBonus, cost: c.cost }));

    // Compose the prompt with clear labeled fields. This prompt asks the model to
    // return exactly one JSON object with `cardId` and `rationale` (rationale <= 15 words).
    // The prompt includes labeled sections (bank_token, player_card, opponent_card, nobles, scores).
    // If your game state representation differs, adapt these labeled variables accordingly.


    const prompt = `This is a Splendor game. Please recommend ONE card from the available_cards list for the current player.\n
    Only return a single JSON object and NOTHING ELSE in the following exact form:\n
    { "cardId": "<card id>", "rationale": "<brief English reason, 15 words max>" }\n
     \nHere are labeled game state fields (do not invent other fields):\n
     \n// bank_token\nbank_token = ${JSON.stringify(bank_token)}\n
     // \n// player_card\nplayer_card = ${JSON.stringify(player_card)}\n
     // \n// opponent_card\nopponent_card = ${JSON.stringify(opponents)}\n
     // \n// nobles\nnobles = ${JSON.stringify(nobles)}\n
     // \n// scores\nscores = ${JSON.stringify(scores)}\n
     // \n// available_cards (visible on board)\navailable_cards = ${JSON.stringify(availableCards)}`;
    
    console.log("=== AI Prompt (recommendation) ===");
    console.log(prompt);
    console.log("=== END Prompt ===");

    // Call Ollama with the constructed prompt
    const ollamaResp = await request('http://host.docker.internal:11434/api/generate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'llama3.2:1b', prompt, max_tokens: 200, temperature: 0.2, stream: false })
    });

    const text = await ollamaResp.body.text();
    
    // try to parse the outer Ollama JSON object (model, response, etc.)
    let outer: any = null;
    try {
      outer = JSON.parse(text);
    } catch {
      outer = null;
    }

    // raw: represents the actual model-generated content to parse
    let raw: any = text;
    if (outer && typeof outer === 'object') {
      if (typeof outer.response === 'string') {
        raw = outer.response;
      } else if (typeof outer.text === 'string') {
        raw = outer.text;
      }
    }

    // Sometimes `raw` looks like "\"{ \"cardId\": \"card_1_14\", ... }\"" 
    // If it is wrapped with quotes, attempt to decode once.
    if (
      typeof raw === 'string' &&
      raw.trim().length > 0 &&
      ((raw.trim().startsWith('"') && raw.trim().endsWith('"')) ||
        (raw.trim().startsWith("'") && raw.trim().endsWith("'")))
    ) {
      try {
        raw = JSON.parse(raw);
      } catch {
        // ignore, keep raw as string
      }
    }

    // Attempt to parse { cardId, rationale } directly
    let rec: any = null;
    if (typeof raw === 'string') {
      // Possibly a pure JSON string
      try {
        rec = JSON.parse(raw);
      } catch {
        rec = null;
      }
    } else if (raw && typeof raw === 'object') {
      rec = raw;
    }

    // If we already have cardId, use it directly
    if (rec && rec.cardId) {
      let rationale = String(rec.rationale || '').trim();
      rationale = shortenRationale(rationale);
      return res.json({ cardId: rec.cardId, rationale });
    }

    // Try again: extract the first {...} from the string and parse it
    if (typeof raw === 'string') {
      const match = raw.match(/\{[\s\S]*\}/);
      if (match) {
        try {
          rec = JSON.parse(match[0]);
        } catch {
          rec = null;
        }
      }
    }

    if (rec && rec.cardId) {
      let rationale = String(rec.rationale || '').trim();
      rationale = shortenRationale(rationale);
      return res.json({ cardId: rec.cardId, rationale });
    }

    // Final fallback: try to treat the content as a single line `cardId: rationale`
    const line =
      (typeof raw === 'string'
        ? raw
        : text
      )
        .split('\n')
        .map((l: string) => l.trim())
        .find(Boolean) || '';

    const parts = line.split(':');
    if (parts.length >= 2) {
      const cardId = parts[0].trim().replace(/^"+|"+$/g, '');
      let rationale = parts.slice(1).join(':').trim();
      rationale = shortenRationale(rationale);
      console.log("=== Parsed Recommendation ===", { cardId, rationale });
      return res.json({ cardId, rationale });
    }

    return res.status(502).json({
      error: 'AI did not return a parsable recommendation',
      raw: text,
    });

  } catch (err: any) {
    return res
      .status(502)
      .json({ error: 'Ollama request failed', details: err?.message || String(err) });
  }
});

export default router;

