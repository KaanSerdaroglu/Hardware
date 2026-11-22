import { describe, expect, it } from 'vitest';
import { blankNonCode, findFunctions, sketchToCpp } from '../../app/lib/compile/sketch';

describe('turning a sketch into C++', () => {
  it('declares every function before the first definition, with #line for each', () => {
    const src =
      'const int LED = 13;\n\nvoid setup() {\n  blinkTimes(2);\n}\n\nvoid loop() {}\n\nvoid blinkTimes(int n) {\n}\n';
    expect(sketchToCpp(src, '/sketch/sketch.ino')).toBe(
      [
        '#include <Arduino.h>',
        '#line 1 "/sketch/sketch.ino"',
        'const int LED = 13;',
        '',
        '#line 3 "/sketch/sketch.ino"',
        'void setup();',
        '#line 7 "/sketch/sketch.ino"',
        'void loop();',
        '#line 9 "/sketch/sketch.ino"',
        'void blinkTimes(int n);',
        '#line 3 "/sketch/sketch.ino"',
        'void setup() {',
        '  blinkTimes(2);',
        '}',
        '',
        'void loop() {}',
        '',
        'void blinkTimes(int n) {',
        '}',
        '',
      ].join('\n'),
    );
  });

  it('ignores braces in comments and strings, and keeps lines', () => {
    const src = '// a { in a comment\nconst char *s = "}{";\n/* {\n} */\n';
    const blank = blankNonCode(src);
    expect(blank.split('\n')).toHaveLength(src.split('\n').length);
    expect(blank).not.toMatch(/[{}]/);
    expect(findFunctions(src).prototypes).toEqual([]);
  });

  it('leaves out structs, initialisers, interrupt routines and functions already declared', () => {
    const src = [
      'struct Point { int x; int y; };',
      'int table[] = { 1, 2, 3 };',
      'int add(int a, int b);',
      'ISR(TIMER0_COMPA_vect) {',
      '}',
      'int add(int a, int b) { return a + b; }',
      'unsigned long Point_len(const Point &p) {',
      '  if (p.x) { return 1; }',
      '  return 0;',
      '}',
    ].join('\n');
    expect(findFunctions(src).prototypes.map((p) => p.text)).toEqual([
      'unsigned long Point_len(const Point &p);',
    ]);
  });

  it('leaves functions with default arguments for the learner to declare', () => {
    expect(findFunctions('void wait(int ms = 10) {\n  delay(ms);\n}\n').prototypes).toEqual([]);
  });

  it('handles a signature over several lines and a sketch with no functions', () => {
    const { prototypes, firstLine } = findFunctions('void show(int a,\n          int b)\n{\n}\n');
    expect(prototypes).toEqual([{ text: 'void show(int a, int b);', line: 1 }]);
    expect(firstLine).toBe(1);
    expect(sketchToCpp('int x;', '/s.ino')).toBe(
      '#include <Arduino.h>\n#line 1 "/s.ino"\nint x;\n',
    );
  });
});
