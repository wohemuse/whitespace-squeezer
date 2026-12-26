// Whitespace Squeezer: fastest Node 22 normalizer.
//
// Reads the single file in /input (MAKEFUN_INPUT_DIR) and writes the
// normalized text to /output (MAKEFUN_OUTPUT_DIR) with the same id and a
// .out extension. No command-line argument, nothing on stdout.
//
// Rules (from the brief, as pinned down by the bounty):
//   - A blank is a space (0x20) or a tab (0x09), nothing else.
//   - A line ends at LF (0x0A), nowhere else.
//   - Every run of blanks between two other characters of a line becomes
//     one single space. A run at the start or end of a line is removed;
//     a line of blanks alone becomes empty. LFs are kept exactly as they
//     are, including a missing LF at the end of the file.
//   - Every other byte is copied unchanged, in order.
//
// The work is done on raw bytes, not on decoded text: in UTF-8 no
// multi-byte sequence ever contains 0x20, 0x09 or 0x0A, so a byte-order
// mark, a no-break space, U+2028/U+2029, accented letters, CJK and emoji
// all pass through untouched, and a character can never be split by a
// chunk boundary because there are no chunks. One pass, O(n) time, no
// regular expression (a regex that re-scans a 200,000-character run is
// quadratic), output never longer than the input.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const SPACE: number = 0x20;
const TAB: number = 0x09;
const LF: number = 0x0a;

const inputDir: string = process.env.MAKEFUN_INPUT_DIR ?? "/input";
const outputDir: string = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

const names: string[] = readdirSync(inputDir);
const inName: string = names[0];
const outName: string = inName.endsWith(".in")
  ? inName.slice(0, -3) + ".out"
  : inName + ".out";

const buf: Buffer = readFileSync(join(inputDir, inName));
// The output is never longer than the input: a run of blanks becomes at
// most one space, and leading/trailing runs disappear.
const out: Buffer = Buffer.allocUnsafe(buf.length);
let w: number = 0;
let atLineStart: boolean = true;
let pendingSpace: boolean = false;

for (let i: number = 0; i < buf.length; i++) {
  const b: number = buf[i];
  if (b === SPACE || b === TAB) {
    // A blank inside a line: remember it, write one space only if a
    // non-blank character follows on the same line. At a line start it
    // is dropped outright.
    if (!atLineStart) pendingSpace = true;
  } else if (b === LF) {
    // A run at the end of a line is dropped: the pending space dies here.
    pendingSpace = false;
    out[w++] = LF;
    atLineStart = true;
  } else {
    if (pendingSpace) {
      out[w++] = SPACE;
      pendingSpace = false;
    }
    out[w++] = b;
    atLineStart = false;
  }
}

mkdirSync(outputDir, { recursive: true });
writeFileSync(join(outputDir, outName), out.subarray(0, w));
