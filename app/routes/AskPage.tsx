import { lazy, Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { buildMessages, checkAnswer, type CheckedAnswer } from '../lib/ask/answer';
import { anthropicProvider } from '../lib/ask/providers/anthropic';
import { hasWebGpu, localProvider } from '../lib/ask/providers/local';
import { openaiProvider } from '../lib/ask/providers/openai';
import { loadSettings, saveSettings, type AskSettings } from '../lib/ask/providers/settings';
import { ProviderError, type AnswerProvider } from '../lib/ask/providers/types';
import { IndexMissingError, loadEngine } from '../lib/ask/runtime';
import { paragraphsOf, piecesOf, keepUnits } from '../lib/citations';
import { externalUrl, getDatasheet, isHosted } from '../lib/datasheets';
import type { AskPassage, Citation } from '../schemas';
import { AskSettingsPanel } from '../components/ask/AskSettingsPanel';

const DatasheetViewer = lazy(() => import('../components/datasheet/DatasheetViewer'));

const EXAMPLES = [
  'Why does the Uno need a second chip for USB?',
  'How much current can one I/O pin supply?',
  'Which pins can output PWM?',
];

type Phase =
  | { kind: 'idle' }
  | { kind: 'answering'; status: string; text: string }
  | { kind: 'done'; answer: CheckedAnswer | null; note: string | null }
  | { kind: 'error'; message: string };

function providerFor(s: AskSettings): AnswerProvider | null {
  if (s.provider === 'local') return localProvider;
  if (s.provider === 'anthropic') return anthropicProvider(s.anthropic.apiKey, s.anthropic.model);
  if (s.provider === 'openai')
    return openaiProvider(s.openai.baseUrl, s.openai.apiKey, s.openai.model);
  return null;
}

/** First ~200 characters of a passage, cut at a word: what the PDF viewer highlights. */
const quoteOf = (p: AskPassage) => p.text.slice(0, 200).replace(/\s+\S*$/, '');

/** One page per question, so opening a new question (from a link too) starts from a clean slate. */
export function AskPage() {
  const [params] = useSearchParams();
  const asked = params.get('q') ?? '';
  return <AskQuestion key={asked} asked={asked} />;
}

function AskQuestion({ asked }: { asked: string }) {
  const [, setParams] = useSearchParams();
  const [draft, setDraft] = useState(asked);
  const [settings, setSettings] = useState<AskSettings>(loadSettings);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [passages, setPassages] = useState<AskPassage[]>([]);
  const [titles, setTitles] = useState<Map<string, string>>(new Map());
  const [citation, setCitation] = useState<Citation | null>(null);
  // The question the results on screen belong to; anything else in the URL is still being searched.
  const [shownFor, setShownFor] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const updateSettings = (next: AskSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const run = useCallback(
    async (question: string) => {
      abortRef.current?.abort();
      const abort = new AbortController();
      abortRef.current = abort;
      try {
        const engine = await loadEngine();
        if (abort.signal.aborted) return;
        setTitles(engine.index.titles);
        const { results } = await engine.search(question);
        if (abort.signal.aborted) return;
        setShownFor(question);
        setPassages(results);

        const provider = providerFor(settings);
        if (!provider) return setPhase({ kind: 'done', answer: null, note: null });
        if (provider.id === 'local' && !(await hasWebGpu()))
          return setPhase({
            kind: 'done',
            answer: null,
            note: "This browser can't run the answer model (it needs WebGPU), so here are the most relevant passages. You can also answer with an API key in the settings.",
          });

        let text = '';
        setPhase({ kind: 'answering', status: 'Writing the answer…', text });
        const raw = await provider.generate(buildMessages(question, results, engine.index.titles), {
          signal: abort.signal,
          onText: (delta) => {
            text += delta;
            setPhase({ kind: 'answering', status: 'Writing the answer…', text });
          },
          onProgress: (fraction, status) =>
            setPhase({
              kind: 'answering',
              status: `Loading the answer model, ${Math.round(fraction * 100)}% (first time only). ${status}`,
              text: '',
            }),
        });
        if (abort.signal.aborted) return;
        const answer = checkAnswer(raw, results.length);
        if (answer.ok) return setPhase({ kind: 'done', answer, note: null });
        setPhase({
          kind: 'done',
          answer: null,
          note: answer.notCovered
            ? "The datasheets in this project don't seem to answer that. These are the closest passages."
            : "The answer didn't cite the datasheets, so it isn't shown. These are the passages it was given.",
        });
      } catch (e) {
        if (abort.signal.aborted) return;
        setShownFor(question);
        setPassages([]);
        if (e instanceof IndexMissingError || e instanceof ProviderError)
          return setPhase(
            e instanceof ProviderError
              ? { kind: 'done', answer: null, note: e.message }
              : { kind: 'error', message: e.message },
          );
        setPhase({ kind: 'error', message: `Something went wrong: ${(e as Error).message}` });
      }
    },
    [settings],
  );

  // Run whenever the question in the URL changes (also from links such as "Ask about this block").
  useEffect(() => {
    // run() only updates state after awaiting the search; starting it from a promise says so.
    if (asked) void Promise.resolve(asked).then(run);
    return () => abortRef.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rerun only for a new question
  }, [asked]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const q = draft.trim();
    if (!q) return;
    if (q === asked) void run(q);
    else setParams({ q });
  };

  const openSource = (n: number) => {
    const p = passages[n - 1];
    if (!p) return;
    const doc = getDatasheet(p.doc);
    if (doc && !isHosted(doc)) window.open(externalUrl(doc, p), '_blank', 'noopener,noreferrer');
    else
      setCitation({ doc: p.doc, page: p.page, section: p.section || undefined, quote: quoteOf(p) });
  };

  const searching = !!asked && shownFor !== asked;
  const status = searching
    ? 'Searching the datasheets…'
    : phase.kind === 'answering'
      ? phase.status
      : null;

  return (
    <div className="page ask-page">
      <h1>Ask</h1>
      <p className="ask-intro">
        Ask anything about the Uno and its chips. Answers come only from the datasheets in this
        project, and every claim links to its page.
      </p>

      <form className="ask-form" onSubmit={submit} role="search">
        <label htmlFor="ask-question" className="visually-hidden">
          Your question
        </label>
        <input
          id="ask-question"
          type="search"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Why does the Uno need a second chip for USB?"
          autoComplete="off"
        />
        <button type="submit" className="button-primary" disabled={!draft.trim()}>
          Ask
        </button>
      </form>

      {!asked && (
        <ul className="ask-examples" aria-label="Example questions">
          {EXAMPLES.map((q) => (
            <li key={q}>
              <button
                type="button"
                className="inline-link"
                onClick={() => (setDraft(q), setParams({ q }))}
              >
                {q}
              </button>
            </li>
          ))}
        </ul>
      )}

      <AskSettingsPanel settings={settings} onChange={updateSettings} />

      <div aria-live="polite" className="ask-output">
        {status && <p className="ask-status muted">{status}</p>}
        {!searching && phase.kind === 'error' && <p className="ask-note">{phase.message}</p>}

        {!searching && phase.kind === 'answering' && phase.text && (
          <section className="ask-answer" aria-label="Answer, still being written">
            <p className="ask-label">AI answer, being written</p>
            <p className="ask-streaming">{phase.text}</p>
          </section>
        )}

        {!searching && phase.kind === 'done' && phase.answer && (
          <section className="ask-answer" aria-labelledby="ask-answer-title">
            <p id="ask-answer-title" className="ask-label">
              AI answer from the datasheets below. Check the cited pages.
            </p>
            {paragraphsOf(phase.answer.text).map((para, i) => (
              <p key={i}>
                {piecesOf(para).map((piece, j) =>
                  'text' in piece ? (
                    <span key={j}>{keepUnits(piece.text)}</span>
                  ) : (
                    <span key={j} className="cite-group">
                      {piece.cites.map((n) => (
                        <button
                          key={n}
                          type="button"
                          className="cite-marker"
                          onClick={() => openSource(n)}
                          aria-label={`Source ${n}`}
                        >
                          {n}
                        </button>
                      ))}
                    </span>
                  ),
                )}
              </p>
            ))}
          </section>
        )}
        {!searching && phase.kind === 'done' && phase.note && (
          <p className="ask-note">{phase.note}</p>
        )}

        {!searching && passages.length > 0 && (
          <section className="ask-passages" aria-labelledby="ask-passages-title">
            <h2 id="ask-passages-title">Most relevant passages</h2>
            <ol>
              {passages.map((p, i) => {
                const doc = getDatasheet(p.doc);
                const where = `${titles.get(p.doc) ?? p.doc}, page ${p.page}`;
                return (
                  <li key={p.id}>
                    <span className="source-number">{i + 1}</span>
                    <div className="ask-passage">
                      {doc && isHosted(doc) ? (
                        <button
                          type="button"
                          className="source-link"
                          onClick={() => openSource(i + 1)}
                        >
                          {where}
                        </button>
                      ) : (
                        <a
                          className="source-link"
                          href={doc ? externalUrl(doc, p) : '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {where}
                        </a>
                      )}
                      {p.section && <span className="source-section">{p.section}</span>}
                      <p>{keepUnits(p.text)}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        )}
      </div>

      {citation && (
        <Suspense fallback={null}>
          <DatasheetViewer citation={citation} onClose={() => setCitation(null)} />
        </Suspense>
      )}
    </div>
  );
}
