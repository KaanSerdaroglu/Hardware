import type { ChatMessage } from '../answer';

/**
 * Who writes the answer. Every provider gets the same messages (answer.ts) and every answer goes
 * through the same citation check, so swapping providers never weakens the guarantees.
 */
export type ProviderId = 'local' | 'anthropic' | 'openai' | 'passages';

export type GenerateOptions = {
  signal: AbortSignal;
  /** Called with each new piece of text as it streams in. */
  onText: (delta: string) => void;
  /** Download / start-up progress, 0–1, with a short status line. */
  onProgress?: (fraction: number, status: string) => void;
};

export interface AnswerProvider {
  readonly id: ProviderId;
  /** Streams the answer and resolves with the whole text. Rejects with ProviderError. */
  generate(messages: ChatMessage[], options: GenerateOptions): Promise<string>;
}

/** An error worth showing to the learner as it is (bad key, rate limit, no WebGPU…). */
export class ProviderError extends Error {}
