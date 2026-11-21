import type { ProviderId } from './types';

/**
 * The learner's choice of answer provider and, for API providers, their own key. Stored only in
 * this browser: for the session, or on this device if they tick "remember". Never sent anywhere
 * except to the provider they chose.
 */
export type AskSettings = {
  provider: ProviderId;
  anthropic: { apiKey: string; model: string };
  openai: { baseUrl: string; apiKey: string; model: string };
  remember: boolean;
};

export const ANTHROPIC_MODELS = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5' },
] as const;

export const DEFAULT_SETTINGS: AskSettings = {
  provider: 'local',
  anthropic: { apiKey: '', model: 'claude-opus-5-5' },
  openai: { baseUrl: 'https://api.openai.com/v1', apiKey: '', model: '' },
  remember: false,
};

const KEY = 'hardware-explorer.ask';

function read(storage: () => Storage): Partial<AskSettings> | null {
  try {
    const raw = storage().getItem(KEY);
    return raw ? (JSON.parse(raw) as Partial<AskSettings>) : null;
  } catch {
    return null; // private window, blocked storage, bad JSON
  }
}

export function loadSettings(): AskSettings {
  const saved = read(() => sessionStorage) ?? read(() => localStorage);
  if (!saved) return DEFAULT_SETTINGS;
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    anthropic: { ...DEFAULT_SETTINGS.anthropic, ...saved.anthropic },
    openai: { ...DEFAULT_SETTINGS.openai, ...saved.openai },
  };
}

export function saveSettings(settings: AskSettings): void {
  const raw = JSON.stringify(settings);
  try {
    sessionStorage.setItem(KEY, raw);
  } catch {
    /* storage unavailable: settings last until the page closes */
  }
  try {
    if (settings.remember) localStorage.setItem(KEY, raw);
    else localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
