// Infinite Hard Drive tests — fixed container under scouting/draft.
// Digital Ink — Terrell Sessions. Run: node tests/test_drive.mjs
import assert from "node:assert";
import {readFileSync} from "node:fs";
import {FixedDrive, seedForm, CONTAINER_BYTES, DIR_BYTES, DATA_BYTES,
        MAX_ENTRIES} from "../app/drive.js";
import {sha256, PIECE_SIZE} from "../app/cortex.js";
import {tendency} from "../app/draft.js";
import {sampleMatches} from "../app/sample-data.js";
let n = 0; const t = (name, fn) => { fn(); n++; console.log("ok -", name); };

// Deterministic scouting records: the 48 synthetic matches, cycled
// with a fresh id per insert, stored exactly as the app stores them.
const base = sampleMatches();
const scoutingRecord = i => ({kind: "match", seq: i,
  ...base[i % base.length], id: `scout-${i}`});
const recordBytes = i => new TextEncoder().encode(JSON.stringify(scoutingRecord(i)));

t("container allocated once at fixed size, sized for scouting", () => {
  const d = new FixedDrive();
  assert.equal(CONTAINER_BYTES, 4194304);
  assert.equal(d.byteSize, 4194304);
  assert.equal(DIR_BYTES, 524288);
  assert.equal(DATA_BYTES, 3670016);
  assert.equal(MAX_ENTRIES, 10922);
  assert.equal(d.freeBytes, 3670016);
  assert.equal(d.stats().sizeIdentical, true);});

t("match record stored as seed, opens back byte-exact", () => {
  const d = new FixedDrive();
  const r = d.insert(scoutingRecord(0), "match");
  assert.equal(r.ok, true); assert.equal(r.id, 0);
  assert.equal(r.seed.pieces.length, 1);
  assert.equal(r.seed.pieces[0].address, "g/0/0/0");
  assert.equal(r.seed.wholePin, sha256(recordBytes(0)));
  const o = d.open(0);
  assert.equal(o.ok, true); assert.equal(o.kind, "match");
  assert.deepEqual(o.bytes, recordBytes(0));
  assert.equal(JSON.parse(o.text).team, base[0].team);});

t("tendency snapshot stored as seed, opens back byte-exact", () => {
  const d = new FixedDrive();
  const snap = {kind: "tendency", ...tendency(base, "Sample Bravo")};
  const r = d.insert(snap, "tendency");
  assert.equal(r.ok, true);
  const o = d.open(r.id);
  assert.equal(o.ok, true);
  assert.deepEqual(JSON.parse(o.text), snap);
  assert.equal(JSON.parse(o.text).picks[0].games, snap.games);});

const drive = new FixedDrive();
const sizeBefore = drive.byteSize;
const N = 10000;
const expected = Array.from({length: N}, (_, i) => recordBytes(i));
const totalBytes = expected.reduce((s, b) => s + b.length, 0);
let accepted = 0;
for (let i = 0; i < N; i++) {
  const r = drive.insert(scoutingRecord(i), "match");
  if (r.ok && r.id === i) accepted++;
}

t("10,000 scouting inserts accepted in order", () => {
  assert.equal(accepted, N);
  assert.equal(drive.count, N);
  assert.equal(drive.stats().byKind.match, N);});

t("container byte size identical before/after 10,000 inserts", () => {
  assert.equal(sizeBefore, 4194304);
  assert.equal(drive.byteSize, sizeBefore);
  assert.equal(drive.stats().sizeIdentical, true);
  assert.equal(drive.stats().dataUsedBytes, totalBytes);
  assert.ok(totalBytes <= DATA_BYTES);});

t("10,000/10,000 opens byte-exact, pin-verified", () => {
  let exact = 0;
  for (let i = 0; i < N; i++) {
    const o = drive.open(i);
    if (o.ok && o.bytes.length === expected[i].length &&
        o.bytes.every((b, j) => b === expected[i][j])) exact++;
  }
  assert.equal(exact, N);
  const v = drive.verifyOpens();
  assert.equal(v.opensVerified, N); assert.equal(v.refused, 0);
  assert.equal(v.allVerified, true);});

