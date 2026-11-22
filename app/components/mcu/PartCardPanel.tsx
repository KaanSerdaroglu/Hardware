import { Link } from 'react-router';
import { useSimLink } from '../../lib/sim/params';
import { useLab } from '../../lib/lab';
import { loadSuggestions, toursForPart } from '../../lib/tours';
import { CATEGORY_LABEL, type BoardModel } from '../../lib/board';
import { getPartCard } from '../../lib/partCards';
import type { Citation } from '../../schemas';
import { CardBody } from './CardBody';
import { tourHref } from '../../lib/lab';

type Props = {
  board: BoardModel;
  selectedId: string | null;
  onSelectPin: (pinId: string) => void;
  onOpenCitation: (citation: Citation) => void;
  onClear: () => void;
};

export function PartCardPanel({ board, selectedId, onSelectPin, onOpenCitation, onClear }: Props) {
  const group = selectedId ? board.groupById.get(selectedId) : undefined;
  const simLink = useSimLink();
  const lab = useLab();

  if (!group) {
    return (
      <div className="part-card empty">
        <h2>Pick a part</h2>
        <p>
          Click a part on the board, or choose one from the list, to see what it is and why the
          board needs it.
        </p>
        <p className="hint">Drag to turn the board. Scroll or pinch to zoom.</p>
      </div>
    );
  }

  const card = getPartCard(board.parts.board, group.id);
  const values = [
    ...new Set(group.refdes.map((r) => board.partByRefdes.get(r)?.value).filter(Boolean)),
  ];
  const mpnStem = group.mpn?.slice(0, 8);
  // CAD values are only useful for components; for connectors they are internal codes, and
  // for chips they repeat the part number.
  const value =
    group.value ??
    (group.category === 'connector' || (mpnStem && values.some((v) => v?.startsWith(mpnStem)))
      ? undefined
      : values.join(', '));

  return (
    <article className="part-card" aria-labelledby="part-card-title">
      <header>
        <p className="part-kind">{CATEGORY_LABEL[group.category]}</p>
        <h2 id="part-card-title">{group.name}</h2>
        <ul className="refdes-list" aria-label="Reference designators">
          {group.refdes.map((r) => (
            <li key={r} className="mono">
              {r}
            </li>
          ))}
        </ul>
      </header>

      <dl className="part-facts">
        {group.mpn && (
          <>
            <dt>Part number</dt>
            <dd className="mono">{group.mpn}</dd>
          </>
        )}
        {value && (
          <>
            <dt>Value</dt>
            <dd>{value}</dd>
          </>
        )}
        <dt>Count on board</dt>
        <dd>{group.refdes.length}</dd>
      </dl>

      {card?.chip && (
        <p className="chip-link">
          <Link className="button-primary" to={simLink(`${lab.base}/chip/${card.chip}`)}>
            Look inside the chip
          </Link>
          <span className="hint">Or click the chip on the board again.</span>
        </p>
      )}

      {group.refdes.map((refdes) => {
        const pins = board.pinsByRefdes.get(refdes);
        if (!pins) return null;
        return (
          <section key={refdes} className="pin-grid-section" aria-labelledby={`pins-${refdes}`}>
            <h3 id={`pins-${refdes}`}>Pins</h3>
            <p className="pin-grid-hint">Pick a pin to see where it is wired.</p>
            <ul className="pin-grid">
              {pins.map((pin) => (
                <li key={pin.id}>
                  <button
                    type="button"
                    className="mono"
                    onClick={() => onSelectPin(pin.id)}
                    aria-label={`${pin.label}, pin ${pin.pad}`}
                  >
                    {pin.label}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {loadSuggestions() &&
        toursForPart(group.id).map((t) => (
          <p key={t.id} className="take-tour">
            <Link className="button-secondary" to={tourHref(t)}>
              Take the {t.title} tour
            </Link>
          </p>
        ))}

      {card ? (
        <CardBody body={card.body} citations={card.citations} onOpenCitation={onOpenCitation} />
      ) : (
        <p className="part-body pending">The explanation for this part hasn't been written yet.</p>
      )}

      <button type="button" className="text-button" onClick={onClear}>
        Clear selection
      </button>
    </article>
  );
}
