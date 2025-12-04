import { test, expect } from '@playwright/test';

// Supported by Sonnet 5.4 for debugging and documenting.
// AI Recommendation Card E2E Tests:
// 1. User clicks recommend button and sees AI recommendation
// 2. Multiple open/close overlay
// 3. Shows loading state while fetching recommendation
// 4. Shows "AI sleeping now" when Ollama is unavailable

test.describe('AI Recommendation Card', () => {
  
  test.beforeEach(async ({ page }) => {
    // Mock user authentication
    const mockUser = { id: 'test-player-1', username: 'testuser', email: 'test@example.com' };
    await page.addInitScript((user: any) => {
      localStorage.setItem('splendor_user', JSON.stringify(user));
      localStorage.setItem('currentPlayerId', user.id);
    }, mockUser);

    // Mock game API response - return a valid game state where it's the player's turn
    await page.route('**/api/games/test-game-id', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'test-game-id',
          state: 'IN_PROGRESS',
          currentPlayerIndex: 0,
          players: [
            {
              id: 'test-player-1',
              name: 'testuser',
              tokens: { diamond: 0, sapphire: 0, emerald: 0, ruby: 0, onyx: 0, gold: 0 },
              cards: [],
              reservedCards: [],
              prestige: 0,
              nobles: []
            }
          ],
          board: {
            tokens: { diamond: 7, sapphire: 7, emerald: 7, ruby: 7, onyx: 7, gold: 5 },
            nobles: [],
            availableCards: {
              tier1: [{ id: 'card_1_01', tier: 1, prestige: 0, gemBonus: 'sapphire', cost: { diamond: 1 } }],
              tier2: [],
              tier3: []
            },
            cardDecks: { tier1: 30, tier2: 30, tier3: 30 }
          }
        }),
      });
    });

    // Mock AI API response
    await page.route('**/api/ai/recommendation', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          cardId: 'card_sapphire_tier1',
          rationale: 'This sapphire card gives you the best value.',
        }),
      });
    });

    // Mock Socket.IO connection to prevent websocket errors
    await page.route('**/socket.io/**', async (route) => {
      await route.abort();
    });
  });

  test('1. User clicks recommend button and sees AI recommendation', async ({ page }) => {
    await page.goto('/game/test-game-id');
    await page.waitForLoadState('domcontentloaded');

    // Click recommend button
    const recommendButton = page.getByTestId('ai-recommend-button');
    await expect(recommendButton).toBeVisible({ timeout: 10000 });
    await recommendButton.click();

    // Verify dialog appears
    const dialog = page.getByTestId('ai-recommendation-dialog');
    await expect(dialog).toBeVisible({ timeout: 5000 });
    await expect(dialog.getByText('AI Recommendation')).toBeVisible();

    // Verify recommendation content is displayed
    await expect(page.getByTestId('ai-recommendation-content')).toBeVisible();
    await expect(page.getByTestId('recommendation-rationale')).toContainText('sapphire');
  });

  test('2. Multiple open/close overlay', async ({ page }) => {
    await page.goto('/game/test-game-id');
    await page.waitForLoadState('domcontentloaded');

    const recommendButton = page.getByTestId('ai-recommend-button');
    const dialog = page.getByTestId('ai-recommendation-dialog');

    // First cycle: open and close
    await expect(recommendButton).toBeVisible({ timeout: 10000 });
    await recommendButton.click();
    await expect(dialog).toBeVisible({ timeout: 5000 });
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden({ timeout: 3000 });

    // Second cycle: open and close
    await recommendButton.click();
    await expect(dialog).toBeVisible({ timeout: 5000 });
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden({ timeout: 3000 });

    // Third cycle: open, verify content, and close
    await recommendButton.click();
    await expect(dialog).toBeVisible({ timeout: 5000 });
    await expect(page.getByTestId('recommendation-rationale')).toContainText('sapphire');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden({ timeout: 3000 });

    // Verify button is still enabled
    await expect(recommendButton).toBeEnabled();
  });

  test('3. Shows loading state while fetching recommendation', async ({ page }) => {
    // Override AI API to add delay
    await page.route('**/api/ai/recommendation', async (route) => {
      // Delay response to see loading state
      await new Promise(resolve => setTimeout(resolve, 1500));
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          cardId: 'card_sapphire_tier1',
          rationale: 'This sapphire card gives you the best value.',
        }),
      });
    });

    await page.goto('/game/test-game-id');
    await page.waitForLoadState('domcontentloaded');

    const recommendButton = page.getByTestId('ai-recommend-button');
    await expect(recommendButton).toBeVisible({ timeout: 10000 });
    
    // Click button and immediately check if it's disabled (loading state)
    await recommendButton.click();
    
    // Button should be disabled during loading
    await expect(recommendButton).toBeDisabled({ timeout: 1000 });
    
    // Dialog should open immediately showing loading
    const dialog = page.getByTestId('ai-recommendation-dialog');
    await expect(dialog).toBeVisible({ timeout: 2000 });
    
    // Eventually content should appear after loading
    const content = page.getByTestId('ai-recommendation-content');
    await expect(content).toBeVisible({ timeout: 5000 });
  });

  test('4. Shows "AI sleeping now" when Ollama is unavailable', async ({ page }) => {
    // Override AI API to return unavailable response
    await page.route('**/api/ai/recommendation', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          aiUnavailable: true,
          message: 'The AI service is currently unavailable. Please try again later.',
        }),
      });
    });

    await page.goto('/game/test-game-id');
    await page.waitForLoadState('domcontentloaded');

    const recommendButton = page.getByTestId('ai-recommend-button');
    await expect(recommendButton).toBeVisible({ timeout: 10000 });
    await recommendButton.click();

    // Verify dialog appears
    const dialog = page.getByTestId('ai-recommendation-dialog');
    await expect(dialog).toBeVisible({ timeout: 5000 });

    // Verify "AI sleeping now" message is displayed
    const unavailableMessage = page.getByTestId('ai-unavailable-message');
    await expect(unavailableMessage).toBeVisible();
    await expect(unavailableMessage).toContainText('AI is sleeping now');
    
    // Should also show the message text
    await expect(dialog).toContainText('currently unavailable');
    
    // Close dialog
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden({ timeout: 3000 });
  });
});

