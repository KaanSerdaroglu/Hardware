import { Link } from 'react-router';
import { BoardDrawing } from '../components/board/BoardDrawing';
import { unoBoard } from '../lib/board';

export function HomePage() {
  return (
    <div className="page">
      <section className="home-hero">
        <div>
          <h1>See what a circuit board is doing on the inside.</h1>
          <p>
            Pick any part of a real Arduino Uno, open its chip, and watch the blocks inside work
            while real code runs. Every explanation points to the datasheet page it came from.
          </p>
          <Link to="/mcu" className="button-primary">
            Explore the Arduino Uno
          </Link>
        </div>
        <figure className="home-figure">
          <BoardDrawing
            board={unoBoard}
            title="Line drawing of the Arduino Uno Rev3 circuit board"
          />
        </figure>
      </section>
      <section className="home-labs" aria-label="Labs">
        <Link to="/mcu" className="home-lab">
          <h2>Microcontroller lab</h2>
          <p>
            The Arduino Uno and its ATmega328P, from the whole board down to single register bits.
          </p>
          <span className="status">Being built now</span>
        </Link>
        <div className="home-lab">
          <h2>Logic lab</h2>
          <p>Write Verilog, see the gates it becomes, and simulate them with waveforms.</p>
          <span className="status">Planned for release 2</span>
        </div>
      </section>
    </div>
  );
}
