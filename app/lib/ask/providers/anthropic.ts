/**
 * Answers from Claude with the learner's own API key, through Anthropic's official SDK. The site has
 * no server, so the browser calls the API directly (the SDK's dangerouslyAllowBrowser opt-in); the
 * key goes only to api.anthropic.com. Loaded only when a learner picks Claude.
 */
import type { ChatMessage } from '../answer';
import { ProviderError, type AnswerProvider, type GenerateOptions } from './types';

/** Models that support server-side fallback when a request is declined. */
const FALLBACK_MODELS = new Set(['claude-opus-5-5', 'claude-sonnet-5-5']);

export function anthropicProvider(apiKey: string, model: string): AnswerProvider {
  return {
    id: 'anthropic',
    async generate(messages: ChatMessage[], { signal, onText }: GenerateOptions) {
      if (!apiKey.trim())
        throw new ProviderError('Add your Claude API key in the answer settings.');
      const { default: Anthropic } = await import('@anthropic-ai/sdk');
      const client = new Anthropic({ apiKey: apiKey.trim(), dangerouslyAllowBrowser: true });
      const system = messages.find((m) => m.role === 'system')?.content;
      const user = messages
        .filter((m) => m.role === 'user')
        .map((m) => m.content)
        .join('\n\n');
      let text = '';
      try {
        const stream = client.beta.messages.stream(
          {
            model,
            max_tokens: 16000,
            system,
            messages: [{ role: 'user', content: user }],
            // Short, grounded answers: medium effort, set explicitly.
            output_config: { effort: 'medium' },
            ...(FALLBACK_MODELS.has(model)
              ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }
              : {}),
          },
          { signal },
        );
        for await (const event of stream) {
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
            text += event.delta.text;
            onText(event.delta.text);
          }
        }
        const final = await stream.finalMessage();
        if (final.stop_reason === 'refusal')
          throw new ProviderError('Claude declined to answer this question.');
      } catch (e) {
        if (e instanceof ProviderError) throw e;
        if (signal.aborted) return text;
        if (e instanceof Anthropic.AuthenticationError)
          throw new ProviderError('Claude rejected the API key. Check it in the answer settings.');
        if (e instanceof Anthropic.PermissionDeniedError)
          throw new ProviderError("This API key isn't allowed to use that model.");
        if (e instanceof Anthropic.NotFoundError)
          throw new ProviderError(`Claude doesn't recognise the model "${model}".`);
        if (e instanceof Anthropic.RateLimitError)
          throw new ProviderError('Claude is rate-limiting this key. Try again in a minute.');
        if (e instanceof Anthropic.APIConnectionError)
          throw new ProviderError("Couldn't reach Claude. Check your connection.");
        if (e instanceof Anthropic.APIError)
          throw new ProviderError(
            `Claude returned an error (${e.status ?? 'unknown'}): ${e.message}`,
          );
        throw e;
      }
      return text;
    },
  };
}
