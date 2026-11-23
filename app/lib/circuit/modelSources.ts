import type { ComponentKind } from '../../schemas/circuit';

/** Mechanical references only. No manufacturer meshes or electrical models are redistributed. */
export const MODEL_SOURCES: Record<
  ComponentKind,
  { description: string; title: string; url?: string }
> = {
  uno: {
    description:
      'Existing generated Uno assembly from official Arduino CAD. Package bodies and underside details use the explorer’s documented approximations.',
    title: 'Arduino UNO Rev3 schematic, p. 1',
    url: 'datasheets/arduino-uno-rev3-schematic.pdf#page=1',
  },
  breadboard: {
    description:
      'Software-defined v1 breadboard: 50 × 84 × 8 mm, 2.54 mm hole pitch, 7.62 mm between E and F. Its 400 contacts retain the Phase 2 connectivity. This is not a BusBoard product or manufacturer model.',
    title: 'Virtual breadboard v1 specification',
  },
  resistor: {
    description:
      'Generated axial outline referencing the Vishay MRS25 body envelope, approximately 6.5 × 2.5 mm. Leads are formed to a virtual 10.16 mm insertion span. No color-band value is implied.',
    title: 'Vishay MRS16/MRS25, dimensions p. 2 (07-Mar-2016)',
    url: 'https://www.vishay.com/docs/28724/mrs16m25.pdf#page=2',
  },
  led: {
    description:
      'Generated 5 mm LED outline referencing TLDR5800, with 2.54 mm lead spacing. The selectable colors are visual settings, not claims about this red part’s electrical characteristics. Anode and cathode stay explicitly named.',
    title: 'Vishay TLDR5800, package p. 4 (16-Mar-2015)',
    url: 'https://www.vishay.com/docs/83004/tldr5800.pdf#page=4',
  },
  diode: {
    description:
      'Generated DO-35 outline referencing the Vishay 1N4148: 3.4 mm body length and up to 1.75 mm diameter. The band marks the cathode. Leads are formed to a virtual 7.62 mm insertion span.',
    title: 'Vishay 1N4148, package p. 3 (07-Nov-2024)',
    url: 'https://www.vishay.com/docs/81857/1n4148.pdf#page=3',
  },
  npn: {
    description:
      'Simplified generated TO-92 outline referencing onsemi 2N3904. Named leads follow that reference: 1 emitter, 2 base, 3 collector. Our formed lead tips use 2.54 mm spacing; this is not a universal TO-92 pinout.',
    title: 'onsemi 2N3904, pinout p. 1; packages pp. 7–8 (Oct-2024 rev. 3)',
    url: 'https://www.onsemi.com/pdf/datasheet/2n3904-d.pdf#page=1',
  },
  pushbutton: {
    description:
      'Generated 6 mm tactile-button outline referencing B3F-1000. Our v1 formed footprint is 7.62 × 5.08 mm, adapted for the virtual breadboard, not the manufacturer’s PCB footprint. Existing logical pairs 1–2 and 3–4 are preserved.',
    title: 'Omron B3F, package drawings p. 7',
    url: 'https://components.omron.com/us-en/system/files/2023-01/datasheet_pdf/A070-E1.pdf#page=7',
  },
  potentiometer: {
    description:
      'Generated square trimmer outline referencing the 9.53 mm Bourns 3386 body. The v1 triangular formed footprint is software-defined; A and B are the ends and Wiper is the movable contact. It is not manufacturing CAD for a specific 3386 suffix.',
    title: 'Bourns 3386, dimensions and wiper diagram p. 2',
    url: 'https://www.bourns.com/docs/product-datasheets/3386.pdf#page=2',
  },
  uart: {
    description:
      'Purpose-built virtual UART instrument, with TX, RX and GND terminals. Its appearance is generated; it communicates only through its wired terminals (Phase 6 logic-level specification).',
    title: 'Virtual instrument',
  },
  junction: {
    description:
      'Purpose-built virtual connection point. Several wires can share its named terminal; visual crossings elsewhere do not connect.',
    title: 'Virtual junction',
  },
};
