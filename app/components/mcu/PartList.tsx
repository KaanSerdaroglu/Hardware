import { useEffect, useRef } from 'react';
import { CATEGORY_SECTIONS, refdesLabel, type BoardModel } from '../../lib/board';

type Props = {
  board: BoardModel;
  selectedId: string | null;
  onSelect: (groupId: string) => void;
  onHover: (groupId: string | null) => void;
};

export function PartList({ board, selectedId, onSelect, onHover }: Props) {
  const listRef = useRef<HTMLDivElement>(null);

  // Keep the selected part visible when it was picked on the 3D board, but only where the
  // list scrolls on its own (on phones it is part of the page and must not jump).
  useEffect(() => {
    if (!selectedId || !listRef.current) return;
    const scroller = listRef.current.parentElement;
    if (!scroller || getComputedStyle(scroller).overflowY === 'visible') return;
    const el = listRef.current.querySelector<HTMLElement>(`[data-group="${selectedId}"]`);
    el?.scrollIntoView?.({ block: 'nearest' });
  }, [selectedId]);

  return (
    <div className="part-list" ref={listRef}>
      <h2 className="panel-title">
        Parts <span className="count">{board.parts.groups.length}</span>
      </h2>
      {CATEGORY_SECTIONS.map((section) => {
        const groups = board.parts.groups.filter((g) => section.categories.includes(g.category));
        if (!groups.length) return null;
        return (
          <section key={section.id} aria-labelledby={`parts-${section.id}`}>
            <h3 id={`parts-${section.id}`}>{section.label}</h3>
            <ul>
              {groups.map((g) => (
                <li key={g.id}>
                  <button
                    type="button"
                    data-group={g.id}
                    className="part-item"
                    aria-pressed={selectedId === g.id}
                    onClick={() => onSelect(g.id)}
                    onMouseEnter={() => onHover(g.id)}
                    onMouseLeave={() => onHover(null)}
                    onFocus={() => onHover(g.id)}
                    onBlur={() => onHover(null)}
                  >
                    <span className="refdes mono">{refdesLabel(g.refdes)}</span>
                    <span className="part-name">{g.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
