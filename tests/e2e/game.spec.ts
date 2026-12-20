import { test, expect, type Page } from '@playwright/test';

/** Low graphics + 1-round matches keep software-rendered CI runs fast. */
async function boot(page: Page, extra: Record<string, unknown> = {}) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript((s) => localStorage.setItem('rr.settings.v1', JSON.stringify(s)), {
    graphics: 'low', bloom: false, announcerVoice: false, roundsToWin: 1, ...extra,
  });
  await page.goto('/');
  await expect(page.getByTestId('title')).toBeVisible({ timeout: 120_000 });
  return errors;
}

async function press(page: Page, key: string, settle = 900) {
  await page.keyboard.press(key);
  await page.waitForTimeout(settle);
}

/** Press a key until a screen appears. Under the software renderer a frame can take long enough that a single short tap on a freshly opened menu is occasionally missed. */
async function pressUntil(page: Page, key: string, testId: string, tries = 3) {
  for (let i = 0; i < tries; i++) {
    await page.keyboard.press(key);
    if (await page.getByTestId(testId).isVisible({ timeout: 0 }).catch(() => false)) return;
    try {
      await page.getByTestId(testId).waitFor({ state: 'visible', timeout: 8000 });
      return;
    } catch {
      /* retry */
    }
  }
  await expect(page.getByTestId(testId)).toBeVisible();
}

async function startCpuMatch(page: Page) {
  await press(page, 'Enter'); // title -> menu
  await expect(page.getByTestId('main-menu')).toBeVisible();
  await pressUntil(page, 'Enter', 'character-select'); // Play Now
  await press(page, 'Enter', 1500); // P1 = Moon Phantom
  await pressUntil(page, 'Enter', 'match-options'); // CPU = Gravity X
  await press(page, 'Enter'); // jump to FIGHT
  await press(page, 'Enter'); // FIGHT
  await expect(page.getByTestId('hud')).toBeVisible({ timeout: 30_000 });
}

const sim = (page: Page) =>
  page.evaluate(() => {
    const s = (window as any).__rr.session?.sim;
    return s ? { phase: s.phase, round: s.round, fighters: s.fighters.map((f: any) => ({ x: f.x, health: f.health, state: f.state })) } : null;
  });

test('loads, shows the title and main menu without errors', async ({ page }) => {
  const errors = await boot(page);
  await press(page, 'Enter');
  await expect(page.getByTestId('main-menu')).toBeVisible();
  await expect(page.getByTestId('menu-play-now')).toBeVisible();
  await expect(page.getByTestId('menu-online-multiplayer')).toContainText('COMING SOON');
  await expect(page.getByTestId('menu-story-mode')).toContainText('COMING SOON');
  const backend = await page.evaluate(() => (window as any).__rr.renderer.backend);
  expect(['WebGPU', 'WebGL2', 'WebGL1']).toContain(backend);
  expect(errors).toEqual([]);
});

test('character select -> match -> keyboard input -> KO -> results -> rematch', async ({ page }) => {
  // Software rendering runs the 3D fighters at a few frames per second, and the K.O. slow-motion plus the
  // Final Judgment offer window are counted in frames, so this test needs more time than the default.
  test.setTimeout(420_000);
  // Match flow only (the realistic bodies are covered by the arena and fighter-change tests).
  const errors = await boot(page, { realisticModels: false });
  await startCpuMatch(page);
  await expect.poll(async () => (await sim(page))?.phase, { timeout: 60_000 }).toBe('fight');

  // Walk forward with D: P1 must move right.
  const before = (await sim(page))!.fighters[0].x;
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(2500);
  await page.keyboard.up('KeyD');
  const after = (await sim(page))!.fighters[0].x;
  expect(after).toBeGreaterThan(before);

  // Pause and resume.
  await press(page, 'Escape');
  await expect(page.getByTestId('pause-menu')).toBeVisible();
  await press(page, 'Escape');
  await expect(page.getByTestId('pause-menu')).toBeHidden();

  // Finish the round quickly: drop CPU health, then land hits until KO.
  await page.evaluate(() => {
    const s = (window as any).__rr.session.sim;
    s.fighters[1].health = 1;
    s.fighters[0].x = s.fighters[1].x - 0.9;
  });
  await expect
    .poll(
      async () => {
        await page.keyboard.press('KeyJ');
        return (await sim(page))?.phase;
      },
      { timeout: 90_000, intervals: [400] },
    )
    .not.toBe('fight');
  await expect(page.getByTestId('results')).toBeVisible({ timeout: 200_000 });
  await expect(page.getByTestId('results-title')).toHaveText('YOU WIN');

  // Rematch resets the simulation without leaving the battle.
  await page.getByTestId('results-rematch').click();
  await expect(page.getByTestId('results')).toBeHidden();
  const s = await sim(page);
  expect(s!.fighters[1].health).toBeGreaterThan(1);
  expect(['intro', 'fight']).toContain(s!.phase);
  expect(errors).toEqual([]);
});

