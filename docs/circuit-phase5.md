# Circuit workspace Phase 5: NPN switching

This delivery connects the existing NPN component to the electrical worker. It adds off/saturated/
limited-drive states, VBE/VCE and dissipation, signed base/collector/emitter currents, and persistent
wiring/overload explanations. Stop for the owner to test and commit; wired UART remains Phase 6.
No dependency, downloaded asset, new mesh or project-format migration was added. Per the owner's
latest instruction, this delivery and subsequent work omit phone-display checks.

## Try it visually

Run `npm run dev`, open **Circuit projects**, and find **Example circuit** below the 3D assembly.
Loading replaces the draft and can be undone; export an existing draft first to keep a separate copy.

1. Load **NPN switch**. The NPN operating-point table starts **Off**, with VCE **5.0000 V**.
   Click **Run circuit**, then **Press Pushbutton**. The LED glows, the state becomes
   **Saturated switch**, VCE is about **0.1163 V**, and LED current is about **3.2512 mA**.
   Release the button: state returns to Off and LED current is zero. Base and collector currents
   have separate rows; emitter current is their sum leaving the transistor.
2. Load **NPN weak base drive**, Run, and press the button. The state is **Limited base drive**,
   and a persistent notice explains the 10:1 switching-drive budget and offers correction hints.
   The LED stays off. Under **Edit component**, choose **Base resistor**, set **Resistance (Ω)**
   to **2200**, then **Save component**. The simulation pauses while retaining CPU/button state;
   the switch becomes saturated. The warning moves to **Resolved simulation diagnostics**.
   Click Run to continue.
3. With that button still pressed, change the base resistor to **10 Ω**. The diagnostics explain
   excessive base/GPIO current and disable Run. **Undo** restores valid readings and Run becomes
   available. The prior fault remains in resolved history.
4. Disconnect the wire from **NPN switch · Emitter** in the wire list. The app reports the loose
   terminal and required ground connection; transistor readings become **Unknown**. Undo fixes it.
5. While running, move or rotate the Uno/parts in Arrange mode. Wires follow and execution
   continues. Reload restores the circuit paused with a fresh CPU and released button.

## Model and provenance

The existing TO-92-style 3D body is a generated illustration; named terminals reference
[onsemi 2N3904/D, rev. 3 October 2024, p. 1](https://www.onsemi.com/pdf/datasheet/2n3904-d.pdf#page=1):
1 Emitter, 2 Base, 3 Collector. Phase 5 adds an **authored teaching electrical profile**, not an
imported manufacturer SPICE model. The PDF was read through the web reader after announcing the
request; no source PDF was saved into the repository.

The coefficients in `app/lib/circuit/electrical/npn.ts` are explicit model choices:

- IB = max(0, (VBE − 0.65 V) / 50 Ω).
- IC = min(10 × IB, max(0, (VCE − 0.1 V) / 2 Ω)).
- IE = IB + IC; power = VBE × IB + VCE × IC.
- Supported topology: grounded emitter, base driven through resistance, resistive collector load,
  with optional LED/diode load branches. The virtual operating envelope is 0–5 V forward operation,
  IB ≤ 5 mA, IC ≤ 50 mA and dissipation ≤ 100 mW. These are app limits, not absolute maximum ratings.

The 10:1 ratio is a conservative saturation-drive budget, **not active-region hFE**. Reference
checks solve resistor-driven cases at IC/IB = 10 mA/1 mA and 50 mA/5 mA. The first produces
VBE 0.70 V / VCE 0.12 V, within the cited 0.65–0.85 V VBE and 0.2 V maximum VCE; the second gives
VBE 0.90 V / VCE 0.20 V, below 0.95 V / 0.3 V maxima. The source specifies pulsed tests (≤300 µs,
≤2% duty). This is a check against those bounds, not a fitted characteristic, continuous-operation
guarantee or amplifier validation.
[onsemi 2N3904/D, p. 2](https://www.onsemi.com/pdf/datasheet/2n3904-d.pdf#page=2)

Limited base drive retains an explicitly approximate switch estimate with a warning. Emitter
followers/resistors, diode-connected arrangements, reverse operation and amplification are outside
the validated profile. No leakage, storage time, capacitance, temperature, breakdown or damage is
simulated. The model cannot distinguish every physically wrong pin assignment; it flags detectable
net/voltage contradictions, not inferred user intent.

An undriven base has no guaranteed voltage without a pull-down. An off collector connected only
through an ideal off diode can likewise lack a unique voltage. Such cases stop with Unknown
transistor readings and an explanation; the solver does not insert hidden conductance. Both examples
include a visible 100 kΩ base pull-down and a 1 kΩ collector load in parallel with the LED plus its
1 kΩ series resistor. This gives startup/off states a defined DC path. The normal base resistor is
2.2 kΩ; the weak-drive example uses 100 kΩ. Both run the existing bundled button firmware on D13,
with the pushbutton on D2.

## Integration and validation

`network.ts` joins all three transistor nodes into the electrical island and includes both BE and CE
branches in KCL, supply accounting, failed-measurement invalidation and the 64-branch budget. Emitter
current is a derived sum, not a third independent solver branch. The existing synchronous GPIO/PWM
and ADC coupling, layout/rewiring semantics and persistent fault history remain in use. Failed
feedback settling also clears transistor operating points. The NPN table links to cited model
assumptions and selects the component in the assembly.

Unit coverage includes off/on/weak-drive equations, saturation reference bounds, terminal-current
conservation, missing/swapped/shorted terminals, base tied to ground, direct GPIO drive, base/collector
current and dissipation limits, floating base/collector behavior, two-branch capacity accounting,
real button firmware, fault correction history and timer PWM independent of display snapshots.
Desktop browser tests exercise both examples, visible operating points and currents, correction,
overload/undo, disconnected-emitter diagnostics and paused reload, alongside existing desktop circuit
regressions. Phone tests are deliberately excluded at the owner's request.

Final validation: 304 unit tests passed (one existing skip); 14 desktop browser tests passed.
Production build, TypeScript, ESLint, content validation, changed-file formatting and the shared
feasibility harness (32 cases / 73 checks) pass. No phone-display checks were run.
