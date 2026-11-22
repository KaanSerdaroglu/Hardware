import { z } from 'zod';

const Sha256 = z.string().regex(/^[0-9a-f]{64}$/);

/** One file of the in-browser compiler (a tool's JavaScript or WebAssembly, or the sysroot). */
const CompilerFileSchema = z.object({
  file: z.string().min(1),
  bytes: z.number().int(),
  sha256: Sha256,
});

/** An Arduino library the browser can link: its header, include folder and precompiled objects. */
const CompilerLibrarySchema = z.object({
  name: z.string().min(1),
  /** The header a sketch includes to use it ("SPI.h"). */
  header: z.string().min(1),
  /** Include folder in the virtual file system. */
  include: z.string().min(1),
  /** Precompiled objects, in the order arduino-cli links them. */
  objects: z.array(z.string().min(1)),
});

/**
 * public/compiler/manifest.json: what the browser compiler is made of. The tools come from
 * tools/compiler/build.sh, the sysroot (headers, libraries, Arduino's precompiled core) from
 * tools/build-compiler-sysroot.ts.
 */
export const CompilerManifestSchema = z.object({
  /** avr-gcc release whose sources and patches the tools are built from. */
  toolchain: z.string().min(1),
  emsdk: z.string().min(1),
  core: z.string().min(1),
  /** Extra flags, the same as the demos are built with (see content/sketches/manifest.json). */
  flags: z.string(),
  tools: z.object({
    cc1plus: z.object({ js: CompilerFileSchema, wasm: CompilerFileSchema }),
    as: z.object({ js: CompilerFileSchema, wasm: CompilerFileSchema }),
    ld: z.object({ js: CompilerFileSchema, wasm: CompilerFileSchema }),
  }),
  sysroot: CompilerFileSchema.extend({
    /** [path in the virtual file system, offset in the sysroot file, length]. */
    files: z.array(z.tuple([z.string().min(1), z.number().int(), z.number().int()])),
  }),
  libraries: z.array(CompilerLibrarySchema),
});

export type CompilerManifest = z.infer<typeof CompilerManifestSchema>;
export type CompilerLibrary = z.infer<typeof CompilerLibrarySchema>;
