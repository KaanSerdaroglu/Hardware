/// <reference lib="webworker" />
// The simulator runs here, off the page's main thread, so the 3D board stays smooth.
import { Engine } from './engine';
import type { ToWorker } from './protocol';

declare const self: DedicatedWorkerGlobalScope;

const engine = new Engine((message) => self.postMessage(message));
self.onmessage = (e: MessageEvent<ToWorker>) => engine.handle(e.data);