test('settings persist to local storage', async ({ page }) => {
  await boot(page);
  await press(page, 'Enter');
  await page.getByTestId('menu-settings').click();
  await expect(page.getByTestId('settings')).toBeVisible();
  await page.getByTestId('gfx-medium').click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('rr.settings.v1') || '{}').graphics);
  expect(saved).toBe('medium');
  await page.getByTestId('settings-back').click();
  await expect(page.getByTestId('main-menu')).toBeVisible();
});

test('training mode shows the training tools', async ({ page }) => {
  const errors = await boot(page);
  await press(page, 'Enter');
  await page.getByTestId('menu-training-mode').click();
  await expect(page.getByTestId('character-select')).toBeVisible();
  await press(page, 'Enter', 1500); // P1
  await press(page, 'Enter', 1500); // dummy
  await expect(page.getByTestId('match-options')).toBeVisible();
  await press(page, 'Enter'); // jump to FIGHT
  await press(page, 'Enter'); // FIGHT
  await expect(page.getByTestId('training-panel')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('timer')).toHaveText('∞');
  expect(errors).toEqual([]);
});

test('buttons can be remapped, conflicts swap, and bindings save', async ({ page }) => {
  const errors = await boot(page);
  await press(page, 'Enter');
  await page.getByTestId('menu-settings').click();
  await page.getByRole('button', { name: 'CONTROLS', exact: true }).click();
  const lp = page.getByTestId('bind-p1-LP');
  await expect(lp).toHaveText('J');
  await lp.click();
  await expect(lp).toHaveText(/PRESS A KEY/);
  await page.keyboard.press('KeyK'); // already Heavy Punch: swaps
  await expect(lp).toHaveText('K');
  await expect(page.getByTestId('bind-p1-HP')).toHaveText('J');
  await expect(page.getByTestId('remap-msg')).toContainText('Heavy Punch took its old key');
  // still on the Controls tab: the captured key did not navigate the menu
  await expect(page.getByTestId('controls')).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('rr.settings.v1') || '{}').controls.keys[0].LP);
  expect(saved).toEqual(['KeyK']);
  expect(await page.evaluate(() => (window as unknown as { __rr: { input: { keyBindings: Record<string, string[]>[] } } }).__rr.input.keyBindings[0].LP)).toEqual(['KeyK']);
  // Escape cancels a pending capture without leaving Settings
  await page.getByTestId('bind-p1-LK').click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('bind-p1-LK')).toHaveText('L');
  await expect(page.getByTestId('settings')).toBeVisible();
  await page.getByTestId('bind-reset').click();
  await expect(lp).toHaveText('J');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('rr.settings.v1') || '{}').controls)).toBeNull();
  expect(errors).toEqual([]);
});

test('The Recording Studio can be picked and a match starts there', async ({ page }) => {
  const errors = await boot(page);
  await press(page, 'Enter');
  await expect(page.getByTestId('main-menu')).toBeVisible();
  await pressUntil(page, 'Enter', 'character-select'); // Play Now
  await page.waitForTimeout(1500);
  await press(page, 'Enter', 1500); // P1
  await press(page, 'Enter', 1500); // CPU
  await expect(page.getByTestId('match-options')).toBeVisible();
  await press(page, 'ArrowDown'); // difficulty -> arena
  await press(page, 'ArrowLeft'); // Random Arena (default) -> The Recording Studio
  await expect(page.getByTestId('match-options')).toContainText('The Recording Studio');
  await expect(page.getByTestId('match-options')).not.toContainText('COMING SOON');
  await press(page, 'Enter'); // jump to FIGHT
  await press(page, 'Enter'); // FIGHT
  await expect(page.getByTestId('hud')).toBeVisible({ timeout: 90_000 });
  expect(await page.evaluate(() => (window as any).__rr.renderer.arena.id)).toBe('studio');
  expect(errors).toEqual([]);
});

