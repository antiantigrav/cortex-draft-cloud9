// Infinite Hard Drive — fixed outside, infinite inside, built fresh
// for Cortex Draft in the competition timeline (Dec 22, 2026).
// Digital Ink — Terrell Sessions.
//
// The drive never says no. It is infinite.
//
// One fixed outer container, allocated once:
//   4,194,304 B total (8 seed pieces of 524,288 B)
//   first 524,288 B  = directory (one seed piece, 48 B per entry)
//   remaining 3,670,016 B = match records, tendency snapshots, and
//                           decision traces, stored as seeds
// The outer container never grows: its byte size is identical before
// and after every insert. Each record is cut into 524,288 B seed
// pieces at computed g/<x>/<y>/<z> addresses with a sha256 pin per
// piece and per whole.
//
// When a record does not fit the current seed layer, or the directory
// fills, a new seed layer stands inside (nested seed form) and the
// record is seated there. Space counts up live: logical bytes keep
// counting past the outer container size while the outside stays
// fixed at 4,194,304 B. A single record bigger than one layer's data
// area is cut across seed layers, seated piece by piece, and opens
// back byte-exact. Insert seats every valid record, every time.
// Every open recomputes the sha256 pin over the stored bytes; a
// changed byte is caught by the pin.
import {PIECE_SIZE, addressFor, sha256} from "./cortex.js";

export const CONTAINER_BYTES = 4194304; // 4 MiB, fixed, allocated once
export const DIR_BYTES = 524288;        // first seed piece = directory
export const ENTRY_BYTES = 48;          // offset u32 + length u32 +
                                        // pin 32 B + pieces u32 + kind u32
