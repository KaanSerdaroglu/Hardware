/**
 * Turns Yosys's log (and a few checks Yosys does not make) into messages for the editor:
 * a line to mark, a plain-English explanation from content/logic/messages.json where one
 * exists, and always Yosys's own words.
 */

/** Every message the lab can explain; the content checker requires a text for each. */
export const MESSAGE_IDS = [
  'missing-semicolon',
  'unexpected-end',
  'syntax',
  'undeclared',
  'unknown-module',
  'multiple-drivers',
  'logic-loop',
  'latch',
  'testbench',
  'blocking-in-clocked',
] as const;
export type MessageId = (typeof MESSAGE_IDS)[number];

export interface Diagnostic {
  severity: 'error' | 'warning' | 'note';
  /** 1-based line in the editor, when one is known. */
  line?: number;
  /** The plain-English explanation, if this is a mistake the lab knows. */
  message?: MessageId;
  /** Yosys's message as it printed it, or the lab's own note. */
  text: string;
}

/** The source with comments blanked out, keeping every line and column where it was. */
export function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '))
    .replace(/\/\/[^\n]*/g, (c) => ' '.repeat(c.length));
}

/** A line that can end a statement or open a block without a semicolon. */
const ENDS_CLEAN = /([;,(){}:]|\bbegin|\bend|\bendcase|\belse|\bendmodule)\s*$/;

/** The last non-blank line before `line` (1-based), if it is missing its semicolon. */
function missingSemicolonBefore(lines: string[], line: number): number | undefined {
  for (let i = line - 2; i >= 0; i--) {
    const text = lines[i]!.trim();
    if (!text) continue;
    // A module's port list needs its semicolon even though it ends in ")".
    if (/^module\b/.test(text)) return /\)\s*$/.test(text) ? i + 1 : undefined;
    if (ENDS_CLEAN.test(text) || /^(always|if|else|case|for)\b/.test(text)) return undefined;
    return i + 1;
  }
  return undefined;
}

const lineOf = (lines: string[], re: RegExp) => {
  const i = lines.findIndex((l) => re.test(l));
  return i < 0 ? undefined : i + 1;
};

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Yosys writes names with a leading backslash, and hierarchical ones as `\m.\q`. */
const plainName = (s: string) => s.replace(/^.*\.\\?/, '').replace(/^\\/, '');

