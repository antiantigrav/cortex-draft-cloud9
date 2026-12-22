// Infinite Hard Drive — fixed-outside / infinite-inside, built fresh
// for Cortex Draft in the competition timeline (Dec 22, 2026).
// Digital Ink — Terrell Sessions.
//
// One fixed container, allocated once, sized for scouting data:
//   4,194,304 B total (8 seed pieces of 524,288 B)
//   first 524,288 B  = directory (one seed piece, 48 B per entry)
//   remaining 3,670,016 B = match records, tendency snapshots, and
//                           decision traces, stored as seeds
// The container never grows: its byte size is identical before and
// after every insert. Each record is cut into 524,288 B seed pieces
// at computed g/<x>/<y>/<z> addresses with a sha256 pin per piece and
// per whole. Overflow is refused plainly, before any byte is written,
// so a refused insert leaves no partial write. Every open recomputes
// the sha256 pin over the stored bytes; a changed byte is refused.
import {PIECE_SIZE, addressFor, sha256} from "./cortex.js";

export const CONTAINER_BYTES = 4194304; // 4 MiB, fixed, allocated once
export const DIR_BYTES = 524288;        // first seed piece = directory
export const ENTRY_BYTES = 48;          // offset u32 + length u32 +
                                        // whole pin 32 B + pieces u32 + kind u32
export const MAX_ENTRIES = Math.floor((DIR_BYTES - 16) / ENTRY_BYTES); // 10,922
export const DATA_BYTES = CONTAINER_BYTES - DIR_BYTES;                 // 3,670,016
const DATA_START = DIR_BYTES;
const MAGIC = "DIGITALINK"; // 10 bytes in the directory header

const hexToBytes = hex => {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
};
const bytesToHex = bytes =>
  [...bytes].map(b => b.toString(16).padStart(2, "0")).join("");

// Cut bytes into seed form: pieces with computed addresses and pins.
export function seedForm(bytes) {
  const pieces = [];
  for (let i = 0, n = 0; ; i += PIECE_SIZE, n++) {
    const s = bytes.subarray(i, i + PIECE_SIZE);
    pieces.push({address: addressFor(n), bytes: s.length, pin: sha256(s)});
    if (i + PIECE_SIZE >= bytes.length) break;
  }
  return {pieceSize: PIECE_SIZE, pieces, wholePin: sha256(bytes),
          totalBytes: bytes.length};
}

export class FixedDrive {
  constructor() {
    this.container = new Uint8Array(CONTAINER_BYTES); // allocated once
    this.view = new DataView(this.container.buffer);
    this.container.set(new TextEncoder().encode(MAGIC), 0);
    this.sizeBefore = this.container.length; // measured at allocation
    this.count = 0;          // inserts standing in the directory
    this.used = DATA_START;  // next free data offset
    this.kinds = new Map();  // id -> kind label, for the panel
  }
  get byteSize() { return this.container.length; }
  get freeBytes() { return CONTAINER_BYTES - this.used; }

  // Seat one scouting record (match, tendency, decision, note).
  // Accepts a string, Uint8Array, or a plain object (stored as JSON).
  // Returns {ok:true, id, kind, bytes, seed} or a plain refusal.
  insert(record, kind = "record") {
    const bytes = typeof record === "string" ? new TextEncoder().encode(record)
      : record instanceof Uint8Array ? record
      : new TextEncoder().encode(JSON.stringify(record));
    if (this.count >= MAX_ENTRIES)
      return {ok: false, error: `overflow refused: directory full at ${MAX_ENTRIES} records, nothing written`};
    if (bytes.length > this.freeBytes)
      return {ok: false, error: `overflow refused: record of ${bytes.length} B does not fit in ${this.freeBytes} B free, nothing written`};
    const seed = seedForm(bytes);
    const offset = this.used;
    this.container.set(bytes, offset);
    const e = 16 + this.count * ENTRY_BYTES;
    this.view.setUint32(e, offset, true);
    this.view.setUint32(e + 4, bytes.length, true);
    this.container.set(hexToBytes(seed.wholePin), e + 8); // whole pin, 32 B
    this.view.setUint32(e + 40, seed.pieces.length, true);
    this.view.setUint32(e + 44, kind.length, true);
    this.used += bytes.length;
    const id = this.count++;
    this.kinds.set(id, kind);
    return {ok: true, id, kind, bytes: bytes.length, seed};
  }

  // Open one record back. The sha256 pin is recomputed over the stored
  // bytes on every open; a changed byte is refused plainly.
  open(id) {
    if (!Number.isInteger(id) || id < 0 || id >= this.count)
      return {ok: false, error: `open refused: no record ${id}`};
    const e = 16 + id * ENTRY_BYTES;
    const offset = this.view.getUint32(e, true);
    const length = this.view.getUint32(e + 4, true);
    const storedPin = bytesToHex(this.container.subarray(e + 8, e + 40));
    const bytes = this.container.subarray(offset, offset + length);
    if (sha256(bytes) !== storedPin)
      return {ok: false, error: `tamper detected: record ${id} bytes do not match their sha256 pin, open refused`};
    const copy = new Uint8Array(bytes);
    return {ok: true, id, kind: this.kinds.get(id) || "record",
            bytes: copy, text: new TextDecoder().decode(copy),
            wholePin: storedPin, pieces: this.view.getUint32(e + 40, true)};
  }

  // Open every record and count the byte-exact, pin-verified opens.
  verifyOpens() {
    let verified = 0, refused = 0;
    for (let i = 0; i < this.count; i++)
      (this.open(i).ok ? verified++ : refused++);
    return {inserts: this.count, opensVerified: verified, refused,
            allVerified: refused === 0};
  }

  stats() {
    const byKind = {};
    for (const k of this.kinds.values()) byKind[k] = (byKind[k] || 0) + 1;
    return {containerBytes: this.byteSize, sizeBefore: this.sizeBefore,
      sizeIdentical: this.byteSize === this.sizeBefore,
      directoryBytes: DIR_BYTES, maxEntries: MAX_ENTRIES,
      dataBytes: DATA_BYTES, inserts: this.count,
      dataUsedBytes: this.used - DATA_START, freeBytes: this.freeBytes,
      pieceSize: PIECE_SIZE, byKind};
  }
}
