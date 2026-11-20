import { Link } from 'react-router';

export function HomePage() {
  return (
    <div className="page home">
      <section className="hero">
        <h1>See what hardware is doing on the inside.</h1>
        <p className="lead">
          Click any part of a real Arduino Uno, open its chip, and watch the blocks inside work
          while real code runs. Every explanation links to the datasheet page it came from.
        </p>
      </section>
      <section className="lab-cards" aria-label="Labs">
        <Link to="/mcu" className="lab-card">
          <h2>Microcontroller lab</h2>
          <p>
            Explore the Arduino Uno and its ATmega328P, from the board down to single register bits.
          </p>
          <span className="tag">Release 1 · in progress</span>
        </Link>
        <Link to="/logic" className="lab-card">
          <h2>Logic lab</h2>
          <p>Write Verilog, see the gates it becomes, and simulate them with waveforms.</p>
          <span className="tag muted">Release 2 · planned</span>
        </Link>
      </section>
    </div>
  );
}