t("overflow refused plainly, no partial write", () => {
  const countBefore = drive.count, usedBefore = drive.used;
  const over = drive.insert(new Uint8Array(drive.freeBytes + 1).fill(0x41), "match");
  assert.equal(over.ok, false);
  assert.match(over.error, /^overflow refused:/);
  assert.equal(drive.count, countBefore);
  assert.equal(drive.used, usedBefore);
  assert.equal(drive.byteSize, CONTAINER_BYTES);
  const last = drive.open(N - 1);
  assert.equal(last.ok, true);
  assert.deepEqual(last.bytes, expected[N - 1]);});

t("exact fill accepted, one byte past full refused", () => {
  const d = new FixedDrive();
  const fill = d.insert(new Uint8Array(d.freeBytes).fill(0x42), "match");
  assert.equal(fill.ok, true);
  assert.equal(d.freeBytes, 0);
  assert.equal(d.byteSize, CONTAINER_BYTES);
  const oneMore = d.insert(new Uint8Array([0x43]), "match");
  assert.equal(oneMore.ok, false);
  assert.match(oneMore.error, /^overflow refused:/);
  assert.equal(d.count, 1);
  const o = d.open(0);
  assert.equal(o.ok, true); assert.equal(o.bytes.length, DATA_BYTES);});

t("large record cuts into seed pieces at computed addresses", () => {
  const d = new FixedDrive();
  const big = new Uint8Array(PIECE_SIZE * 2 + 17).fill(0x78);
  const r = d.insert(big, "match");
  assert.equal(r.ok, true);
  assert.equal(r.seed.pieces.length, 3);
  assert.deepEqual(r.seed.pieces.map(p => p.bytes), [524288, 524288, 17]);
  assert.deepEqual(r.seed.pieces.map(p => p.address),
                   ["g/0/0/0", "g/1/0/0", "g/2/0/0"]);
  const o = d.open(0);
  assert.equal(o.ok, true); assert.deepEqual(o.bytes, big);
  assert.equal(sha256(o.bytes), r.seed.wholePin);
  assert.equal(seedForm(big).wholePin, r.seed.wholePin);});

t("flipped byte detected on open, restored byte opens again", () => {
  const victim = 5000;
  const entryAt = 16 + victim * 48;
  const offset = drive.view.getUint32(entryAt, true);
  drive.container[offset] ^= 0xff; // flip one stored byte
  const bad = drive.open(victim);
  assert.equal(bad.ok, false);
  assert.match(bad.error, /^tamper detected:/);
  drive.container[offset] ^= 0xff; // put the byte back
  const good = drive.open(victim);
  assert.equal(good.ok, true);
  assert.deepEqual(good.bytes, expected[victim]);});

t("open past the last record refused plainly", () => {
  const o = drive.open(N + 1);
  assert.equal(o.ok, false);
  assert.match(o.error, /^open refused:/);
  assert.equal(drive.byteSize, CONTAINER_BYTES);});

t("directory full refused plainly at 10,922 records", () => {
  const d = new FixedDrive();
  for (let i = 0; i < MAX_ENTRIES; i++)
    assert.equal(d.insert("x", "note").ok, true);
  const over = d.insert("x", "note");
  assert.equal(over.ok, false);
  assert.match(over.error, /^overflow refused: directory full at 10922/);
  assert.equal(d.count, MAX_ENTRIES);
  assert.equal(d.byteSize, CONTAINER_BYTES);});

t("app face uses the drive and shows the panel", () => {
  const app = readFileSync(new URL("../app/app.js", import.meta.url), "utf8");
  const html = readFileSync(new URL("../app/index.html", import.meta.url), "utf8");
  assert.match(app, /from "\.\/drive\.js"/);
  assert.match(app, /new FixedDrive\(\)/);
  assert.match(app, /driveInsert\("match"/);
  assert.match(app, /driveInsert\("tendency"/);
  assert.match(app, /verifyOpens\(\)/);
  assert.match(html, /id="driveStats"/);
  assert.match(html, /Infinite Hard Drive/);});

console.log(`${n} tests PASS`);
