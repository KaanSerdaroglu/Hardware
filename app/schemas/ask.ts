import { z } from 'zod';
import { IdSchema } from './common';

/** One test question for Ask's retrieval: the pages that answer it. content/ask/test-questions.json */
export const AskTestQuestionSchema = z.object({
  id: z.string().regex(/^q\d{2}$/, 'ids look like "q07"'),
  question: z.string().min(8),
  expected: z
    .array(z.object({ doc: IdSchema, page: z.number().int().positive() }))
    .min(1, 'name at least one page that answers the question'),
});
export const AskTestQuestionsSchema = z.array(AskTestQuestionSchema).min(1);
export type AskTestQuestion = z.infer<typeof AskTestQuestionSchema>;

const ModelEntrySchema = z.object({
  id: z.string().min(1),
  source: z.url(),
  license: z.string().min(1),
  model: z.string().min(1),
  tokenizer: z.string().min(1),
  tokenizerConfig: z.string().min(1),
  maxTokens: z.number().int().positive(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  /** Weights kept beside model.onnx; its file name is the one the graph refers to. */
  externalData: z.string().min(1).optional(),
});

/** Written by tools/ask/build.py to public/ask/manifest.json; the app reads it first. */
export const AskManifestSchema = z.object({
  version: z.literal(1),
  built: z.string(),
  chunkerVersion: z.number().int(),
  passageCount: z.number().int().positive(),
  dimensions: z.number().int().positive(),
  files: z.object({ passages: z.string(), vectors: z.string(), keywords: z.string() }),
  embedder: ModelEntrySchema.extend({
    pooling: z.enum(['cls', 'mean', 'model']),
    queryPrefix: z.string(),
  }),
  reranker: ModelEntrySchema.nullable(),
  search: z.object({
    candidates: z.number().int().positive(),
    results: z.number().int().positive(),
    rrfK: z.number().positive(),
  }),
  docs: z.array(z.object({ id: IdSchema, title: z.string(), sha256: z.string() })),
});
export type AskManifest = z.infer<typeof AskManifestSchema>;

export type AskPassage = { id: string; doc: string; page: number; section: string; text: string };