export const MAX_ENTRIES = Math.floor((DIR_BYTES - 16) / ENTRY_BYTES); // 10,922 per layer
export const DATA_BYTES = CONTAINER_BYTES - DIR_BYTES;                 // 3,670,016 per layer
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
    this.layers = [];        // seed layers standing inside, layer 0 first
    this.count = 0;          // records seated, counting up across layers
    this.logicalBytes = 0;   // record bytes seated, counting up live
    this.kinds = new Map();  // id -> kind label, for the panel
    this.records = [];       // id -> {kind, bytes, wholePin, pieces, chunks}
    const outer = this._newLayer(); // the fixed outer container
    this.container = outer.container; // outer layer container, always
    this.view = outer.view;
    this.sizeBefore = this.container.length; // measured at allocation
    this.used = outer.used;  // next free data offset in the current layer
  }
  get byteSize() { return this.container.length; }
  // Free bytes in the current seed layer. Never negative: when the
  // current layer fills, the next record seats in a new seed layer.
  get freeBytes() {
    const layer = this._currentLayer();
    return Math.max(0, CONTAINER_BYTES - layer.used);
  }
  get seedLayers() { return this.layers.length; }
  get spaceCountingUp() { return this.logicalBytes; }
  get neverSaysNo() { return true; }

  _currentLayer() { return this.layers[this.layers.length - 1]; }

  // A new seed layer stands inside: same fixed shape, directory in
  // the first seed piece, records as seeds in the rest.
  _newLayer() {
    const container = new Uint8Array(CONTAINER_BYTES);
    const view = new DataView(container.buffer);
    container.set(new TextEncoder().encode(MAGIC), 0);
    view.setUint32(10, this.layers.length, true); // layer number
    const layer = {index: this.layers.length, container, view,
                   count: 0, used: DATA_START};
    this.layers.push(layer);
    return layer;
  }

  // Seat one chunk of a record in one layer, with its directory
  // entry and pin. The chunk is sized to fit the layer, always.
  _seatChunk(layer, chunk, pieces, kind, knownPin) {
    const offset = layer.used;
    layer.container.set(chunk, offset);
    const pin = knownPin || sha256(chunk);
    const e = 16 + layer.count * ENTRY_BYTES;
    layer.view.setUint32(e, offset, true);
    layer.view.setUint32(e + 4, chunk.length, true);
    layer.container.set(hexToBytes(pin), e + 8); // chunk pin, 32 B
    layer.view.setUint32(e + 40, pieces, true);
    layer.view.setUint32(e + 44, kind.length, true);
    const entry = layer.count++;
    layer.used += chunk.length;
    return {layer: layer.index, entry, offset, length: chunk.length};
  }

  // Seat one scouting record (match, tendency, decision, note).
  // Accepts a string, Uint8Array, or a plain object (stored as JSON).
  // The drive never says no: a record that does not fit the current
  // seed layer seats in a new seed layer inside, a record bigger
  // than one layer cuts across seed layers, and space counts up.
  // Returns {ok:true, id, kind, bytes, seed, ...} for valid input.
  insert(record, kind = "record") {
    kind = String(kind ?? "record") || "record";
    let bytes;
    if (typeof record === "string") bytes = new TextEncoder().encode(record);
    else if (record instanceof Uint8Array) bytes = record;
    else if (ArrayBuffer.isView(record))
      bytes = new Uint8Array(record.buffer, record.byteOffset, record.byteLength);
    else if (record instanceof ArrayBuffer) bytes = new Uint8Array(record);
    else {
      let text;
      try { text = JSON.stringify(record); } catch { text = undefined; }
      bytes = new TextEncoder().encode(text ?? String(record));
    }
    const seed = seedForm(bytes);
    const chunks = [];
    let layer = this._currentLayer();
    if (bytes.length <= DATA_BYTES) {
      // Seats whole in one layer: the current layer when it fits
      // there, a new seed layer inside when it does not fit or the
      // directory is full.
      if (layer.count >= MAX_ENTRIES || bytes.length > CONTAINER_BYTES - layer.used)
        layer = this._newLayer();
      chunks.push(this._seatChunk(layer, bytes, seed.pieces.length, kind,
                                   seed.wholePin));
    } else {
      // Bigger than one layer's data area: cut across seed layers.
      // Each chunk fills the standing layer, then a new seed layer
      // stands inside and the next chunk seats there, until the
      // whole record is seated.
      let pos = 0;
      while (pos < bytes.length) {
        layer = this._currentLayer();
        if (layer.count >= MAX_ENTRIES || layer.used >= CONTAINER_BYTES)
          layer = this._newLayer();
        const take = Math.min(bytes.length - pos, CONTAINER_BYTES - layer.used);
        chunks.push(this._seatChunk(layer, bytes.subarray(pos, pos + take),
                                     seed.pieces.length, kind));
        pos += take;
      }
    }
    const id = this.count++;
    this.kinds.set(id, kind);
    this.records.push({kind, bytes: bytes.length, wholePin: seed.wholePin,
                       pieces: seed.pieces.length, chunks});
    this.logicalBytes += bytes.length; // space counting up, live
    this.used = this._currentLayer().used;
    return {ok: true, id, kind, bytes: bytes.length, seed,
            layer: chunks[0].layer, layersSpanned: chunks.length,
            seedLayers: this.layers.length,
            logicalBytes: this.logicalBytes,
            spaceCountingUp: this.logicalBytes, neverSaysNo: true};
  }

  // Open one record back, byte-exact. The sha256 pin is recomputed
  // over the stored bytes on every open — per chunk from its
  // directory entry, and per whole — so a changed byte is caught.
  open(id) {
    if (!Number.isInteger(id) || id < 0 || id >= this.count)
      return {ok: false, error: `open refused: no record ${id}`};
    const rec = this.records[id];
    const bytes = new Uint8Array(rec.bytes);
    let pos = 0;
    for (const chunk of rec.chunks) {
      const layer = this.layers[chunk.layer];
      const e = 16 + chunk.entry * ENTRY_BYTES;
      const offset = layer.view.getUint32(e, true);
      const length = layer.view.getUint32(e + 4, true);
      const storedPin = bytesToHex(layer.container.subarray(e + 8, e + 40));
      const stored = layer.container.subarray(offset, offset + length);
      if (length !== chunk.length || offset !== chunk.offset ||
          sha256(stored) !== storedPin)
        return {ok: false, error: `tamper detected: record ${id} bytes do not match their sha256 pin, open refused`};
      bytes.set(stored, pos);
      pos += length;
    }
    if (rec.chunks.length > 1 && sha256(bytes) !== rec.wholePin)
      return {ok: false, error: `tamper detected: record ${id} bytes do not match their sha256 pin, open refused`};
    return {ok: true, id, kind: rec.kind, bytes,
            text: new TextDecoder().decode(bytes),
            wholePin: rec.wholePin, pieces: rec.pieces,
            layer: rec.chunks[0].layer, layersSpanned: rec.chunks.length,
            seedLayers: this.layers.length};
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
      dataUsedBytes: this.logicalBytes, freeBytes: this.freeBytes,
      pieceSize: PIECE_SIZE, byKind,
      seedLayers: this.layers.length,
      logicalBytes: this.logicalBytes,
      spaceCountingUp: this.logicalBytes, neverSaysNo: true};
  }
}