test('a picked fighter can be changed before the fight (button, tap and Esc)', async ({ page }) => {
  const errors = await boot(page);
  await press(page, 'Enter');
  await expect(page.getByTestId('main-menu')).toBeVisible();
  await pressUntil(page, 'Enter', 'character-select'); // Play Now
  await page.waitForTimeout(1500);
  await press(page, 'Enter', 1500); // P1
  await press(page, 'Enter', 1500); // CPU
  await expect(page.getByTestId('match-options')).toBeVisible();
  const p1Name = page.locator('.side-panel.left .side-name');
  const before = await p1Name.textContent();
  // change Player 1 with the on-screen button, then tap a different fighter
  await page.getByTestId('change-p1').click();
  await expect(page.getByTestId('match-options')).toBeHidden();
  await page.getByTestId('tile-miss-voltage').click();
  await expect(p1Name).toHaveText('MISS VOLTAGE');
  expect(before).not.toBe('MISS VOLTAGE');
  await page.getByTestId('tile-titan-soul').click(); // CPU
  await expect(page.getByTestId('match-options')).toBeVisible();
  await expect(page.locator('.side-panel.right .side-name')).toHaveText('TITAN SOUL');
  // Esc goes back to the CPU pick, keeping Player 1
  await press(page, 'Escape');
  await expect(page.getByTestId('match-options')).toBeHidden();
  await page.getByTestId('tile-shadow-angel').click();
  await expect(page.locator('.side-panel.right .side-name')).toHaveText('SHADOW ANGEL');
  await expect(p1Name).toHaveText('MISS VOLTAGE');
  expect(errors).toEqual([]);
});

test('Final Judgment screen: collection, practice command and cinematic preview with banner', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = await boot(page);
  await press(page, 'Enter');
  await page.getByTestId('menu-final-judgment').click();
  await expect(page.getByTestId('finisher-collection')).toBeVisible();
  await expect(page.getByTestId('fn-completion')).toContainText('%');
  await page.getByTestId('fn-tab-practice').click();
  await page.getByTestId('fn-pick-moon-phantom').click();
  await expect(page.getByTestId('fn-practice-command')).toHaveText('← ↓ SUPER');
  await page.getByTestId('fn-preview').click();
  await expect(page.getByTestId('hud')).toBeVisible({ timeout: 90_000 });
  await expect.poll(async () => page.evaluate(() => (window as any).__rr.session?.finale?.script?.name), { timeout: 60_000 }).toBe('The Last Eclipse');
  await expect(page.getByTestId('final-note-banner')).toContainText('THE LAST ECLIPSE', { timeout: 120_000, ignoreCase: true });
  expect(errors).toEqual([]);
});

test('Arcade: pick a fighter, see the ladder, win fight 1 and move up to fight 2', async ({ page }) => {
  test.setTimeout(420_000);
  // Ladder flow only: the stylised bodies keep two Meshy models from crawling the software-rendered test browser.
  const errors = await boot(page, { finalNoteWindow: 5, realisticModels: false });
  await press(page, 'Enter');
  await page.getByTestId('menu-arcade-mode').click();
  await expect(page.getByTestId('character-select')).toBeVisible();
  await page.getByTestId('tile-moon-phantom').click();
  await expect(page.getByTestId('match-options')).toBeVisible();
  await page.getByTestId('fight-button').click();
  await expect(page.getByTestId('arcade-ladder')).toBeVisible();
  await expect(page.getByTestId('arcade-rung-0')).toHaveClass(/current/);
  await expect(page.getByTestId('arcade-rung-6')).toContainText('???');
  await page.getByTestId('arcade-fight').click();
  await expect(page.getByTestId('hud')).toBeVisible({ timeout: 90_000 });
  await expect.poll(async () => (await sim(page))?.phase, { timeout: 60_000 }).toBe('fight');
  await page.evaluate(() => {
    const s = (window as any).__rr.session.sim;
    s.fighters[1].health = 1;
    s.fighters[0].x = s.fighters[1].x - 0.9;
  });
  await expect
    .poll(
      async () => {
        await page.keyboard.press('KeyJ');
        return (await sim(page))?.phase;
      },
      { timeout: 90_000, intervals: [400] },
    )
    .not.toBe('fight');
  await expect(page.getByTestId('results')).toBeVisible({ timeout: 200_000 });
  await expect(page.getByTestId('results-arcade')).toContainText('FIGHT 1 OF 7');
  await page.getByTestId('results-next-fight').click();
  await expect(page.getByTestId('arcade-ladder')).toBeVisible();
  await expect(page.getByTestId('arcade-rung-0')).toHaveClass(/beaten/);
  await expect(page.getByTestId('arcade-rung-1')).toHaveClass(/current/);
  const wins = await page.evaluate(() => JSON.parse(localStorage.getItem('rr.progress.v1') || '{}').arcade?.['moon-phantom']?.wins);
  expect(wins).toBe(1);
  expect(errors).toEqual([]);
});
