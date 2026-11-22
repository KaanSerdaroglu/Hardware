import { chipPinShortName, connectionsOf, RAIL_THRESHOLD, type BoardModel } from '../../lib/board';
import { Link } from 'react-router';
import { getPartCard } from '../../lib/partCards';
import { useSimLink } from '../../lib/sim/params';
import { useLab } from '../../lib/lab';
import { chipPinOfHeader } from '../../lib/sim/unoPins';
import { WatchButton } from '../sim/WatchButton';
import { getPinCard } from '../../lib/pinCards';
import type { Citation } from '../../schemas';
import { CardBody } from './CardBody';

type Props = {
  board: BoardModel;
  pinId: string;
  onSelectPart: (groupId: string) => void;
  onSelectPin: (pinId: string) => void;
  onOpenCitation: (citation: Citation) => void;
  onClear: () => void;
};

export function PinCardPanel({
  board,
  pinId,
  onSelectPart,
  onSelectPin,
  onOpenCitation,
  onClear,
}: Props) {
  const simLink = useSimLink();
  const lab = useLab();
  const pin = board.pinById.get(pinId);
  if (!pin) return null;
  const card = getPinCard(board.parts.board, pinId);
  const header = board.groupByRefdes.get(pin.refdes);
  const connections = connectionsOf(board, pin);
  const chipOf = (groupId?: string) =>
    groupId ? getPartCard(board.parts.board, groupId)?.chip : undefined;
  const isRail = connections.length > RAIL_THRESHOLD;
  const chips = connections.filter((c) => c.chipPin);
  const otherPins = connections.filter((c) => c.headerLabel);
  const others = connections.filter((c) => !c.chipPin && !c.headerLabel);
  // Several pads of one part (e.g. resistor array RN4) are listed once.
  const otherGroups = [
    ...new Map(others.filter((c) => c.group).map((c) => [c.group!.id, c])).values(),
  ];

  return (
    <article className="part-card" aria-labelledby="part-card-title">
      <header>
        <p className="part-kind">Header pin</p>
        <h2 id="part-card-title" className="pin-title mono">
          {pin.label}
        </h2>
        <ul className="refdes-list" aria-label="Position">
          <li className="mono">
            {pin.refdes} pin {pin.pad}
          </li>
        </ul>
      </header>

      <dl className="part-facts">
        {header && (
          <>
            <dt>Header</dt>
            <dd>
              <button type="button" className="inline-link" onClick={() => onSelectPart(header.id)}>
                {header.name}
              </button>
            </dd>
          </>
        )}
        <dt>Signal name</dt>
        <dd className="mono">{pin.net ?? 'Not connected'}</dd>
        {chips.map((c) => (
          <div className="fact-row" key={`${c.refdes}.${c.pad}`}>
            <dt>Wired to</dt>
            <dd>
              <button
                type="button"
                className="inline-link"
                onClick={() => c.group && onSelectPart(c.group.id)}
              >
                {c.group?.name ?? c.refdes}
              </button>
              , pin {c.pad} (<span className="mono">{chipPinShortName(c.chipPin!)}</span>)
              {chipOf(c.group?.id) && (
                <>
                  {' '}
                  <Link
                    className="inline-link"
                    to={simLink(
                      `${lab.base}/chip/${chipOf(c.group?.id)}?pin=${encodeURIComponent(c.pad)}`,
                    )}
                  >
                    inside the chip
                  </Link>
                </>
              )}
            </dd>
          </div>
        ))}
        {!isRail &&
          otherPins.map((c) => (
            <div className="fact-row" key={`${c.refdes}.${c.pad}`}>
              <dt>Same as</dt>
              <dd>
                <button
                  type="button"
                  className="inline-link"
                  onClick={() => onSelectPin(`${c.refdes}.${c.pad}`)}
                >
                  <span className="mono">{c.headerLabel}</span> on {c.refdes}
                </button>
              </dd>
            </div>
          ))}
        {!isRail &&
          otherGroups.map((c) => (
            <div className="fact-row" key={c.group!.id}>
              <dt>Also wired to</dt>
              <dd>
                <button
                  type="button"
                  className="inline-link"
                  onClick={() => onSelectPart(c.group!.id)}
                >
                  {c.group!.name}
                </button>{' '}
                <span className="mono muted">({c.refdes})</span>
              </dd>
            </div>
          ))}
        {isRail && (
          <>
            <dt>Shared with</dt>
            <dd>{connections.length} other pads across the board</dd>
          </>
        )}
      </dl>

      {chipPinOfHeader.get(pin.id) && <WatchButton pin={chipPinOfHeader.get(pin.id)!} />}

      {card ? (
        <CardBody body={card.body} citations={card.citations} onOpenCitation={onOpenCitation} />
      ) : (
        <p className="part-body pending">The explanation for this pin hasn't been written yet.</p>
      )}

      <button type="button" className="text-button" onClick={onClear}>
        Clear selection
      </button>
    </article>
  );
}
