# Ask (phase 3)

Ask answers free-form questions from the project's datasheets only, and links every claim to its
PDF page. It has two halves:

| Part                                             | Language   | Where                                    | Runs                         |
| ------------------------------------------------ | ---------- | ---------------------------------------- | ---------------------------- |
| Chunking, embedding, index, evaluation           | Python     | `tools/ask/`                             | Once, on a developer machine |
| Question embedding, search, rerank, answer, page | TypeScript | `app/lib/ask/`, `app/routes/AskPage.tsx` | In the learner's browser     |

Both halves use the same model files and the same rules, and a parity test checks they agree.

## How it works

1. **Chunking** (`tools/ask/chunking.py`). Each datasheet page is cut into passages of about 180
   words (at most 260) that never cross a page, so each cites exactly one page. Section headings and
   table captions start a new passage; neighbouring passages overlap by about 30 words.
2. **Embedding** (`onnx_models.py`). Each passage, prefixed with its document title and section, is
   turned into 384 numbers by the embedding model. Results are cached in `tools/.cache/ask/`, so a
   rebuild only embeds new or changed passages.
3. **Index** (`build.py`) written to `public/ask/`: `passages.json`, `vectors.bin` (8-bit vectors,
   one scale each), `keywords.json` (a BM25 keyword index) and `manifest.json`.
4. **In the browser**, for each question:
   1. The question is embedded with the same model.
   2. The meaning search and the keyword search each return their top 20 passages.
   3. The two lists are merged by reciprocal rank fusion (`search.py` and `search.ts`).
   4. The reranker reads the question with each of the 20 passages and keeps the best 5.
   5. The answer provider writes an answer from those 5 only.
   6. Every answer must cite at least one passage as `[n]` (`app/lib/ask/answer.ts`). Otherwise the
      passages are shown instead.
5. **Answer providers** (`app/lib/ask/providers/`):
   - In the browser: Qwen2.5 1.5B via WebLLM, needs WebGPU.
   - Claude: the learner's own key, Anthropic's SDK.
   - OpenAI-compatible APIs.
   - Passages only.

   With no WebGPU and no key, the ranked passages are shown.

## Models to download

Ask needs two kinds of model: one to search by meaning (the **embedding model**) and one to re-sort
the top 20 results (the **reranker**). Three embedding models and three rerankers are compared;
only the winners are kept.

For each model, save **three files** into `public/models/<folder>/`:

| Save as                 | Where to find it on the model's page ("Files and versions")                           |
| ----------------------- | ------------------------------------------------------------------------------------- |
| `model.onnx`            | In the `onnx/` folder: the file named in the table below. **Rename it `model.onnx`.** |
| `tokenizer.json`        | Top level of the repository                                                           |
| `tokenizer_config.json` | Top level of the repository                                                           |

The quantized files are about a quarter the size and are what the browser would download, so the
comparison should test them. Use the download arrow next to each file name.

| Folder name (exactly this) | Model page                                                   | File in `onnx/`                   | Licence    | Kind      |
| -------------------------- | ------------------------------------------------------------ | --------------------------------- | ---------- | --------- |
| `bge-small-en-v1.5`        | <https://huggingface.co/BAAI/bge-small-en-v1.5>              | `model.onnx` (no quantized file)  | MIT        | Embedding |
| `snowflake-arctic-embed-s` | <https://huggingface.co/Snowflake/snowflake-arctic-embed-s>  | `model_quantized.onnx`            | Apache-2.0 | Embedding |
| `mdbr-leaf-ir`             | <https://huggingface.co/MongoDB/mdbr-leaf-ir>                | `model_quantized.onnx` + its data | Apache-2.0 | Embedding |
| `ms-marco-MiniLM-L6-v2`    | <https://huggingface.co/cross-encoder/ms-marco-MiniLM-L6-v2> | `model_quint8_avx2.onnx`          | Apache-2.0 | Reranker  |
| `ettin-reranker-17m-v1`    | <https://huggingface.co/cross-encoder/ettin-reranker-17m-v1> | `model_quint8_avx2.onnx`          | Apache-2.0 | Reranker  |
| `ettin-reranker-32m-v1`    | <https://huggingface.co/cross-encoder/ettin-reranker-32m-v1> | `model_quint8_avx2.onnx`          | Apache-2.0 | Reranker  |

