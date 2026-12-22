// Infinite Hard Drive tests — fixed outer container, never says no:
// past-full inserts seat into a new seed layer, space counts up.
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

t("past-full insert ok, seats into a new seed layer, never says no", () => {
  const countBefore = drive.count;
  // Past the free space left, and enough more that the space counting
  // up passes the outer container size itself.
  const overBytes = new Uint8Array(
    drive.freeBytes + (CONTAINER_BYTES - DATA_BYTES) + 1).fill(0x41);
  const over = drive.insert(overBytes, "match");
  assert.equal(over.ok, true);
  assert.equal(over.id, countBefore);
  assert.equal(drive.count, countBefore + 1);
  assert.equal(drive.byteSize, CONTAINER_BYTES);
  assert.equal(drive.byteSize, sizeBefore);
  const s = drive.stats();
  assert.equal(s.containerBytes, 4194304);
  assert.equal(s.sizeBefore, 4194304);
  assert.equal(s.sizeIdentical, true);
  assert.equal(s.neverSaysNo, true);
  assert.ok(s.seedLayers >= 2, `seedLayers counts up past full: ${s.seedLayers}`);
  assert.ok(s.spaceCountingUp > s.containerBytes,
    `spaceCountingUp ${s.spaceCountingUp} > container ${s.containerBytes}`);
  assert.ok(s.logicalBytes >= totalBytes + overBytes.length,
    `logicalBytes ${s.logicalBytes} counts every byte seated`);
  const seated = drive.open(over.id);
  assert.equal(seated.ok, true);
  assert.deepEqual(seated.bytes, overBytes);
  const last = drive.open(N - 1);
  assert.equal(last.ok, true);
  assert.deepEqual(last.bytes, expected[N - 1]);
  const v = drive.verifyOpens();
  assert.equal(v.opensVerified, drive.count);
  assert.equal(v.refused, 0);
  assert.equal(v.allVerified, true);});

t("exact fill accepted, one byte past full also accepted", () => {
  const d = new FixedDrive();
  const fillBytes = new Uint8Array(d.freeBytes).fill(0x42);
  const fill = d.insert(fillBytes, "match");
  assert.equal(fill.ok, true);
  assert.equal(d.byteSize, CONTAINER_BYTES);
  const oneMore = d.insert(new Uint8Array([0x43]), "match");
  assert.equal(oneMore.ok, true);
  assert.equal(oneMore.id, 1);
  // Keep seating until the space counting up passes the outer
  // container size itself: DATA + 1 + DIR = container + 1.
  const countingUp = d.insert(
    new Uint8Array(CONTAINER_BYTES - DATA_BYTES).fill(0x44), "match");
  assert.equal(countingUp.ok, true);
  assert.equal(countingUp.id, 2);
  assert.equal(d.count, 3);
  assert.equal(d.byteSize, CONTAINER_BYTES);
  const s = d.stats();
  assert.equal(s.containerBytes, 4194304);
  assert.equal(s.sizeBefore, 4194304);
  assert.equal(s.sizeIdentical, true);
  assert.equal(s.neverSaysNo, true);
  assert.ok(s.seedLayers >= 2, `seedLayers counts up past full: ${s.seedLayers}`);
  assert.ok(s.spaceCountingUp > s.containerBytes,
    `spaceCountingUp ${s.spaceCountingUp} > container ${s.containerBytes}`);
  assert.ok(s.logicalBytes > CONTAINER_BYTES,
    `logicalBytes ${s.logicalBytes} counts past the outer container`);
  const o = d.open(0);
  assert.equal(o.ok, true); assert.equal(o.bytes.length, DATA_BYTES);
  assert.deepEqual(o.bytes, fillBytes);
  const past = d.open(1);
  assert.equal(past.ok, true);
  assert.deepEqual(past.bytes, new Uint8Array([0x43]));
  const up = d.open(2);
  assert.equal(up.ok, true);
  assert.equal(up.bytes.length, CONTAINER_BYTES - DATA_BYTES);
  assert.ok(up.bytes.every(b => b === 0x44));
  const v = d.verifyOpens();
  assert.equal(v.opensVerified, 3);
  assert.equal(v.refused, 0);
  assert.equal(v.allVerified, true);});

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

t("past directory-full count keeps counting up, never says no", () => {
  const d = new FixedDrive();
  for (let i = 0; i < MAX_ENTRIES; i++)
    assert.equal(d.insert("x", "note").ok, true);
  assert.equal(d.count, MAX_ENTRIES);
  const PAST = 100;
  for (let i = 0; i < PAST; i++) {
    const r = d.insert("x", "note");
    assert.equal(r.ok, true);
    assert.equal(r.id, MAX_ENTRIES + i);
  }
  assert.equal(d.count, MAX_ENTRIES + PAST);
  // A container-sized record past directory-full seats too, and the
  // space counting up passes the outer container size itself.
  const bigBytes = new Uint8Array(CONTAINER_BYTES).fill(0x45);
  const big = d.insert(bigBytes, "note");
  assert.equal(big.ok, true);
  assert.equal(big.id, MAX_ENTRIES + PAST);
  assert.equal(d.count, MAX_ENTRIES + PAST + 1);
  assert.equal(d.byteSize, CONTAINER_BYTES);
  const s = d.stats();
  assert.equal(s.containerBytes, 4194304);
  assert.equal(s.sizeBefore, 4194304);
  assert.equal(s.sizeIdentical, true);
  assert.equal(s.neverSaysNo, true);
  assert.ok(s.seedLayers >= 2,
    `seedLayers counts up past directory full: ${s.seedLayers}`);
  assert.ok(s.spaceCountingUp > s.containerBytes,
    `spaceCountingUp ${s.spaceCountingUp} > container ${s.containerBytes}`);
  assert.ok(s.logicalBytes >= MAX_ENTRIES + PAST,
    `logicalBytes ${s.logicalBytes} counts every record seated`);
  const past = d.open(MAX_ENTRIES + PAST - 1);
  assert.equal(past.ok, true);
  assert.equal(past.text, "x");
  const bigOpen = d.open(big.id);
  assert.equal(bigOpen.ok, true);
  assert.deepEqual(bigOpen.bytes, bigBytes);
  const v = d.verifyOpens();
  assert.equal(v.opensVerified, MAX_ENTRIES + PAST + 1);
  assert.equal(v.refused, 0);
  assert.equal(v.allVerified, true);});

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
