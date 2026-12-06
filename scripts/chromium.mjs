import { chromium } from 'playwright-core';

export async function launchChromium() {
  // Hosted Linux runners have no hardware GPU. Use ANGLE's software WebGL2 driver in CI.
  const ci = process.env.CI === 'true' || process.env.CI === '1';
  const options = {
    headless: true,
    args: ci ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [],
  };
  if (process.env.CHROME_PATH) return chromium.launch({ ...options, executablePath: process.env.CHROME_PATH });
  if (ci) return chromium.launch(options);
  try {
    return await chromium.launch(options);
  } catch {
    return chromium.launch({ ...options, channel: 'chrome' });
  }
}
