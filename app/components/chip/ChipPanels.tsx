import { useRef, useState } from 'react';
import { Link } from 'react-router';
import type { BoardModel } from '../../lib/board';
import { useSimLink } from '../../lib/sim/params';
import { useLab } from '../../lib/lab';
import { WatchButton } from '../sim/WatchButton';
import { ASK_ENABLED } from '../../lib/features';
import { loadSuggestions, toursForBlock } from '../../lib/tours';
import { lessonsForBlock, startersForBlock } from '../../lib/logic/related';
import {
  accessLabel,
  addressesOf,
  askAboutBlock,
  bitRange,
  bitRows,
  fieldWidth,
  fieldsHighToLow,
  headerPinsForChipPin,
  resetHex,
  resetText,
  type ChipBlock,
  type ChipField,
  type ChipIndex,
  type ChipRegister,
  type ReadingLevel,
} from '../../lib/chips';
import type { BlockState } from '../../lib/sim/trace';
import type { Citation, SettingsTable } from '../../schemas';
import { CardBody, CiteLink, Sources } from '../mcu/CardBody';
import { tourHref } from '../../lib/lab';

type OpenCitation = (citation: Citation) => void;

const KIND_LABEL: Record<ChipBlock['kind'], string> = {
  core: 'Processor',
  memory: 'Memory',
  clock: 'Clock',
  gpio: 'Input and output port',
  timer: 'Timer',
  adc: 'Analog input',
  serial: 'Communication',
  interrupt: 'Interrupts',
  power: 'Power',
  analog: 'Analog',
  system: 'System',
};

/** Order and wording of the sections in the block list. */
const SECTIONS: { label: string; kinds: ChipBlock['kind'][] }[] = [
  { label: 'Processor and memory', kinds: ['core', 'memory'] },
  { label: 'System', kinds: ['clock', 'system', 'power', 'interrupt'] },
  { label: 'Ports', kinds: ['gpio'] },
  { label: 'Timers', kinds: ['timer'] },
  { label: 'Analog', kinds: ['adc', 'analog'] },
  { label: 'Communication', kinds: ['serial'] },
];

