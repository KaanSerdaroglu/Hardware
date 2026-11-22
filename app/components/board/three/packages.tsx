import type { ReactNode } from 'react';
import { Text } from '@react-three/drei';
import silkFontUrl from '@fontsource/atkinson-hyperlegible-mono/files/atkinson-hyperlegible-mono-latin-600-normal.woff?url';
import type { BoardPartGeometry, Pad } from '../../../schemas';
import { Box, Cyl, Mat } from './PartVisual';
import { CastellatedPads, ModelPartBody } from './ModelParts';
import { PART } from './palette';

type Builder = (part: BoardPartGeometry) => ReactNode;

const size = (p: BoardPartGeometry) => ({
  w: p.bounds[2] - p.bounds[0],
  d: p.bounds[3] - p.bounds[1],
  cx: (p.bounds[0] + p.bounds[2]) / 2,
  cy: (p.bounds[1] + p.bounds[3]) / 2,
});

const padByName = (p: BoardPartGeometry, name: string) => p.pads.find((pad) => pad.name === name);

/** Two-terminal chip parts (resistors, capacitors) with tinned end caps along local x. */
function chip(
  len: number,
  wid: number,
  h: number,
  body: string,
  cap = PART.tin,
  along: 'x' | 'y' = 'x',
): Builder {
  return () => {
    const capLen = Math.min(0.35, len * 0.18);
    const w = along === 'x' ? len : wid;
    const d = along === 'x' ? wid : len;
    const capW = along === 'x' ? capLen : wid + 0.02;
    const capD = along === 'x' ? wid + 0.02 : capLen;
    const off = len / 2 - capLen / 2;
    return (
      <>
        <Box w={w} d={d} h={h}>
          <Mat color={body} roughness={0.7} />
        </Box>
        <Box
          x={along === 'x' ? -off : 0}
          y={along === 'y' ? -off : 0}
          w={capW}
          d={capD}
          h={h + 0.02}
          outline={false}
        >
          <Mat color={cap} metalness={0.8} roughness={0.35} />
        </Box>
        <Box
          x={along === 'x' ? off : 0}
          y={along === 'y' ? off : 0}
          w={capW}
          d={capD}
          h={h + 0.02}
          outline={false}
        >
          <Mat color={cap} metalness={0.8} roughness={0.35} />
        </Box>
      </>
    );
  };
}

/** Moulded package with gull-wing legs running from each pad to the body edge. */
function gullWing(bodyW: number, bodyD: number, h: number, pin1 = false): Builder {
  return (part) => {
    const ys = part.pads.map((p) => p.y);
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    return (
      <>
        <Box y={cy} w={bodyW} d={bodyD} h={h}>
          <Mat color={PART.black} roughness={0.75} />
        </Box>
        {pin1 && (
          <Cyl
            x={-bodyW / 2 + 0.45}
            y={cy - bodyD / 2 + 0.45}
            z={h}
            r={0.18}
            h={0.01}
            outline={false}
          >
            <Mat color={PART.marking} />
          </Cyl>
        )}
        {part.pads.map((pad) => {
          if (pad.kind !== 'smd') return null;
          const edge = pad.y > cy ? cy + bodyD / 2 : cy - bodyD / 2;
          const len = Math.abs(pad.y - edge);
          const legW = Math.min(pad.w, 0.5);
          return (
            <Box
              key={pad.name}
              x={pad.x}
              y={(pad.y + edge) / 2}
              w={legW}
              d={len}
              h={0.18}
              outline={false}
            >
              <Mat color={PART.tin} metalness={0.85} roughness={0.35} />
            </Box>
          );
        })}
      </>
    );
  };
}

const femaleHeader: Builder = (part) => {
  const { w, d } = size(part);
  return (
    <>
      <Box w={w} d={d} h={8.5}>
        <Mat color={PART.plastic} roughness={0.8} />
      </Box>
      {part.pads.map((p) => (
        <Box key={p.name} x={p.x} y={p.y} z={8.5} w={0.95} d={0.95} h={0.02} outline={false}>
          <meshBasicMaterial color="#050505" />
        </Box>
      ))}
    </>
  );
};