Notes:

- **mdbr-leaf-ir** keeps its weights in a second file, `model_quantized.onnx_data`. Download it
  too and **keep its name unchanged**: the graph refers to it by that name (`externalData` in
  `tools/ask/models.json`). The model has an extra layer after pooling, so the app reads its finished
  `sentence_embedding` output (768 numbers) instead of pooling itself (`"pooling": "model"`).
- The **cross-encoder** rerankers name their quantized files after CPU types (`model_qint8_arm64`,
  `model_quint8_avx2`, …). Any of them runs everywhere, including the browser; only the speed
  differs a little. `model_quint8_avx2.onnx` matches the 8-bit format the browser files usually use.
- **bge-small-en-v1.5** only publishes the full-size `model.onnx` (133 MB). That is fine for the
  comparison; if it wins, it needs quantizing before it ships.
- Folder names must match exactly, or the comparison skips the model.

Why these models (checked 21 Nov 2026; scores are general benchmarks, the 40 test questions decide):

- Embedding: arctic-embed-s (BEIR 51.98) and bge-small (51.65) are still near the top for their
  size. mdbr-leaf-ir (Sep 2025, 23M parameters) scores 53.55, the best below 100M parameters. It
  replaces gte-small.
- Reranker: ms-marco-MiniLM-L6-v2 is the old baseline (MTEB retrieval 0.508). The Ettin rerankers
  from the Sentence Transformers team are newer, built on ModernBERT, and score higher (17M: 0.558,
  32M: 0.578; the 32M one is slower on a CPU). They replace mxbai-rerank-xsmall-v1 (71M, an 87 MB
  file, and the weakest of the group).

The result should look like this:

```text
public/models/
  bge-small-en-v1.5/         model.onnx  tokenizer.json  tokenizer_config.json
  snowflake-arctic-embed-s/  model.onnx  tokenizer.json  tokenizer_config.json
  mdbr-leaf-ir/              model.onnx  model_quantized.onnx_data  tokenizer.json  tokenizer_config.json
  ms-marco-MiniLM-L6-v2/     model.onnx  tokenizer.json  tokenizer_config.json
  ettin-reranker-17m-v1/     model.onnx  tokenizer.json  tokenizer_config.json
  ettin-reranker-32m-v1/     model.onnx  tokenizer.json  tokenizer_config.json
```

`public/models/` is ignored by git, so none of this is committed by accident. Missing models are
skipped by the comparison, so you can start with only some.

## Commands, in order

Inside the dev container (rebuild it once first: the image now includes Python):

```sh
npm run extract:datasheets           # page text of the PDFs (already done once; repeat after a PDF changes)
npm run ask:chunks -- --doc atmega328p | tail -3     # optional: check the chunking
npm run ask:evaluate                 # compare every model you downloaded; writes tools/.cache/ask/evaluation.md
npm run ask:build -- --model <best embedder> --reranker <best reranker or none>
npm run ask:parity                   # Python's reference results for the parity test
npm run check                        # includes the parity test and the index freshness check
npm run test:e2e                     # includes Ask in the browser (passages only)
```

`ask:evaluate` prints a table like:

```text
| Embedding model | Reranker | Hits (top 5) | MRR | Meaning only | Keywords only | Rerank time |
| bge-small-en-v1.5 | ms-marco-MiniLM-L6-v2 | 38/40 ✓ | 0.81 | 33/40 | 29/40 | 210 ms |
```

A hit means a page that answers the test question is among the 5 results. The brief's bar is 36 of 40. The test questions and their expected pages are in `content/ask/test-questions.json`.

## Trying the answers

Headless browsers have no WebGPU, so the in-browser model can only be tried in a real browser.
Open `npm run dev` in Chrome on the Mac, go to **Ask**, and ask a few questions. The first answer
downloads about 1 GB from Hugging Face (`mlc-ai`); later answers start in seconds. To try Claude,
pick it under "Answers by" and paste an API key.
