import type { PlatformSession, StartupPrompts } from './session';
export { platformConfig } from './web/config';
export { copyWebText as copyTextReliable } from './clipboard';

export async function initializePlatform(_prompts: StartupPrompts): Promise<PlatformSession> {
  return { dispose() {} };
}
export const useHeyboxReady = () => false;
export const isHeyboxReady = () => false;
export async function shareCardToHeybox(_options: { title: string; desc: string; shareCode: string }) { return false; }
export async function screenshotElementToHeybox(_canvas: HTMLCanvasElement) { return false; }
