"""Ask (RAG) pipeline. Run from the repository root:

  python3 -m tools.ask evaluate                 compare every downloaded model on the test questions
  python3 -m tools.ask build --model <id> [--reranker <id>|none]
                                                write public/ask/ for the app
  python3 -m tools.ask parity                   reference results for the TypeScript parity test
  python3 -m tools.ask chunks [--doc <id>]      print passages, to check the chunking by eye

The npm scripts ask:evaluate, ask:build and ask:parity call these.
"""

from __future__ import annotations

import argparse

from .config import load_models


def main() -> None:
    parser = argparse.ArgumentParser(prog="python3 -m tools.ask", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)
    ev = sub.add_parser("evaluate", help="score every downloaded model on the test questions")
    ev.add_argument("--model", help="only this embedding model")
    b = sub.add_parser("build", help="write the index the app loads")
    b.add_argument("--model", required=True, help="embedding model id (see tools/ask/models.json)")
    b.add_argument("--reranker", default="none", help="reranker id, or none")
    sub.add_parser("parity", help="write reference results for the TypeScript parity test")
    c = sub.add_parser("chunks", help="print passages")
    c.add_argument("--doc", help="only this datasheet id")
    args = parser.parse_args()

    if args.command == "evaluate":
        from .evaluate import run

        run(args.model)
    elif args.command == "build":
        from .build import make_index, write_index
        from .onnx_models import Embedder

        embedders, rerankers, settings = load_models()
        spec = next((e for e in embedders if e.id == args.model), None)
        if spec is None or not spec.available():
            raise SystemExit(f"Embedding model {args.model!r} is not in models.json or not downloaded to public/models/")
        rspec = None
        if args.reranker != "none":
            rspec = next((r for r in rerankers if r.id == args.reranker), None)
            if rspec is None or not rspec.available():
                raise SystemExit(f"Reranker {args.reranker!r} is not in models.json or not downloaded to public/models/")
        index, docs = make_index(Embedder(spec), settings)
        write_index(index, docs, spec, rspec)
    elif args.command == "parity":
        from .parity import run

        run()
    elif args.command == "chunks":
        from .build import load_passages

        passages, _, _ = load_passages()
        shown = [p for p in passages if args.doc in (None, p.doc)]
        for p in shown:
            print(f"--- {p.id}  [{p.section}]  {len(p.text.split())} words\n{p.text}\n")
        words = [len(p.text.split()) for p in shown]
        print(f"{len(shown)} passages; words min {min(words)}, median {sorted(words)[len(words) // 2]}, max {max(words)}")


if __name__ == "__main__":
    main()
