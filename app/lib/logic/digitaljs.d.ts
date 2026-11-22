// DigitalJS ships no types; the lab uses only these two classes (see app/lib/logic/circuit.ts).
declare module 'digitaljs' {
  export const Circuit: new (data: unknown, options?: object) => unknown;
  export const HeadlessCircuit: new (data: unknown, options?: object) => unknown;
}
