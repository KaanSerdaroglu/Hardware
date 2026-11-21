"""Cuts datasheet pages into passages for search.

Rules (CHUNKER_VERSION in config.py changes when these do):
- A passage never crosses a page, so it always cites exactly one PDF page.
- Section headings ("14.3.3 Alternate Functions of Port D") and table captions ("Table 14-9. ...")
  start a new passage; the latest heading is kept as the passage's section, across pages.
- Passages aim for ~180 words, at most 260, and end at a sentence where possible. The next passage
  repeats the last ~30 words, so a fact split at a boundary is still whole in one of them.
- In long documents, lines repeated on many pages (running headers, footers, copyright) are dropped.
"""

from __future__ import annotations

import re
from collections import Counter
from dataclasses import dataclass

TARGET_WORDS = 180
MAX_WORDS = 260
OVERLAP_WORDS = 30
BOILERPLATE_MIN_PAGES = 20  # only documents this long have running headers worth removing
BOILERPLATE_SHARE = 0.3  # a line on at least this share of pages is boilerplate
BOILERPLATE_MIN_CHARS = 12  # shorter repeated lines ("0", "Bit") are table data, not boilerplate
MIN_BLOCK_WORDS = 40  # a shorter block (a heading and one sentence) joins its neighbour

_HEADING = re.compile(r"^(\d{1,2}(?:\.\d{1,2}){0,4})\.?\s+([A-Z][^.]{2,80})$")
_TABLE = re.compile(r"^(Table|Figure)\s+\d+-\d+\.\s")
# Microchip-style running footer: "... Data Sheet Complete DS40002061B-page 97"
_HYPHEN_BREAK = re.compile(r"([a-z])-\n([a-z])")
_PAGE_FOOTER = re.compile(r"\bDS\d{6,}[A-Z]?-page \d+\b")


@dataclass(frozen=True)
class Passage:
    id: str
    doc: str
    page: int
    section: str
    text: str


def _boilerplate(pages: list[str]) -> set[str]:
    if len(pages) < BOILERPLATE_MIN_PAGES:
        return set()
    counts = Counter()
    for page in pages:
        # Same whitespace rule as chunk_document, so the lines compare equal there.
        counts.update({" ".join(line.split()) for line in page.splitlines() if line.strip()})
    limit = BOILERPLATE_SHARE * len(pages)
    return {line for line, n in counts.items() if n >= limit and len(line) >= BOILERPLATE_MIN_CHARS}


def _is_heading(line: str) -> str | None:
    m = _HEADING.match(line)
    if not m:
        return None
    # Reject table rows that only look like headings ("8 VCC", "1 2 3"). A dotted number
    # ("1.1.7 AVCC") is a real heading even with a one-word title.
    title = m.group(2)
    dotted = "." in m.group(1)
    if not dotted and (len(title.split()) < 2 or not re.search(r"[a-z]", title)):
        return None
    return f"{m.group(1)} {title.strip()}"


def chunk_document(doc_id: str, pages: list[str]) -> list[Passage]:
    drop = _boilerplate(pages)
    passages: list[Passage] = []
    section = ""

    for page_no, page in enumerate(pages, start=1):
        # Re-join words hyphenated across a line break ("tri-" + "stated").
        page = _HYPHEN_BREAK.sub(r"\1\2", page)
        # Each block: (section it belongs to, list of (word, ends_sentence)).
        blocks: list[tuple[str, list[tuple[str, bool]]]] = [(section, [])]
        for raw in page.splitlines():
            line = " ".join(raw.split())
            if not line or line in drop or _PAGE_FOOTER.search(line):
                continue
            heading = _is_heading(line)
            if heading:
                section = heading
                blocks.append((section, []))
            elif _TABLE.match(line) and blocks[-1][1]:
                blocks.append((section, []))
            words = line.split()
            blocks[-1][1].extend((w, i == len(words) - 1 and w.endswith((".", ":", ";"))) for i, w in enumerate(words))

        for block_section, words in _merge_small(blocks):
            for text in _split(words):
                passages.append(
                    Passage(
                        id=f"{doc_id}:{page_no}:{len(passages)}",
                        doc=doc_id,
                        page=page_no,
                        section=block_section,
                        text=text,
                    )
                )
    # Stable ids: document, page and position in the document.
    return [Passage(id=f"{p.doc}:{p.page}:{i}", doc=p.doc, page=p.page, section=p.section, text=p.text) for i, p in enumerate(passages)]


def _merge_small(blocks: list[tuple[str, list]]) -> list[tuple[str, list]]:
    """Joins blocks under MIN_BLOCK_WORDS to the next block on the page (or, at the end, the previous)."""
    merged: list[tuple[str, list]] = []
    carry: list = []
    carry_section = ""
    for section, words in blocks:
        if carry:
            section, words = carry_section, carry + words
            carry = []
        if len(words) < MIN_BLOCK_WORDS:
            carry, carry_section = words, section
            continue
        merged.append((section, words))
    if carry:
        if merged:
            merged[-1] = (merged[-1][0], merged[-1][1] + carry)
        else:
            merged.append((carry_section, carry))
    return merged


def _split(words: list[tuple[str, bool]]) -> list[str]:
    """Word runs of ~TARGET_WORDS (at most MAX_WORDS), overlapping by OVERLAP_WORDS."""
    out: list[str] = []
    start, prev_end, n = 0, 0, len(words)
    while start < n:
        end = min(start + MAX_WORDS, n)
        if end < n:
            # Prefer the first sentence end after TARGET_WORDS, else cut at MAX_WORDS.
            for j in range(start + TARGET_WORDS, end):
                if words[j][1]:
                    end = j + 1
                    break
        if out and end == n and end - prev_end < 40:
            # A short tail: add its new words to the previous passage instead of a scrap.
            out[-1] += " " + " ".join(w for w, _ in words[prev_end:end])
            break
        out.append(" ".join(w for w, _ in words[start:end]))
        if end >= n:
            break
        prev_end = end
        start = max(end - OVERLAP_WORDS, start + 1)
    return out


def passage_input(passage: Passage, doc_titles: dict[str, str]) -> str:
    """What gets embedded and keyword-indexed for a passage: its document and section, then the text."""
    head = doc_titles.get(passage.doc, passage.doc)
    if passage.section:
        head += f" | {passage.section}"
    return f"{head}\n{passage.text}"
