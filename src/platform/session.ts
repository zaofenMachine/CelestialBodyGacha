import type { GameSaveSnapshot } from '../store/gameStore';

export interface StartupPrompts {
  chooseSave(local: GameSaveSnapshot, host: GameSaveSnapshot): Promise<'local' | 'host'>;
  unavailable(reason: 'read' | 'invalid' | 'handshake'): Promise<'retry' | 'local'>;
}

export interface PlatformSession {
  incomingCode?: string;
  dispose(): void;
}
