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
//
// Speed: the space a blank run may owe is written the moment the run is
// seen, so the hot path for an ordinary byte is a single store with no
// test for a pending space. A space can only stand in the output where a
// non-blank character follows it on the same line, so a space found just
// before a line end, or at the very end of the file, is necessarily that
// speculative one and is erased by stepping the write position back.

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
const n: number = buf.length;
let w: number = 0;
let atLineStart: boolean = true;

for (let i: number = 0; i < n; i++) {
  const b: number = buf[i];
  if (b === SPACE || b === TAB) {
    // Inside a line, a blank run owes one space: write it now, once per
    // run. At a line start the run is dropped outright.
    if (!atLineStart && out[w - 1] !== SPACE) out[w++] = SPACE;
  } else if (b === LF) {
    // A space just before a line end can only be the speculative one
    // from a trailing run: erase it.
    if (out[w - 1] === SPACE) w--;
    out[w++] = LF;
    atLineStart = true;
  } else {
    out[w++] = b;
    atLineStart = false;
  }
}
// Same at the end of the file: a trailing run with no LF after it leaves
// a speculative space as the last byte.
if (out[w - 1] === SPACE) w--;

mkdirSync(outputDir, { recursive: true });
writeFileSync(join(outputDir, outName), out.subarray(0, w));
