/**
 * Turns a sketch (.ino) into the C++ file the compiler sees, as the Arduino tools do: include
 * Arduino.h first, and declare every function before the first one is defined, so a sketch can
 * call a function written further down. `#line` directives keep error messages and the line
 * table pointing at the learner's own lines.
 */

export interface Prototype {
  /** The declaration, e.g. "void blink(int times);". */
  text: string;
  /** Line of the function's definition. */
  line: number;
}

/**
 * Blanks out comments, strings and character literals (keeping line breaks and length), so the
 * scanner below only sees code.
 */
export function blankNonCode(src: string): string {
  let out = '';
  let i = 0;
  const blank = (s: string) => s.replace(/[^\n]/g, ' ');
  while (i < src.length) {
    const two = src.slice(i, i + 2);
    let end: number;
    if (two === '//') {
      end = src.indexOf('\n', i);
      if (end < 0) end = src.length;
    } else if (two === '/*') {
      end = src.indexOf('*/', i + 2);
      end = end < 0 ? src.length : end + 2;
    } else if (src[i] === '"' || src[i] === "'") {
      const q = src[i];
      end = i + 1;
      while (end < src.length && src[end] !== q && src[end] !== '\n')
        end += src[end] === '\\' ? 2 : 1;
      end = Math.min(end + 1, src.length);
    } else {
      out += src[i];
      i++;
      continue;
    }
    out += blank(src.slice(i, end));
    i = end;
  }
  // Preprocessor lines (and their continuations) are not code either.
  return out.replace(/^[ \t]*#(?:[^\n]*\\\n)*[^\n]*/gm, blank);
}

const KEYWORDS = new Set([
  'if',
  'for',
  'while',
  'switch',
  'return',
  'sizeof',
  'catch',
  'do',
  'else',
]);

/** The functions a sketch defines at the top level, in order, with their definitions' lines. */
export function findFunctions(src: string): { prototypes: Prototype[]; firstLine: number | null } {
  const code = blankNonCode(src);
  const prototypes: Prototype[] = [];
  const declared = new Set<string>();
  let firstLine: number | null = null;
  let depth = 0;
  // Where the current top-level statement began.
  let start = 0;
  const lineAt = (at: number) => src.slice(0, at).split('\n').length;
  for (let i = 0; i < code.length; i++) {
    const c = code[i];
    if (c === '{') {
      if (depth === 0) {
        const head = code.slice(start, i);
        const m = /([A-Za-z_][\w:<>,\s*&~]*?)\b([A-Za-z_]\w*)\s*\(([^()]*)\)\s*(const\s*)?$/.exec(
          head.trim().replace(/\s+/g, ' '),
        );
        const stmt = head.trim();
        if (
          m &&
          !KEYWORDS.has(m[2]!) &&
          !/^(?:struct|class|union|enum|namespace|template|typedef|extern\s+"C")\b/.test(stmt) &&
          !stmt.includes('=')
        ) {
          const name = m[2]!;
          const at = start + head.search(/\S/);
          const line = lineAt(at);
          firstLine ??= line;
          // Default arguments may only be given once, so such a function is left to the learner
          // to declare; a function the learner already declared keeps their declaration.
          if (!declared.has(name) && !/=/.test(m[3]!))
            prototypes.push({ text: `${stmt.replace(/\s+/g, ' ')};`, line });
          declared.add(name);
        }
      }
      depth++;
    } else if (c === '}') {
      depth = Math.max(0, depth - 1);
      if (depth === 0) start = i + 1;
    } else if (c === ';' && depth === 0) {
      // A declaration the sketch wrote itself, e.g. "int add(int a, int b);".
      const m = /\b([A-Za-z_]\w*)\s*\([^()]*\)\s*(const\s*)?$/.exec(code.slice(start, i).trim());
      if (m && !KEYWORDS.has(m[1]!)) declared.add(m[1]!);
      start = i + 1;
    }
  }
  return { prototypes, firstLine };
}

/** The C++ the compiler receives for a sketch whose virtual path is `path`. */
export function sketchToCpp(src: string, path: string): string {
  const { prototypes, firstLine } = findFunctions(src);
  const at = (n: number) => `#line ${n} "${path}"\n`;
  const text = src.endsWith('\n') ? src : `${src}\n`;
  if (firstLine === null || prototypes.length === 0) return `#include <Arduino.h>\n${at(1)}${text}`;
  const lines = text.split('\n');
  const before = lines.slice(0, firstLine - 1).join('\n');
  const after = lines.slice(firstLine - 1).join('\n');
  return (
    `#include <Arduino.h>\n${at(1)}${before}${before ? '\n' : ''}` +
    prototypes.map((p) => `${at(p.line)}${p.text}\n`).join('') +
    `${at(firstLine)}${after}`
  );
}
