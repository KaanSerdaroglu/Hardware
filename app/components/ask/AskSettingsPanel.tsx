import { LOCAL_MODEL } from '../../lib/ask/providers/local';
import { ANTHROPIC_MODELS, type AskSettings } from '../../lib/ask/providers/settings';
import type { ProviderId } from '../../lib/ask/providers/types';

type Props = { settings: AskSettings; onChange: (next: AskSettings) => void };

const OPTIONS: { id: ProviderId; label: string; detail: string }[] = [
  {
    id: 'local',
    label: 'In this browser',
    detail: `${LOCAL_MODEL.split('-q4')[0]}, free and private. About 1 GB downloads the first time; needs WebGPU.`,
  },
  { id: 'anthropic', label: 'Claude', detail: 'With your own Anthropic API key.' },
  {
    id: 'openai',
    label: 'OpenAI-compatible API',
    detail: 'OpenAI, OpenRouter, or a local server such as Ollama or LM Studio.',
  },
  {
    id: 'passages',
    label: 'Passages only',
    detail: 'No AI answer; show the most relevant passages.',
  },
];

const PROVIDER_LABEL = Object.fromEntries(OPTIONS.map((o) => [o.id, o.label]));

export function AskSettingsPanel({ settings: s, onChange }: Props) {
  const set = (patch: Partial<AskSettings>) => onChange({ ...s, ...patch });
  return (
    <details className="ask-settings">
      <summary>
        Answers by: <strong>{PROVIDER_LABEL[s.provider]}</strong>
      </summary>
      <fieldset>
        <legend className="visually-hidden">Who writes the answer</legend>
        {OPTIONS.map((o) => (
          <label key={o.id} className="ask-option">
            <input
              type="radio"
              name="ask-provider"
              value={o.id}
              checked={s.provider === o.id}
              onChange={() => set({ provider: o.id })}
            />
            <span>
              {o.label}
              <span className="muted"> {o.detail}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {s.provider === 'anthropic' && (
        <div className="ask-fields">
          <label>
            API key
            <input
              type="password"
              autoComplete="off"
              value={s.anthropic.apiKey}
              onChange={(e) => set({ anthropic: { ...s.anthropic, apiKey: e.target.value } })}
            />
          </label>
          <label>
            Model
            <select
              value={s.anthropic.model}
              onChange={(e) => set({ anthropic: { ...s.anthropic, model: e.target.value } })}
            >
              {ANTHROPIC_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {s.provider === 'openai' && (
        <div className="ask-fields">
          <label>
            API address
            <input
              type="url"
              value={s.openai.baseUrl}
              onChange={(e) => set({ openai: { ...s.openai, baseUrl: e.target.value } })}
            />
          </label>
          <label>
            API key <span className="muted">(not needed for a local server)</span>
            <input
              type="password"
              autoComplete="off"
              value={s.openai.apiKey}
              onChange={(e) => set({ openai: { ...s.openai, apiKey: e.target.value } })}
            />
          </label>
          <label>
            Model
            <input
              value={s.openai.model}
              placeholder="for example gpt-5-mini or llama3.2"
              onChange={(e) => set({ openai: { ...s.openai, model: e.target.value } })}
            />
          </label>
        </div>
      )}

      {(s.provider === 'anthropic' || s.provider === 'openai') && (
        <>
          <label className="ask-option">
            <input
              type="checkbox"
              checked={s.remember}
              onChange={(e) => set({ remember: e.target.checked })}
            />
            <span>Remember on this device</span>
          </label>
          <p className="ask-privacy muted">
            Your question and the five passages are sent to the provider you chose, straight from
            this browser. The key stays in this browser
            {s.remember ? ' until you untick the box' : ' until you close the tab'}. Use a key with
            a spending limit.
          </p>
        </>
      )}
    </details>
  );
}
