# Circuit workspace Phase 6: wired UART

This delivery makes the existing UART terminal communicate with the Uno through the project's
wires. Text typed into the terminal is transmitted as line levels in simulated time, solved through
the circuit, and sampled by the Uno's USART0 receiver; the Uno's transmissions travel back the same
way. Nothing passes bytes directly between the terminal and the MCU. Stop for the owner to test and
commit; Phase 7 (learning workflow) is not started. No dependency, download, mesh or project-format
change was added. Phone-display checks are omitted, per the owner's Phase 5 instruction.

Design decisions came from a short interview on 23 November 2026 (Phase 6 Q1–Q11, all accepted
as recommended, plus the USB-serial chip follow-up): see [Decisions](#decisions).

## Try it visually

Run `npm run dev`, open **Circuit projects**, and find **Example circuit** below the 3D assembly.
Loading replaces the draft and can be undone; export an existing draft first to keep a copy.

1. Load **UART echo** and click **Run circuit**. Scroll to the **UART terminal · 9600 baud 8N1**
   panel. Its wiring list reads TX → D0, RX ← D1, GND — GND, and "Uno USART0: 9615 baud 8N1,
   transmitter on, receiver on". The transcript shows **Hello from the ATmega328P!** and
   **Type something and press Enter.** Type `hi there` into **Send text**, keep **LF (\n)** and
   click **Send**: the sent text appears in gold, then **You sent: hi there**. No active findings.
   Open **Digital logic analyser**, choose **PD1** or **PD0**, and see the serial frames as edges.
2. Load **UART TX/RX swapped**. Before running, a notice says terminal TX is connected to Uno D1.
   Run: at the first start bit the Uno's TX pulls low against the terminal's TX, execution stops,
   and the diagnostic names both drivers and says the lines must cross. **Run** stays disabled.
   Nothing reaches the transcript: there is no other path for the bytes.
3. Load **UART missing ground**. A notice explains that the terminal GND is not on circuit ground.
   Run: when `Serial.begin()` enables the receiver, execution stops because D0 has no determinate
   level. Measurements show the TX/D0 net as **Unknown**. Wire **UART terminal · GND** to an Uno GND
   (wire form or Wire mode); the warnings resolve and Run works.
4. Load **UART baud mismatch** (terminal at 19200) and Run. The transcript shows wrong characters and
   `⟨0x.. framing error⟩` markers; notices give both settings (19200 vs 9615 baud, −49.92%) and the
   framing-error count. Under **Edit component**, choose **UART terminal**, set **Baud rate (8N1)**
   to **9600** and **Save component**: the simulation pauses with CPU state kept, the notices move
   to **Resolved simulation diagnostics**, and Run continues with correct text.
5. In **UART echo**, delete the RX wire (wire list) and Run: a notice says the Uno transmitted
   characters on D1 but no terminal RX is connected. Undo restores it. Pause, send text, then use
   **Step up to 1 ms** repeatedly: queued text leaves only as simulated time advances.
6. On an empty project (New), look at the **Branch currents** table: **Uno USB-serial link (RN4)**
   holds D0 at 5 V through 1 kΩ, so a floating D0 reads high, as on a real Uno.

## Terminal specification (virtual instrument)

Shown in-app under **Electrical models, limits and sources → UART terminal and USART0**, with
citations (`content/circuit/electrical.json`, profile `uart`).

| Property   | Value                                                                                             |
| ---------- | ------------------------------------------------------------------------------------------------- |
| Kind       | Virtual logic-level instrument. Not RS-232, not USB.                                              |
| TX output  | 0 V or 5 V relative to its own GND, through a virtual 100 Ω. Idle high.                           |
| RX input   | No current. Low ≤ 1.5 V, high ≥ 3 V (the Uno GPIO profile); between is undetermined.              |
| Reference  | GND must share circuit ground; otherwise TX is Unknown and RX cannot measure.                     |
| Frame      | Fixed 8 data bits, no parity, 1 stop bit (8N1).                                                   |
| Baud       | 9600, 19200, 38400, 57600, 115200 (existing saved parameter; no format change).                   |
| Send queue | 256 bytes; excess is refused with a transcript note and a notice.                                 |
| Transcript | Latest 4,000 characters; kept across Reset with a divider; CR hidden; other control bytes ⟨0x..⟩. |

## USART0 envelope (firmware side)

- Supported: asynchronous 5–8 data bits, none/even/odd parity, 1 or 2 stop bits, normal or double
  speed (U2X0), any UBRR0. Tested formats include 8N1 (real Arduino firmware), 8E1 receive and 7E2
  transmit. 9-bit characters, synchronous and master-SPI modes, a reserved parity setting and
  multi-processor mode stop with `uart-mode`.
- Pin ownership ([DS40002061B p. 99](https://docs.arduino.cc/resources/datasheets/ATmega48A-PA-88A-PA-168A-PA-328-P-DS-DS40002061B.pdf#page=99)):
  while TXEN0 is set (or a frame is still going out), PD1 is the transmitter's output regardless of
  DDRD; while RXEN0 is set, PD0 is an input with PORTD0 still selecting the pull-up.
- Transmit: avr8js reports a byte at the UDR0 write; the bridge generates start/data/parity/stop
  levels at (UBRR0+1)·16 (or ·8) cycles per bit from that cycle. One further character may wait
  while a frame is in flight; a write beyond that is ignored and reported, as for a write while
  UDRE0 is 0. Writes while TXEN0 is 0 send nothing and are reported.
- Receive ([p. 193](https://docs.arduino.cc/resources/datasheets/ATmega48A-PA-88A-PA-168A-PA-328-P-DS-DS40002061B.pdf#page=193)):
  a high-to-low transition starts a frame; each bit is the majority of three samples at its centre
  (samples 8–10 of 16, or 4–6 of 8). A start bit whose majority is high is rejected as a spike. Only
  the first stop bit is sampled; a valid stop bit followed by a low line starts the next frame.
- Buffer and flags: two characters in the FIFO plus one in the shift register. FE0 and UPE0 belong
  to the character at the head of the FIFO; DOR0 reads as 1 from an overrun until the next UDR0
  read (a simplification of its exact FIFO position). Reading UDR0 advances the FIFO and keeps RXC0
  set while characters remain. Clearing RXEN0 flushes the receiver.
- An undetermined D0 level while RXEN0 is set (checked before every instruction and at each sample)
  stops execution with `uart-rx-unknown`; no guessed bit reaches the firmware.

The same receiver class decodes for the terminal, with its own 8N1 format and fractional bit
period. Both receivers react to solved net levels, so wiring, ground, contention and resistance all
affect reception the same way as other circuit behavior.

## Exclusive serial ownership (no bypass)

`McuUart` (in `app/lib/circuit/electrical/uart.ts`) replaces avr8js's `onByteTransmit`,
`onRxComplete` and `onLineTransmit` and installs its own UDR0 and UCSR0A read hooks when the
circuit runner creates a CPU. The explorer's `Uno.sendSerial()` and its serial-out buffer are never
used: the circuit worker has no command that touches them, and a test asserts the Uno's direct
serial output stays empty while the firmware transmits. The only way text reaches the firmware is a
terminal `uart-send` command, which queues line levels on the terminal's TX. The explorer's direct
Serial monitor (`#/mcu`) is unchanged and was regression-tested.

`CycleQueue` keeps all UART actions at absolute CPU cycles behind one avr8js clock event and drains
every due action in order (avr8js itself fires one event per instruction). Results do not depend on
host chunking: a test compares 1-, 37-, 5000-cycle and unbounded chunks for identical cycles,
transcripts and trace length. Pause, instruction stepping and the worker's speed settings only
change chunk sizes. Electrical edits keep the CPU and its queued UART events; Reset discards them.

## USB-serial chip (owner decision Q11)

The official CAD nets (`content/boards/arduino-uno/board.json`) connect D0 (IO0) through RN4 pads
2–7 to M8RXD (ATmega16U2 TXD) and D1 (IO1) through pads 1–8 to M8TXD (16U2 RXD); RN4 is "1K"
([schematic p. 1](https://docs.arduino.cc/resources/schematics/A000066-schematics.pdf#page=1)).
The model adds a 1 kΩ branch from an ideal 5 V idle-high source to D0 (`usb-serial:d0`); the 16U2's
RXD on D1 draws no current, so it adds no branch. There is no USB host, no USB data, and the 16U2's
own output resistance is not modeled. Consequences: a floating D0 reads high; D0 driven low as GPIO
sinks 5 mA through RN4; the terminal's 100 Ω TX low on D0 gives about 0.45 V (still a valid low).

## Diagnostics

All are structured findings with source `uart`, affected objects, hints and citations. Warnings
keep execution running (Q4); errors stop it.

| Code                                  | Severity | When                                                                                 |
| ------------------------------------- | -------- | ------------------------------------------------------------------------------------ |
| `uart-ground`                         | warning  | Terminal TX/RX wired but its GND is not on circuit ground (TX net becomes Unknown).  |
| `uart-crossed`                        | warning  | Terminal TX on Uno D1, or terminal RX on Uno D0.                                     |
| `driver-conflict`                     | error    | Terminal TX fights an Uno output or a rail; names both drivers (now also for GPIO).  |
| `uart-rx-unknown`                     | error    | D0 undetermined while RXEN0 is set, or at a receiver sample.                         |
| `uart-config-mismatch`                | warning  | Linked terminal and USART0 differ in data bits/parity, or rate by more than 2%.      |
| `uart-terminal-framing`               | warning  | The terminal decoded frames with a low stop bit (count, latest time, both settings). |
| `uart-terminal-unknown`               | warning  | The terminal sampled an undetermined RX level mid-frame.                             |
| `uart-terminal-rx-level`              | warning  | Terminal RX wired and grounded but between logic levels.                             |
| `uart-mcu-frame-error`                | warning  | USART0 stored a character with FE0 or UPE0 (the firmware sees the flag).             |
| `uart-overrun`                        | warning  | A character was lost to a full receive buffer (DOR0).                                |
| `uart-mcu-unrouted`                   | warning  | The Uno transmitted but no terminal RX is on D1's net.                               |
| `uart-terminal-unrouted`              | warning  | The terminal transmitted but its TX does not reach D0 (or another terminal's RX).    |
| `uart-rx-disabled`                    | warning  | Characters arrived at D0 while RXEN0 was 0.                                          |
| `uart-tx-disabled`, `uart-tx-ignored` | warning  | UDR0 written with TXEN0 = 0, or with the transmit buffer full.                       |
| `uart-queue-full`                     | warning  | More than 256 bytes were waiting in the terminal.                                    |
| `uart-mode`                           | error    | Unsupported USART0 mode (see envelope).                                              |

Traffic evidence (counts) stays active until the circuit or program changes, then moves to resolved
history; unrouted/unknown notices also clear when later traffic succeeds. The 2% threshold is the
datasheet's recommended receiver error for 8-bit frames at normal speed
([p. 194](https://docs.arduino.cc/resources/datasheets/ATmega48A-PA-88A-PA-168A-PA-328-P-DS-DS40002061B.pdf#page=194));
reception itself always follows the sampled levels, so small offsets may still decode. Arduino's
`Serial.begin(115200)` runs at 117,647 baud (+2.1%) and therefore shows this notice against an exact
115200 terminal; that is accurate, not an error in the link.

## Traces

The logic analyser shows PD0/PD1 as solved net levels. While USART0 transmits, the PD1 waveform is
generated by this model from the transmitted byte and frame settings (avr8js supplies bytes, not a
pin waveform); the panel says so. Display truncation (512 edges) never affects reception.

## Decisions

| #   | Accepted decision                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------ |
| Q1  | USART0: async 5–8 bits, parity, 1/2 stop, U2X, any UBRR; other modes stop as unsupported.                          |
| Q2  | Implement the 2-character FIFO with firmware-visible FE0/DOR0/UPE0, plus app diagnostics.                          |
| Q3  | Terminal fixed at 8N1 with the existing five baud rates; no project-format change.                                 |
| Q4  | Non-hazardous UART problems are persistent warnings; undetermined D0 while receiving and contention stop.          |
| Q5  | Terminal spec as in the table above, shown in-app with citations.                                                  |
| Q6  | Uno's USB circuit stays outside Q15, except as decided in Q11.                                                     |
| Q7  | Terminal panel: transcript, Send with line ending, Clear; markers for errors; 4,000 characters; kept across Reset. |
| Q8  | Text sent while paused is queued (256 bytes) and transmitted in simulated time.                                    |
| Q9  | Examples: UART echo, TX/RX swapped, missing ground, baud mismatch (all use bundled `serial-hello`).                |
| Q10 | Mismatch notice above 2% rate difference, with a note that small offsets may still decode.                         |
| Q11 | Model the powered, idle 16U2 on D0 through RN4 1 kΩ; no USB host or data.                                          |

## Files

- `app/lib/circuit/electrical/uart.ts`: frame encoding, `CycleQueue`, `LineReceiver`,
  `LineTransmitter`, `McuUart` (exclusive USART0 owner), format/mode helpers.
- `runner.ts`: USART pin ownership in `drives()`, line observation after each solve, terminal
  state/transcripts, wiring checks, traffic evidence and the `uartSend`/`uartClear` entry points.
- `network.ts`: terminal TX driver, ungrounded-terminal Unknown handling, RN4 branch, named driver
  conflicts. `types.ts`, `worker.ts`, `client.ts`: snapshot `uart` view and send/clear commands.
- `app/components/circuit/CircuitTerminal.tsx` and `CircuitSimulation.tsx`: the terminal panel.
- `examples.ts`: four UART examples. `content/circuit/electrical.json`: `uart` profile and the Uno
  profile's USB-serial sentence.

## Verification

- `tests/unit/circuit-uart.test.ts` (19 tests): real `serial-hello` greeting and echo; no bypass with
  either wire missing; TX/TX contention; ungrounded terminal; baud mismatch decoding; RN4 currents;
  chunking determinism; queue limit and no-program refusal; Reset divider; RXC0/FE0/UPE0/DOR0 and
  RXEN0 flush through the register hooks; unsupported mode; 7E2 transmit; TXEN0-off writes; examples.
- `tests/e2e/circuit-uart.spec.ts` (4 desktop tests): echo through the panel, swapped wiring stops
  with Run disabled, missing ground, mismatch corrected by editing the baud with resolved history.
- Full unit suite: 323 passed, 1 existing skip. Circuit desktop browser suites (assembly,
  electrical, project, NPN, proof, UART): 19 passed. Explorer `simulation.spec.ts`: 6 passed.
  Lint, TypeScript, content validation, `npm run check:circuit` (32 cases / 73 checks) and the
  production build pass. Echo and missing-ground screenshots were inspected.
- Two Phase 4 tests were updated because they asserted that UART is unsupported; they now assert
  that a wired terminal is supported and that 9-bit mode stops.

## Limits

- Events occur at instruction boundaries (a few cycles); the receiver's 1/16-bit start-detection
  quantization and the transmitter's up-to-one-bit start delay are not modeled.
- UDRE0/TXC0 timing follows avr8js: UDRE0 stays clear for the whole frame instead of rising as soon
  as the byte moves to the shift register. avr8js's UCSR0A write also cleared RXC0/UDRE0; the bridge
  restores those read-only bits.
- Changing UBRR0 or the frame format mid-frame does not affect a frame already in progress.
- Quasi-static: no edge rates, capacitance or cable effects. Contention is detected, not survived.
- One terminal is the tested configuration; several terminals are handled generically but not
  exercised beyond unit coverage of routing.
