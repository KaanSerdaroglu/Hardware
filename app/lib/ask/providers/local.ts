/**
 * In-browser answers with WebLLM: Qwen2.5 1.5B on the learner's GPU (WebGPU), in a Web Worker so
 * the page stays responsive. The model (~1 GB) downloads from Hugging Face (mlc-ai, WebLLM's own
 * maintainers) the first time, then stays in the browser's cache.
 */
import type { MLCEngineInterface } from '@mlc-ai/web-llm';
import type { ChatMessage } from '../answer';
import { ProviderError, type AnswerProvider, type GenerateOptions } from './types';

export const LOCAL_MODEL = 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC';

type Gpu = { requestAdapter(): Promise<unknown> };

/** WebGPU present and a GPU adapter available. */
export async function hasWebGpu(): Promise<boolean> {
  const gpu = (navigator as Navigator & { gpu?: Gpu }).gpu;
  if (!gpu) return false;
  try {
    return !!(await gpu.requestAdapter());
  } catch {
    return false;
  }
}

let engine: Promise<MLCEngineInterface> | null = null;
let progressListener: GenerateOptions['onProgress'];

function loadEngine(): Promise<MLCEngineInterface> {
  engine ??= (async () => {
    const { CreateWebWorkerMLCEngine } = await import('@mlc-ai/web-llm');
    const worker = new Worker(new URL('./local.worker.ts', import.meta.url), { type: 'module' });
    return CreateWebWorkerMLCEngine(worker, LOCAL_MODEL, {
      initProgressCallback: (report) => progressListener?.(report.progress, report.text),
    });
  })().catch((e: unknown) => {
    engine = null;
    throw e;
  });
  return engine;
}

export const localProvider: AnswerProvider = {
  id: 'local',
  async generate(messages: ChatMessage[], { signal, onText, onProgress }: GenerateOptions) {
    if (!(await hasWebGpu()))
      throw new ProviderError("This browser can't run the answer model (it needs WebGPU).");
    progressListener = onProgress;
    let ai: MLCEngineInterface;
    try {
      ai = await loadEngine();
    } catch (e) {
      throw new ProviderError(`The answer model could not be loaded: ${(e as Error).message}`);
    } finally {
      progressListener = undefined;
    }
    const chunks = await ai.chat.completions.create({
      messages,
      stream: true,
      temperature: 0.2,
      max_tokens: 400,
    });
    let text = '';
    for await (const chunk of chunks) {
      if (signal.aborted) {
        ai.interruptGenerate();
        break;
      }
      const delta = chunk.choices[0]?.delta?.content ?? '';
      if (delta) {
        text += delta;
        onText(delta);
      }
    }
    return text;
  },
};
