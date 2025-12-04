import express from 'express';
import { request as undiciRequest } from 'undici'; // renamed import to undiciRequest

/**
 * Helper: shorten rationale to at most `maxWords` words.
 */
function shortenRationale(text: string, maxWords = 15): string {
  if (!text) return '';
  const words = text.trim().split(/\s+/);
  if (words.length <= maxWords) return text.trim();
  return words.slice(0, maxWords).join(' ') + '…';
}

// Factory function that allows injecting the HTTP request implementation.
export function createAIRoutes(requestFn = undiciRequest) {
  const router = express.Router(); // router is now created inside the factory

  // ---------------------------------------------------------------------
  // POST /api/ai/generate
  // Simple text generation proxy used for connectivity tests / misc tools.
  // ---------------------------------------------------------------------
  router.post('/generate', async (req, res) => {
    const { prompt } = req.body;
    if (!prompt || typeof prompt !== 'string') {
      return res
        .status(400)
        .json({ error: 'prompt is required and must be a string' });
    }

    try {
      console.log(
        '[AI] /generate prompt:',
        prompt.substring(0, 80) + (prompt.length > 80 ? '…' : ''),
      );

      // use injected requestFn instead of importing request directly
      const ollamaResp = await requestFn(
        'http://host.docker.internal:11434/api/generate',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            model: 'llama3.2:1b',
            prompt,
            max_tokens: 200,
            temperature: 0.2,
            stream: false,
          }),
        },
      );

      const text = await (ollamaResp as any).body.text();

      let content: string = text;
      try {
        const json = JSON.parse(text);
        if (typeof json === 'string') content = json;
        else if (json.text) content = json.text;
        else if (json.response)
          content =
            typeof json.response === 'string'
              ? json.response
              : JSON.stringify(json.response);
        else content = JSON.stringify(json);
      } catch {
        // keep raw text
      }

      return res.json({ text: content.trim() });
    } catch (err: any) {
      console.error('[AI] /generate error:', err);
      return res
        .status(502)
        .json({ error: 'Ollama request failed', details: err?.message });
    }
  });

  // ---------------------------------------------------------------------
  // POST /api/ai/recommendation
  // Body: { game: <full game dto>, playerId: string }
  // Returns: { cardId: string, rationale: string }
  // ---------------------------------------------------------------------
  router.post('/recommendation', async (req, res) => {
    const { game, playerId } = req.body;
    if (!game || !playerId) {
      return res
        .status(400)
        .json({ error: 'Missing game or playerId in request body' });
    }

    try {
      // Build small, labeled slices of game state for the prompt.
      const bank_token = game.board?.tokens || {};

      const myPlayer =
        (game.players || []).find((p: any) => p.id === playerId) || {};

      const player_card = {
        tokens: myPlayer.tokens || {},
        cards: (myPlayer.cards || []).map((c: any) => ({
          id: c.id,
          tier: c.tier,
          prestige: c.prestige,
          gemBonus: c.gemBonus,
          cost: c.cost,
        })),
        reserved: (myPlayer.reservedCards || []).map((c: any) => ({
          id: c.id,
          tier: c.tier,
          prestige: c.prestige,
          gemBonus: c.gemBonus,
          cost: c.cost,
        })),
        prestige: myPlayer.prestige || 0,
      };

      const opponents = (game.players || [])
        .filter((p: any) => p.id !== playerId)
        .map((op: any) => ({
          id: op.id,
          tokens: op.tokens || {},
          cards: (op.cards || []).map((c: any) => ({
            id: c.id,
            tier: c.tier,
            prestige: c.prestige,
            gemBonus: c.gemBonus,
          })),
          prestige: op.prestige || 0,
        }));

      const nobles = (game.board?.nobles || []).map((n: any) => ({
        id: n.id,
        requirements: n.requirements,
        prestige: n.prestige,
      }));

      const scores = (game.players || []).map((p: any) => ({
        id: p.id,
        prestige: p.prestige,
      }));

      // Visible cards on board
      const availableCards = [
        ...(game.board?.availableCards?.tier1 || []),
        ...(game.board?.availableCards?.tier2 || []),
        ...(game.board?.availableCards?.tier3 || []),
      ].map((c: any) => ({
        id: c.id,
        tier: c.tier,
        prestige: c.prestige,
        gemBonus: c.gemBonus,
        cost: c.cost,
      }));

      // collect all "legal" card ids (board + player cards + reserved) for legality checks
      const legalCardIds: string[] = [
        ...availableCards,
        ...(myPlayer.cards || []),
        ...(myPlayer.reservedCards || []),
      ]
        .filter((c: any) => c && c.id)
        .map((c: any) => c.id);

      const prompt =
        `This is a Splendor game. Please recommend ONE card for the current player.\n` +
        `Only return a single JSON object and NOTHING ELSE in the following exact form:\n` +
        `{ "cardId": "<card id>", "rationale": "<brief English reason, 15 words max>" }\n\n` +
        `Here are labeled game state fields (do not invent other fields):\n\n` +
        `// bank_token\nbank_token = ${JSON.stringify(bank_token)}\n\n` +
        `// player_card\nplayer_card = ${JSON.stringify(player_card)}\n\n` +
        `// opponent_card\nopponent_card = ${JSON.stringify(opponents)}\n\n` +
        `// nobles\nnobles = ${JSON.stringify(nobles)}\n\n` +
        `// scores\nscores = ${JSON.stringify(scores)}\n\n` +
        `// available_cards (visible on board)\navailable_cards = ${JSON.stringify(
          availableCards,
        )}\n\n` +
        `Answer now.`;

      console.log('[AI] /recommendation prompt preview:\n', prompt);

      // use injected requestFn here
      const ollamaResp = await requestFn(
        'http://host.docker.internal:11434/api/generate',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            model: 'llama3.2:1b',
            prompt,
            max_tokens: 200,
            temperature: 0.2,
            stream: false,
          }),
        },
      );

      const text = await (ollamaResp as any).body.text();
      console.log('[AI] /recommendation raw response:', text.slice(0, 400), '…');

      // 1) handle the simplest case where the model directly
      // returns { cardId, rationale } as JSON (no outer wrapper).
      // ------------------------------------------------------------------
      try {
        const direct = JSON.parse(text);
        if (direct && typeof direct === 'object' && 'cardId' in direct) {
          const rationale = shortenRationale(
            String((direct as any).rationale || ''),
          );
          let cardId = (direct as any).cardId;

          // legality guard using legalCardIds
          if (legalCardIds.length > 0 && !legalCardIds.includes(cardId)) {
            cardId = legalCardIds[0];
          }
          return res.json({ cardId, rationale });
        }
      } catch {
        // not a direct JSON object; fall through
      }

      // ------------------------------------------------------------------
      // Existing but cleaned up: parse outer Ollama JSON wrapper.
      // ------------------------------------------------------------------
      let outer: any = null;
      try {
        outer = JSON.parse(text);
      } catch {
        outer = null;
      }

      // raw: the actual model-generated content to parse
      let raw: any = text;
      if (outer && typeof outer === 'object') {
        if (typeof outer.response === 'string') {
          // Try to parse nested JSON inside `outer.response`, e.g. "{ \"cardId\": \"...\" }"
          try {
            const inner = JSON.parse(outer.response);
            if (inner && typeof inner === 'object' && 'cardId' in inner) {
              let cardId = (inner as any).cardId;
              const rationale = shortenRationale(
                String((inner as any).rationale || ''),
              );

              // keep legality guard
              if (legalCardIds.length > 0 && !legalCardIds.includes(cardId)) {
                cardId = legalCardIds[0];
              }

              return res.json({ cardId, rationale });
            }
          } catch {
            // if parsing inner fails, fall through and treat outer.response as raw string
          }

          // If we did not return above, still use response as raw for later fallbacks
          raw = outer.response;
        } else if (typeof outer.text === 'string') {
          raw = outer.text;
        }
      }

      // handle escaped JSON string like "\"{ \"cardId\": \"...\" }\""
      if (
        typeof raw === 'string' &&
        raw.trim().length > 0 &&
        ((raw.trim().startsWith('"') && raw.trim().endsWith('"')) ||
          (raw.trim().startsWith("'") && raw.trim().endsWith("'")))
      ) {
        try {
          raw = JSON.parse(raw);
        } catch {
          // keep as string
        }
      }

      // Try to parse { cardId, rationale } from raw.
      let rec: any = null;
      if (typeof raw === 'string') {
        try {
          rec = JSON.parse(raw);
        } catch {
          rec = null;
        }
      } else if (raw && typeof raw === 'object') {
        rec = raw;
      }

      if (rec && rec.cardId) {
        const rationale = shortenRationale(String(rec.rationale || ''));
        let cardId = rec.cardId;

        // legality guard using legalCardIds
        if (legalCardIds.length > 0 && !legalCardIds.includes(cardId)) {
          cardId = legalCardIds[0];
        }
        return res.json({ cardId, rationale });
      }

      // ------------------------------------------------------------------
      // Fallback: search for first {...} JSON object in the raw string.
      // ------------------------------------------------------------------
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
        const rationale = shortenRationale(String(rec.rationale || ''));
        let cardId = rec.cardId;

        // legality guard using legalCardIds
        if (legalCardIds.length > 0 && !legalCardIds.includes(cardId)) {
          cardId = legalCardIds[0];
        }
        return res.json({ cardId, rationale });
      }

      // ------------------------------------------------------------------
      // Final fallback: treat first non-empty line as "cardId: rationale".
      // Guard against accidentally treating JSON as this format.
      // ------------------------------------------------------------------
      const line =
        (typeof raw === 'string' ? raw : text)
          .split('\n')
          .map((l: string) => l.trim())
          .find(Boolean) || '';

      // if the line looks like JSON, do not treat it as "cardId: rationale".
      if (line.startsWith('{')) {
        console.warn('[AI] Malformed response from AI');
        return res.json({
          aiUnavailable: true,
          message: 'AI returned an invalid response. Please try again.',
        });
      }

      const parts = line.split(':');
      if (parts.length >= 2) {
        let cardId = parts[0].trim().replace(/^"+|"+$/g, '');
        const rationale = shortenRationale(parts.slice(1).join(':').trim());

        // legality guard using legalCardIds
        if (legalCardIds.length > 0 && !legalCardIds.includes(cardId)) {
          cardId = legalCardIds[0];
        }

        console.log('=== Parsed Recommendation (fallback) ===', {
          cardId,
          rationale,
        });
        return res.json({ cardId, rationale });
      }

      // Nothing worked: AI is not providing useful response
      console.warn('[AI] Could not parse recommendation from AI');
      return res.json({
        aiUnavailable: true,
        message: 'AI returned an invalid response. Please try again.',
      });
    } catch (err: any) {
      console.error('[AI] /recommendation error:', err);
      // AI service is unavailable - inform the frontend
      return res.json({
        aiUnavailable: true,
        message: 'AI is sleeping now. Please try again later.',
      });
    }
  });

  return router; // router is returned from the factory
}

// Default router used by the real server (uses real undiciRequest)
const defaultRouter = createAIRoutes();
export default defaultRouter;