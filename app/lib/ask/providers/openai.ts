/**
 * Answers from any OpenAI-compatible chat API: OpenAI, OpenRouter, or a local server such as Ollama
 * or LM Studio. Streams with server-sent events. The key goes only to the base URL the learner set.
 */
import type { ChatMessage } from '../answer';
import { ProviderError, type AnswerProvider, type GenerateOptions } from './types';

export function openaiProvider(baseUrl: string, apiKey: string, model: string): AnswerProvider {
  return {
    id: 'openai',
    async generate(messages: ChatMessage[], { signal, onText }: GenerateOptions) {
      if (!baseUrl.trim() || !model.trim())
        throw new ProviderError('Set the API address and model name in the answer settings.');
      let res: Response;
      try {
        res = await fetch(`${baseUrl.trim().replace(/\/+$/, '')}/chat/completions`, {
          method: 'POST',
          signal,
          headers: {
            'Content-Type': 'application/json',
            ...(apiKey.trim() ? { Authorization: `Bearer ${apiKey.trim()}` } : {}),
          },
          body: JSON.stringify({ model: model.trim(), messages, stream: true, temperature: 0.2 }),
        });
      } catch (e) {
        if (signal.aborted) return '';
        throw new ProviderError(`Couldn't reach ${baseUrl}: ${(e as Error).message}`);
      }
      if (!res.ok || !res.body) {
        const detail = (await res.text().catch(() => '')).slice(0, 200);
        if (res.status === 401) throw new ProviderError('The API rejected the key.');
        throw new ProviderError(`The API returned ${res.status}${detail ? `: ${detail}` : ''}`);
      }
      return readSse(res.body, onText, signal);
    },
  };
}

/** Collects `data: {...}` lines; each carries choices[0].delta.content. Stops at `data: [DONE]`. */
export async function readSse(
  body: ReadableStream<Uint8Array>,
  onText: (delta: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let text = '';
  for (;;) {
    if (signal?.aborted) {
      await reader.cancel();
      return text;
    }
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const lines = buffer.split('\n');
    buffer = done ? '' : lines.pop()!;
    for (const line of lines) {
      const data = line.trim().startsWith('data:') ? line.trim().slice(5).trim() : null;
      if (!data) continue;
      if (data === '[DONE]') return text;
      try {
        const delta = (JSON.parse(data) as { choices?: { delta?: { content?: string } }[] })
          .choices?.[0]?.delta?.content;
        if (delta) {
          text += delta;
          onText(delta);
        }
      } catch {
        /* keep-alive comments or partial lines: skip */
      }
    }
    if (done) return text;
  }
}