export function BlockList({
  index,
  selectedBlock,
  blockStates,
  onSelect,
  onHover,
}: {
  index: ChipIndex;
  selectedBlock: string | null;
  /** Live block states while a sketch runs. */
  blockStates?: Map<string, BlockState>;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
}) {
  return (
    <nav className="part-list" aria-label={`Blocks of the ${index.chip.name}`}>
      <h2 className="panel-title">
        Blocks <span className="count">{index.chip.blocks.length}</span>
      </h2>
      {SECTIONS.map((s) => {
        const blocks = index.chip.blocks.filter((b) => s.kinds.includes(b.kind));
        if (!blocks.length) return null;
        return (
          <section key={s.label}>
            <h3>{s.label}</h3>
            <ul>
              {blocks.map((b) => (
                <li key={b.id}>
                  <button
                    type="button"
                    className="part-item block-item"
                    aria-pressed={b.id === selectedBlock}
                    onClick={() => onSelect(b.id)}
                    onPointerEnter={() => onHover(b.id)}
                    onPointerLeave={() => onHover(null)}
                  >
                    <span className="block-item-name">
                      {blockStates && (
                        <span
                          className={`sim-dot ${blockStates.get(b.id) ?? 'off'}`}
                          aria-label={
                            { off: 'off', on: 'on', active: 'active' }[
                              blockStates.get(b.id) ?? 'off'
                            ]
                          }
                        />
                      )}
                      {b.name}
                    </span>
                    {b.registers.length > 0 && <span className="refdes">{b.registers.length}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </nav>
  );
}

export function ChipOverview({ index }: { index: ChipIndex }) {
  return (
    <div className="part-card empty">
      <h2>Inside the {index.chip.name}</h2>
      <p>
        Each box is one block of the chip. Pick a block to see what it does, the registers that
        control it and the pins it uses.
      </p>
      <p>Pins sit on the edge of the chip. Pick one to see where it goes on the board.</p>
    </div>
  );
}

export function BlockPanel({
  index,
  block,
  level,
  liveValue,
  onSelectRegister,
  onSelectPin,
  onOpenCitation,
  onClear,
}: {
  index: ChipIndex;
  block: ChipBlock;
  level: ReadingLevel;
  /** A register's live value while a sketch runs. */
  liveValue?: (id: string) => number | undefined;
  onSelectRegister: (id: string) => void;
  onSelectPin: (number: number) => void;
  onOpenCitation: OpenCitation;
  onClear: () => void;
}) {
  const pins = block.pins.flatMap((name) => index.chip.pins.filter((p) => p.name === name));
  return (
    <article className="part-card" aria-labelledby="block-title">
      <header>
        <p className="part-kind">{KIND_LABEL[block.kind]}</p>
        <h2 id="block-title">{block.name}</h2>
        <p className="card-lede">{block.summary}</p>
      </header>

      {block.registers.length > 0 && (
        <section className="register-list-section" aria-labelledby="block-registers">
          <h3 id="block-registers">Registers</h3>
          <ul className="register-list">
            {block.registers.map((id) => {
              const r = index.registerById.get(id);
              if (!r) return null;
              return (
                <li key={id}>
                  <button
                    type="button"
                    className={liveValue ? 'with-live' : undefined}
                    onClick={() => onSelectRegister(id)}
                  >
                    <span className="mono">{r.name}</span>
                    <span className="register-list-title">{r.title}</span>
                    {liveValue && (
                      <span className="mono register-live">
                        {liveValue(id) === undefined
                          ? ''
                          : `0x${liveValue(id)!
                              .toString(16)
                              .toUpperCase()
                              .padStart(r.size / 4, '0')}`}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {pins.length > 0 && (
        <section className="pin-grid-section" aria-labelledby="block-pins">
          <h3 id="block-pins">Pins</h3>
          <ul className="pin-grid">
            {pins.map((p) => (
              <li key={p.number}>
                <button
                  type="button"
                  className="mono"
                  onClick={() => onSelectPin(p.number)}
                  aria-label={`${p.name}, pin ${p.number}`}
                >
                  {p.name}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {level === 'depth' ? (
        <CardBody
          body={block.inDepth.body}
          citations={block.inDepth.citations}
          onOpenCitation={onOpenCitation}
        />
      ) : (
        <CardBody body={block.body} citations={block.citations} onOpenCitation={onOpenCitation} />
      )}

      {ASK_ENABLED && (
        <p className="ask-about">
          <Link
            className="button-secondary"
            to={`/ask?q=${encodeURIComponent(askAboutBlock(index.chip, block))}`}
          >
            Ask about this block
          </Link>
        </p>
      )}
      {loadSuggestions() &&
        toursForBlock(block.id).map((t) => (
          <p key={t.id} className="take-tour">
            <Link className="button-secondary" to={tourHref(t)}>
              Take the {t.title} tour
            </Link>
          </p>
        ))}
      {/* A lesson rebuilds the block itself, so it takes the place of a starter's link. */}
      {lessonsForBlock(block.id).length
        ? lessonsForBlock(block.id).map((l) => (
            <p key={l.id} className="take-tour">
              <Link className="button-secondary" to={`/logic?lesson=${l.id}`}>
                Lesson: {l.title}
              </Link>
            </p>
          ))
        : startersForBlock(block.id).map((s) => (
            <p key={s.id} className="take-tour">
              <Link className="button-secondary" to={`/logic?module=${s.id}`}>
                Build one in the logic lab: {s.title}
              </Link>
            </p>
          ))}

      <button type="button" className="text-button" onClick={onClear}>
        Clear selection
      </button>
    </article>
  );
}

/** What each combination of a setting's bits does, laid out like the datasheet's table. */
function SettingsTableView({
  table,
  onOpenCitation,
}: {
  table: SettingsTable;
  onOpenCitation: OpenCitation;
}) {
  const c = table.citation;
  return (
    <table className="settings-table">
      <caption>
        {table.title && <span className="settings-title">{table.title}</span>}
        <CiteLink citation={c} n={0} marker={false} onOpenCitation={onOpenCitation}>
          {c.section ?? 'Datasheet table'}, page {c.page}
        </CiteLink>
      </caption>
      <thead>
        <tr>
          {table.bits.map((b) => (
            <th key={b} scope="col" className="mono">
              {b}
            </th>
          ))}
          <th scope="col">Effect</th>
        </tr>
      </thead>
      <tbody>
        {table.rows.map((r) => (
          <tr key={r.value}>
            {[...r.value].map((v, i) => (
              <td key={i} className="mono settings-bit">
                {v}
              </td>
            ))}
            <td>{r.effect}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// Four bits per row keeps datasheet names such as PRUSART0 readable in the side panel.
const BITS_PER_ROW = 4;

/** The live value of the bits a cell covers, high to low, e.g. "10". */
function liveBits(value: number, hi: number, span: number) {
  let out = '';
  for (let b = hi; b > hi - span; b--) out += (value >> b) & 1 ? '1' : '0';
  return out;
}

function BitStrip({
  reg,
  field,
  onPick,
  live,
}: {
  reg: ChipRegister;
  field: ChipField | null;
  onPick: (f: ChipField) => void;
  /** Live value and the bits that just changed, while a sketch runs. */
  live?: { value: number; changed: number; frame: number };
}) {
  return (
    <div className="bit-strip" aria-hidden="true">
      {bitRows(reg, BITS_PER_ROW).map((row) => (
        <div className="bit-row" key={row.hi}>
          {Array.from({ length: BITS_PER_ROW }, (_, i) => (
            <span key={i} className="bit-number">
              {row.hi - i}
            </span>
          ))}
          {row.cells.map((cell) => {
            const mask = ((1 << cell.span) - 1) << (cell.hi - cell.span + 1);
            const changed = live && live.changed & mask;
            return (
              <button
                type="button"
                tabIndex={-1}
                // A new key when the bits change restarts the flash.
                key={`${cell.field.bit}-${cell.hi}${changed ? `-${live.frame}` : ''}`}
                className={`bit-cell mono${cell.field.reserved ? ' reserved' : ''}${cell.first ? '' : ' continued'}${cell.field === field ? ' selected' : ''}${changed ? ' changed' : ''}`}
                style={{ gridColumn: `span ${cell.span}` }}
                onClick={() => onPick(cell.field)}
              >
                <span className="bit-cell-name">{cell.field.reserved ? '–' : cell.field.name}</span>
                <span className={`bit-cell-reset${live ? ' live' : ''}`}>
                  {live
                    ? liveBits(live.value, cell.hi, cell.span)
                    : resetText(cell.field).slice(
                        fieldWidth(cell.field) - 1 - (cell.hi - cell.field.bit),
                        fieldWidth(cell.field) - 1 - (cell.hi - cell.field.bit) + cell.span,
                      )}
                </span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function RegisterView({
  index,
  reg,
  level,
  live,
  onBack,
  onOpenCitation,
}: {
  index: ChipIndex;
  reg: ChipRegister;
  level: ReadingLevel;
  live?: { value: number; changed: number; frame: number };
  onBack: () => void;
  onOpenCitation: OpenCitation;
}) {
  const block = index.blockById.get(reg.block);
  const [field, setField] = useState<ChipField | null>(null);
  const rowRefs = useRef(new Map<ChipField, HTMLLIElement>());
  const { data, io } = addressesOf(reg);
  const reset = resetHex(reg);
  const depth = level === 'depth';
  const sources = depth ? [...reg.citations, ...(reg.inDepth.citations ?? [])] : reg.citations;

  const pick = (f: ChipField) => {
    setField(f);
    rowRefs.current.get(f)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  return (
    <article className="part-card" aria-labelledby="register-title">
      <header>
        <p className="part-kind">
          Register in{' '}
          <button type="button" className="inline-link" onClick={onBack}>
            {block?.name ?? reg.block}
          </button>
        </p>
        <h2 id="register-title" className="pin-title mono">
          {reg.name}
        </h2>
        <p className="card-lede">{reg.title}</p>
      </header>

      <dl className="part-facts">
        <dt>Data address</dt>
        <dd className="mono">{data}</dd>
        {io && (
          <>
            <dt>I/O address</dt>
            <dd className="mono">{io}</dd>
          </>
        )}
        <dt>Size</dt>
        <dd>{reg.size} bits</dd>
        <dt>After reset</dt>
        <dd className={reset ? 'mono' : undefined}>{reset ?? 'See the bits below'}</dd>
        {live && (
          <>
            <dt>Now</dt>
            <dd className="mono live-value">
              0x
              {live.value
                .toString(16)
                .toUpperCase()
                .padStart(reg.size / 4, '0')}
            </dd>
          </>
        )}
      </dl>

      <div className="part-body">
        <p>{depth ? reg.inDepth.description : reg.description}</p>
      </div>

      <BitStrip reg={reg} field={field} onPick={pick} live={live} />

      <section aria-labelledby="register-bits">
        <h3 id="register-bits" className="visually-hidden">
          Bits
        </h3>
        <ol className="bit-list">
          {fieldsHighToLow(reg).map((f) => (
            <li
              key={f.bit}
              ref={(el) => {
                if (el) rowRefs.current.set(f, el);
                else rowRefs.current.delete(f);
              }}
              className={`${f.reserved ? 'reserved' : ''}${f === field ? ' selected' : ''}`}
            >
              <p className="bit-head">
                <span className="bit-range">
                  {(f.width ?? 1) > 1 ? 'Bits' : 'Bit'} {bitRange(f)}
                </span>
                <span className="mono bit-name">{f.reserved ? 'Reserved' : f.name}</span>
                <span className="bit-access">
                  {accessLabel(f)}, resets to <span className="mono">{resetText(f)}</span>
                </span>
              </p>
              <p className="bit-description">{f.description}</p>
              {f.settings?.map((t, i) => (
                <SettingsTableView key={i} table={t} onOpenCitation={onOpenCitation} />
              ))}
            </li>
          ))}
        </ol>
      </section>

      <Sources citations={sources} onOpenCitation={onOpenCitation} />

      <button type="button" className="text-button" onClick={onBack}>
        Back to {block?.name ?? 'the block'}
      </button>
    </article>
  );
}

export function ChipPinPanel({
  index,
  pinNumber,
  board,
  refdes,
  boardCitations,
  onSelectBlock,
  onOpenCitation,
  onClear,
}: {
  index: ChipIndex;
  pinNumber: number;
  board: BoardModel;
  refdes: string | undefined;
  /** Sources for the board wiring (the part card's schematic citations). */
  boardCitations: Citation[];
  onSelectBlock: (id: string) => void;
  onOpenCitation: OpenCitation;
  onClear: () => void;
}) {
  const simLink = useSimLink();
  const lab = useLab();
  const pin = index.pinByNumber.get(pinNumber);
  if (!pin) return null;
  const blocks = index.blocksByPin.get(pin.name) ?? [];
  const wiring = refdes ? headerPinsForChipPin(board, refdes, pin.number) : undefined;

  return (
    <article className="part-card" aria-labelledby="chip-pin-title">
      <header>
        <p className="part-kind">Chip pin</p>
        <h2 id="chip-pin-title" className="pin-title mono">
          {pin.name}
        </h2>
        <ul className="refdes-list" aria-label="Position">
          <li className="mono">
            {refdes ? `${refdes} ` : ''}pin {pin.number}
          </li>
        </ul>
      </header>

      <dl className="part-facts">
        {pin.functions.length > 0 && (
          <>
            <dt>Also</dt>
            <dd className="mono">{pin.functions.join(', ')}</dd>
          </>
        )}
        {blocks.map((b) => (
          <div className="fact-row" key={b.id}>
            <dt>Used by</dt>
            <dd>
              <button type="button" className="inline-link" onClick={() => onSelectBlock(b.id)}>
                {b.name}
              </button>
            </dd>
          </div>
        ))}
        {wiring?.net && (
          <>
            <dt>Signal name</dt>
            <dd className="mono">{wiring.net}</dd>
          </>
        )}
        {wiring?.pins.map((h) => (
          <div className="fact-row" key={h.id}>
            <dt>On the board</dt>
            <dd>
              <Link
                className="inline-link"
                to={simLink(`${lab.base}?pin=${encodeURIComponent(h.id)}`)}
              >
                <span className="mono">{h.label}</span> on {h.refdes}
              </Link>
            </dd>
          </div>
        ))}
        {wiring?.supply && (
          <>
            <dt>On the board</dt>
            <dd>Joined to the board's supply rail</dd>
          </>
        )}
        {wiring && !wiring.supply && wiring.pins.length === 0 && (
          <>
            <dt>On the board</dt>
            <dd>Not brought out to a header</dd>
          </>
        )}
      </dl>

      {/^P[BCD]\d$/.test(pin.name) && <WatchButton pin={pin.name} />}

      <Sources
        citations={[index.chip.pinout, ...(wiring ? boardCitations : [])]}
        onOpenCitation={onOpenCitation}
      />

      <button type="button" className="text-button" onClick={onClear}>
        Clear selection
      </button>
    </article>
  );
}
