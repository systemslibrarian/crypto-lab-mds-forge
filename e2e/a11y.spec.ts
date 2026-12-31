import { expect, test } from '@playwright/test';
import {
  boot,
  driveAllStates,
  expectBaselineNotStale,
  NARROW,
  reportCollected,
  watchPageErrors,
} from './gate';

/**
 * WCAG A/AA regression gate.
 *
 * The lab is driven along everything it teaches: one byte through two layers,
 * a refused byte; the exact branch number, the short search that overstates
 * it, the brute-force cross-check and a retired result; all 69 submatrices
 * for an MDS, a non-MDS, a singular and the zero matrix; the grid editor and
 * its refusals; the wide-trail bounds, the attack with each S-box and the
 * negative-claim fixture; the cost tables; the Python Challenge;
 * three hover states and two focus rings. Every state is scanned at desktop
 * and phone width. See `gate.ts` for why nothing is injected, nothing is
 * revealed from script, and `violations` is not the whole oracle.
 */

for (const theme of ['dark', 'light'] as const) {
  test(`no WCAG A/AA violations in ${theme} theme`, async ({ page }) => {
    test.setTimeout(1_800_000);
    const errors = watchPageErrors(page);
    await boot(page, 'dark');
    if (theme === 'light') await page.locator('html').evaluate((node) => node.setAttribute('data-theme', 'light'));
    await driveAllStates(page, theme);
    expect(errors, errors.join('\n')).toEqual([]);
    expectBaselineNotStale();
    reportCollected();
  });

  test(`no WCAG A/AA violations in ${theme} theme at 380px`, async ({ page }) => {
    test.setTimeout(1_800_000);
    const errors = watchPageErrors(page);
    await page.setViewportSize(NARROW);
    await boot(page, 'dark');
    if (theme === 'light') await page.locator('html').evaluate((node) => node.setAttribute('data-theme', 'light'));
    await driveAllStates(page, `${theme} @380px`);
    expect(errors, errors.join('\n')).toEqual([]);
    expectBaselineNotStale();
    reportCollected();
  });
}