/** Reads Yosys's log. */
function fromLog(log: string, lines: string[]): Diagnostic[] {
  const out: Diagnostic[] = [];
  const rows = log.split('\n');
  for (let r = 0; r < rows.length; r++) {
    const raw = rows[r]!;
    const row = raw.trim();
    if (!row) continue;
    const at = /^top\.v:(\d+):\s*/.exec(row);
    const line = at ? Number(at[1]) : undefined;
    const body = at ? row.slice(at[0].length) : row;

    if (body.startsWith('ERROR:')) {
      const text = row;
      if (/expecting ';'/.test(body)) {
        out.push({
          severity: 'error',
          line: missingSemicolonBefore(lines, line ?? 1) ?? line,
          message: 'missing-semicolon',
          text,
        });
      } else if (/unexpected end of file/.test(body)) {
        out.push({ severity: 'error', line: lines.length, message: 'unexpected-end', text });
      } else if (/syntax error/.test(body)) {
        const before = line ? missingSemicolonBefore(lines, line) : undefined;
        out.push(
          before
            ? { severity: 'error', line: before, message: 'missing-semicolon', text }
            : { severity: 'error', line, message: 'syntax', text },
        );
      } else if (/is not part of the design/.test(body)) {
        const mod = /Module `\\?([\w$]+)'/.exec(body)?.[1];
        out.push({
          severity: 'error',
          line: mod ? lineOf(lines, new RegExp(`^\\s*${escape(mod)}\\s+\\w+\\s*\\(`)) : undefined,
          message: 'unknown-module',
          text,
        });
      } else {
        out.push({ severity: 'error', line, text });
      }
      continue;
    }

    if (!body.startsWith('Warning:')) continue;
    // Some warnings list their details on the indented lines that follow.
    const details: string[] = [];
    while (r + 1 < rows.length && /^\s+\S/.test(rows[r + 1]!)) details.push(rows[++r]!.trim());
    const text = [row, ...details].join('\n');
    const sourceLine = (s: string) => {
      const m = /top\.v:(\d+)/.exec(s);
      return m ? Number(m[1]) : undefined;
    };

    if (/is implicitly declared/.test(body)) {
      out.push({ severity: 'warning', line, message: 'undeclared', text });
    } else if (/Latch inferred for signal/.test(body)) {
      out.push({ severity: 'warning', line: sourceLine(body), message: 'latch', text });
    } else if (/multiple conflicting drivers for/.test(body)) {
      // Yosys may name the signal after whatever it was merged with, so look for the name the
      // source assigns in two places; mark the second.
      const name = /drivers for ([^\s:]+)/.exec(body)?.[1];
      const twice =
        assignedTwice(lines) ?? (name ? assignments(lines, plainName(name))[1] : undefined);
      out.push({ severity: 'warning', line: twice, message: 'multiple-drivers', text });
    } else if (/found logic loop/.test(body)) {
      out.push({
        severity: 'warning',
        line: details.map(sourceLine).find(Boolean),
        message: 'logic-loop',
        text,
      });
    } else {
      // Yosys's own words, with the line it names (or the line declaring the wire it names).
      const wire = /Wire [\w$]+\.\\?([\w$]+) is used but has no driver/.exec(body)?.[1];
      out.push({
        severity: 'warning',
        line:
          line ??
          sourceLine(body) ??
          (wire ? lineOf(lines, new RegExp(`\\b${escape(wire)}\\b`)) : undefined),
        text,
      });
    }
  }
  return out;
}

/** Lines (1-based) that assign `name`: `assign name =`, `name <=` or `name =`. */
function assignments(lines: string[], name: string): number[] {
  const re = new RegExp(`(^|[^\\w.$])${escape(name)}\\s*(\\[[^\\]]*\\])?\\s*<?=(?!=)`);
  return lines.flatMap((l, i) => (re.test(l.replace(/==|!=|>=/g, '  ')) ? [i + 1] : []));
}

/** The second place a signal is assigned, if one is assigned by two statements or blocks. */
function assignedTwice(lines: string[]): number | undefined {
  // Which "unit" each line belongs to: each assign is its own; an always block is one.
  const unit: number[] = [];
  let u = 0;
  let inAlways = false;
  let depth = 0;
  lines.forEach((l, i) => {
    if (/\balways\b/.test(l)) {
      u++;
      inAlways = true;
      depth = 0;
    } else if (!inAlways) u++;
    unit[i] = u;
    if (inAlways) {
      depth +=
        (l.match(/\b(begin|case)\b/g) ?? []).length - (l.match(/\b(end|endcase)\b/g) ?? []).length;
      if (depth <= 0 && /;/.test(l)) inAlways = false;
    }
  });
  const firstUnit = new Map<string, number>();
  for (let i = 0; i < lines.length; i++) {
    const m =
      /^\s*(?:assign\s+)?(?:(?:if|else|case)\b[^;]*?\)?\s*)?([A-Za-z_][\w$]*)\s*(?:\[[^\]]*\])?\s*<?=(?!=)/.exec(
        lines[i]!.replace(/==|!=|>=/g, '  '),
      );
    if (!m) continue;
    const name = m[1]!;
    const seen = firstUnit.get(name);
    if (seen === undefined) firstUnit.set(name, unit[i]!);
    else if (seen !== unit[i]) return i + 1;
  }
  return undefined;
}

const TESTBENCH = /\binitial\b|#\s*\d|\$(display|monitor|write|finish|stop|time|strobe)\b/;

/** Checks Yosys does not make: test-bench code it ignores, and `=` in clocked blocks. */
function fromSource(lines: string[]): Diagnostic[] {
  const out: Diagnostic[] = [];
  const tb = lines.findIndex((l) => TESTBENCH.test(l));
  if (tb >= 0)
    out.push({
      severity: 'warning',
      line: tb + 1,
      message: 'testbench',
      text: `Line ${tb + 1} has test-bench code, which the lab does not build.`,
    });

  // Statements inside `always @(posedge …)` / `@(negedge …)` blocks.
  for (let i = 0; i < lines.length; i++) {
    if (!/\balways\s*@\s*\(\s*(posedge|negedge)\b/.test(lines[i]!)) continue;
    let depth = 0;
    let started = false;
    for (let j = i; j < lines.length; j++) {
      const l = j === i ? lines[j]!.replace(/^.*?@\s*\([^)]*\)/, '') : lines[j]!;
      const opens = (l.match(/\b(begin|case)\b/g) ?? []).length;
      const closes = (l.match(/\b(end|endcase)\b/g) ?? []).length;
      if (/[\w\])]\s*=(?!=)/.test(l.replace(/<=|==|!=|>=/g, '  ')) && !/\bfor\s*\(/.test(l)) {
        out.push({
          severity: 'warning',
          line: j + 1,
          message: 'blocking-in-clocked',
          text: `Line ${j + 1} uses = inside a clocked always block.`,
        });
        break;
      }
      depth += opens - closes;
      if (opens) started = true;
      if ((started && depth <= 0) || (!started && /;/.test(l))) break;
    }
  }
  return out;
}

/**
 * Everything to tell the learner about one build. `top` is the module Yosys built, when it did;
 * `reason` why the circuit could not be made although Yosys finished.
 */
export function diagnose(
  source: string,
  log: string,
  { top, reason }: { top?: string; reason?: string } = {},
): Diagnostic[] {
  const lines = stripComments(source).split('\n');
  const found = [...fromLog(log, lines), ...fromSource(lines)];
  if (reason && !found.some((d) => d.severity === 'error')) {
    // The netlist was refused: the warning that explains it becomes the error.
    const cause = found.find((d) => d.message === 'multiple-drivers' || d.message === 'logic-loop');
    if (cause) {
      cause.severity = 'error';
      cause.text += `\n${reason}`;
    } else found.push({ severity: 'error', text: `The circuit could not be drawn: ${reason}` });
  }
  const modules = [...stripComments(source).matchAll(/^\s*module\s+([\w$]+)/gm)].map((m) => m[1]!);
  if (top && modules.length > 1)
    found.push({
      severity: 'note',
      line: lineOf(lines, new RegExp(`^\\s*module\\s+${escape(top)}\\b`)),
      text: `This file has ${modules.length} modules; the lab builds and shows ${top}, the one no other module uses.`,
    });
  // One entry per mistake and line; errors first, then by line.
  const seen = new Set<string>();
  const order = { error: 0, warning: 1, note: 2 };
  return found
    .filter((d) => {
      const k = `${d.message ?? d.text}@${d.line}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => order[a.severity] - order[b.severity] || (a.line ?? 0) - (b.line ?? 0));
}
