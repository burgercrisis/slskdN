import { NODES, shouldLaunchNodes } from './env';
import { MultiPeerHarness } from './harness/MultiPeerHarness';
import { login, waitForHealth } from './helpers';
import { T } from './selectors';
import { expect, test } from '@playwright/test';

const CUSTOM_THEME_KEY = 'slskdn-custom-theme';

test.describe('custom theme', () => {
  let harness: MultiPeerHarness | null = null;

  test.beforeAll(async () => {
    if (shouldLaunchNodes()) {
      harness = new MultiPeerHarness();
      await harness.startNode('A', 'test-data/slskdn-test-fixtures/music', {
        noConnect: process.env.SLSKDN_TEST_NO_CONNECT === 'true',
      });
    }
  });

  test.afterAll(async () => {
    if (harness) {
      await harness.stopAll();
    }
  });

  test('create_save_reload_theme_persists', async ({ page, request }) => {
    const nodeA = harness ? harness.getNode('A').nodeCfg : NODES.A;
    await waitForHealth(request, nodeA.baseUrl);
    await login(page, nodeA);

    // Open the theme menu and launch the designer.
    await page.getByTestId(T.themeMenu).click();
    await page.getByTestId(T.themeCustomEntry).click();

    const designer = page.getByTestId(T.themeDesignerModal);
    await expect(designer).toBeVisible({ timeout: 5_000 });

    // Adjust the spread and confirm the contrast report passes.
    const angle = page.getByTestId(T.themeDesignerAngle);
    await angle.focus();
    await angle.press('ArrowRight');
    await expect(page.getByTestId(T.themeDesignerContrastSummary)).toContainText(
      'pass WCAG AA',
    );

    // Save persists the config and applies the theme.
    await page.getByTestId(T.themeDesignerSave).click();
    await expect(designer).not.toBeVisible({ timeout: 5_000 });

    const stored = await page.evaluate(
      (key) => window.localStorage.getItem(key),
      CUSTOM_THEME_KEY,
    );
    expect(stored).toBeTruthy();

    // Reload and confirm the custom theme is still applied.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).toHaveAttribute('data-slskdn-palette', 'custom', {
      timeout: 5_000,
    });

    // Reset the palette and confirm the custom props are cleared.
    await page.getByTestId(T.themeMenu).click();
    await page.getByTitle('Restore the default colors for the dark theme.').click();
    await expect(page.locator('html')).not.toHaveAttribute('data-slskdn-palette', 'custom', {
      timeout: 5_000,
    });
  });
});