const maleHeader: Builder = (part) => {
  const { w, d } = size(part);
  return (
    <>
      <Box w={w} d={d} h={2.5}>
        <Mat color={PART.plastic} roughness={0.8} />
      </Box>
      {part.pads.map((p) => (
        <Box key={p.name} x={p.x} y={p.y} z={2.5} w={0.64} d={0.64} h={5.8}>
          <Mat color={PART.pin} metalness={1} roughness={0.3} />
        </Box>
      ))}
    </>
  );
};

const dip28: Builder = (part) => (
  <>
    <Box w={36.4} d={9.0} h={4.0}>
      <Mat color={PART.socket} roughness={0.85} />
    </Box>
    <Box z={4.0} w={35.2} d={6.6} h={3.3}>
      <Mat color={PART.black} roughness={0.7} />
    </Box>
    <Cyl x={-17.6} z={7.0} r={1.0} h={0.3} outline={false}>
      <Mat color={PART.socket} />
    </Cyl>
    {part.pads.map((p: Pad) => (
      <Box
        key={p.name}
        x={p.x}
        y={Math.sign(p.y) * 3.45}
        z={4.2}
        w={0.5}
        d={0.3}
        h={2.2}
        outline={false}
      >
        <Mat color={PART.tin} metalness={0.9} roughness={0.3} />
      </Box>
    ))}
    <Text
      font={silkFontUrl}
      position={[0, 7.32, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
      fontSize={1.7}
      color={PART.marking}
      anchorX="center"
      anchorY="middle"
      raycast={() => null}
    >
      {part.value}
    </Text>
  </>
);

const electrolytic: Builder = () => (
  <>
    <Box w={6.6} d={6.6} h={0.8}>
      <Mat color={PART.plastic} roughness={0.8} />
    </Box>
    <Cyl z={0.8} r={3.15} h={5.4}>
      <Mat color={PART.metal} metalness={0.9} roughness={0.35} />
    </Cyl>
    <Box x={-2.2} z={6.2} w={0.9} d={2.4} h={0.02} outline={false}>
      <Mat color="#20262e" roughness={0.6} />
    </Box>
  </>
);

const smb: Builder = (part) => {
  const c = padByName(part, 'C');
  return (
    <>
      <Box w={4.3} d={3.6} h={2.1}>
        <Mat color={PART.black} roughness={0.8} />
      </Box>
      <Box x={c ? c.x * 0.55 : -1.2} z={2.1} w={0.6} d={3.6} h={0.02} outline={false}>
        <Mat color={PART.marking} />
      </Box>
    </>
  );
};

const minimelf: Builder = (part) => {
  const c = padByName(part, 'C');
  return (
    <>
      <Cyl r={0.8} h={3.5} horizontal>
        <Mat color={PART.glass} roughness={0.25} metalness={0.1} />
      </Cyl>
      <Cyl x={c ? c.x * 0.6 : -1} r={0.82} h={0.5} horizontal outline={false}>
        <Mat color={PART.black} />
      </Cyl>
    </>
  );
};

const led0805: Builder = (part) => {
  const lens = /GREEN/i.test(part.value) ? PART.ledGreen : PART.ledYellow;
  return (
    <>
      <Box w={1.25} d={2.0} h={0.45}>
        <Mat color={PART.led} roughness={0.6} />
      </Box>
      <Box z={0.45} w={1.05} d={1.5} h={0.35}>
        <Mat color={lens} roughness={0.2} opacity={0.85} />
      </Box>
    </>
  );
};

const crystalCan: Builder = (part) => {
  const { w, d } = size(part);
  return (
    <Box w={w} d={d} h={3.5}>
      <Mat color={PART.metal} metalness={0.95} roughness={0.25} />
    </Box>
  );
};

const resonator: Builder = () => (
  <Box w={3.2} d={1.3} h={1.0}>
    <Mat color={PART.resonator} roughness={0.7} />
  </Box>
);

const resistorArray: Builder = (part) => (
  <>
    <Box w={3.2} d={1.6} h={0.45}>
      <Mat color={PART.resistor} roughness={0.7} />
    </Box>
    {part.pads.map((p) => (
      <Box key={p.name} x={p.x} y={Math.sign(p.y) * 0.72} w={0.4} d={0.2} h={0.47} outline={false}>
        <Mat color={PART.tin} metalness={0.85} roughness={0.35} />
      </Box>
    ))}
  </>
);

const qfn32: Builder = () => (
  <>
    <Box w={5} d={5} h={0.9}>
      <Mat color={PART.black} roughness={0.75} />
    </Box>
    <Cyl x={-1.9} y={1.9} z={0.9} r={0.22} h={0.01} outline={false}>
      <Mat color={PART.marking} />
    </Cyl>
  </>
);

const tactSwitch: Builder = () => (
  <>
    <Box w={6.2} d={3.6} h={2.4}>
      <Mat color={PART.metal} metalness={0.85} roughness={0.4} />
    </Box>
    <Cyl z={2.4} r={1.1} h={0.8}>
      <Mat color={PART.black} roughness={0.6} />
    </Cyl>
  </>
);

const barrelJack: Builder = (part) => {
  const { w, d, cx, cy } = size(part);
  return (
    <>
      <Box x={cx} y={cy} w={w} d={d} h={11}>
        <Mat color={PART.plastic} roughness={0.8} />
      </Box>
      <mesh position={[cx, 6.5, -(part.bounds[3] + 0.01)]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[3.2, 3.2, 0.05, 32]} />
        <meshBasicMaterial color="#050505" />
      </mesh>
    </>
  );
};

const usbB: Builder = (part) => {
  const { w, d, cx, cy } = size(part);
  return (
    <>
      <Box x={cx} y={cy} w={w} d={d} h={11}>
        <Mat color={PART.metal} metalness={0.9} roughness={0.3} />
      </Box>
      <mesh position={[cx, 5.5, -(part.bounds[1] - 0.01)]}>
        <boxGeometry args={[8.4, 7.4, 0.05]} />
        <meshBasicMaterial color="#0a0a0a" />
      </mesh>
    </>
  );
};

const generic: Builder = (part) => {
  const { w, d, cx, cy } = size(part);
  return (
    <Box x={cx} y={cy} w={w} d={d} h={1}>
      <Mat color={PART.black} />
    </Box>
  );
};

const BUILDERS: Record<string, Builder> = {
  'DIL28-3': dip28,
  '1X06': femaleHeader,
  '1X08': femaleHeader,
  '1X10': femaleHeader,
  '2X02': maleHeader,
  '2X03': maleHeader,
  'C0603-ROUND': chip(1.6, 0.8, 0.8, PART.ceramic),
  'R0603-ROUND': chip(1.6, 0.8, 0.45, PART.resistor),
  'CT/CN0603': chip(1.6, 0.8, 0.8, PART.varistor),
  '0805': chip(2.0, 1.25, 0.85, PART.black),
  L1812: chip(4.5, 3.2, 1.0, PART.fuse),
  'CHIP-LED0805': led0805,
  PANASONIC_D: electrolytic,
  SMB: smb,
  MINIMELF: minimelf,
  QS: crystalCan,
  RESONATOR: resonator,
  CAY16: resistorArray,
  MLF32: qfn32,
  MSOP08: gullWing(3.0, 3.0, 0.9, true),
  SOT223: gullWing(6.5, 3.5, 1.6),
  'SOT-23': gullWing(2.9, 1.3, 1.0),
  'SOT23-DBV': gullWing(2.9, 1.6, 1.1, true),
  TS42: tactSwitch,
  'POWERSUPPLY_DC-21MM': barrelJack,
  PN61729: usbB,
  SJ: () => null,
  // Drawn from the board maker's own 3D model (the Pico).
  STEP: (p) => <ModelPartBody part={p} />,
  'PICO-PINS': (p) => <CastellatedPads part={p} />,
};

export function PartBody({ part }: { part: BoardPartGeometry }) {
  const build = BUILDERS[part.package] ?? generic;
  return <>{build(part)}</>;
}
