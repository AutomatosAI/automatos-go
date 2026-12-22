// The manifest inside a built Android app, for scan-apk.mjs: an APK's Android binary XML (UTF-8 or
// UTF-16 string pool, resource map, typed values) or an AAB's aapt2 protobuf XmlNode, each read into
// one list of elements. Attributes are found by resource id as well as by name (a release build can
// strip names). AAB fields from aapt2's Resources.proto (AOSP main, Dec 2026): XmlNode {element 1};
// XmlElement {name 3, attribute 4, child 5}; XmlAttribute {namespace_uri 1, name 2, value 3,
// resource_id 5, compiled_item 6}; Item {ref 1, prim 7}; Reference {id 2}; Primitive
// {int_decimal_value 6, int_hexadecimal_value 7, boolean_value 8}. Node's built-ins only.

import { Buffer } from 'node:buffer';

/** A scan that cannot run: bad arguments, not a ZIP this reader supports, no manifest (exit 2). */
export class ScanError extends Error {}

export const ANDROID_NS = 'http://schemas.android.com/apk/res/android';
/** android.R.attr ids: how an attribute is found when a release build strips its name. */
export const ATTR = Object.freeze({
  name: 0x01010003,
  debuggable: 0x0101000f,
  targetSdkVersion: 0x01010270,
  maxSdkVersion: 0x01010271,
  allowBackup: 0x01010280,
  usesCleartextTraffic: 0x010104ec,
  networkSecurityConfig: 0x01010527,
});
const NO_INDEX = 0xffffffff;

const CHUNK = Object.freeze({ pool: 0x0001, xml: 0x0003, start: 0x0102, end: 0x0103, ids: 0x0180 });
const TYPE = Object.freeze({ ref: 0x01, string: 0x03, dec: 0x10, hex: 0x11, bool: 0x12 });

/** A UTF-8 pool string's length field: one byte, or two when the high bit is set. */
function utf8Length(chunk, at) {
  const first = chunk[at];
  return first & 0x80 ? [((first & 0x7f) << 8) | chunk[at + 1], 2] : [first, 1];
}

function poolString(chunk, at, utf8) {
  if (utf8) {
    const [, charsSize] = utf8Length(chunk, at);
    const [bytes, bytesSize] = utf8Length(chunk, at + charsSize);
    const from = at + charsSize + bytesSize;
    return chunk.toString('utf8', from, from + bytes);
  }
  const first = chunk.readUInt16LE(at);
  const long = (first & 0x8000) !== 0;
  const length = long ? ((first & 0x7fff) << 16) | chunk.readUInt16LE(at + 2) : first;
  const from = at + (long ? 4 : 2);
  return chunk.toString('utf16le', from, from + length * 2);
}

function stringPool(chunk) {
  const headerSize = chunk.readUInt16LE(2);
  const utf8 = (chunk.readUInt32LE(16) & 0x100) !== 0;
  const start = chunk.readUInt32LE(20);
  return Array.from({ length: chunk.readUInt32LE(8) }, (_, index) =>
    poolString(chunk, start + chunk.readUInt32LE(headerSize + index * 4), utf8),
  );
}

function typedValue(type, data, raw, strings) {
  if (type === TYPE.bool) return data !== 0;
  if (type === TYPE.dec || type === TYPE.hex) return data | 0;
  if (type === TYPE.ref) return { ref: data };
  if (raw !== NO_INDEX) return strings[raw] ?? '';
  return type === TYPE.string ? (strings[data] ?? '') : { type, data };
}

function binaryAttr(chunk, at, doc) {
  const name = chunk.readUInt32LE(at + 4);
  const [raw, data] = [chunk.readUInt32LE(at + 8), chunk.readUInt32LE(at + 16)];
  return {
    ns: doc.strings[chunk.readUInt32LE(at)] ?? '',
    name: doc.strings[name] ?? '',
    id: doc.ids[name] ?? 0,
    value: typedValue(chunk[at + 15], data, raw, doc.strings),
  };
}

function startElement(chunk, doc) {
  const ext = chunk.readUInt16LE(2);
  const first = ext + chunk.readUInt16LE(ext + 8);
  const size = chunk.readUInt16LE(ext + 10);
  const attrs = Array.from({ length: chunk.readUInt16LE(ext + 12) }, (_, index) =>
    binaryAttr(chunk, first + index * size, doc),
  );
  return { name: doc.strings[chunk.readUInt32LE(ext + 4)] ?? '', depth: doc.depth, attrs };
}

const words = (chunk, from) =>
  Array.from({ length: (chunk.length - from) >> 2 }, (_, i) => chunk.readUInt32LE(from + i * 4));

function readChunk(chunk, doc) {
  const type = chunk.readUInt16LE(0);
  if (type === CHUNK.pool) return { ...doc, strings: stringPool(chunk) };
  if (type === CHUNK.ids) return { ...doc, ids: words(chunk, chunk.readUInt16LE(2)) };
  if (type === CHUNK.start) {
    return { ...doc, elements: [...doc.elements, startElement(chunk, doc)], depth: doc.depth + 1 };
  }
  return type === CHUNK.end ? { ...doc, depth: doc.depth - 1 } : doc;
}

/**
 * The elements of an Android binary XML document, in order, each with its depth (0 = the root).
 * @returns {{ name: string, depth: number, attrs: { ns: string, name: string, id: number, value: unknown }[] }[]}
 */
export function parseBinaryXml(bytes) {
  if (bytes.length < 8 || bytes.readUInt16LE(0) !== CHUNK.xml) {
    throw new ScanError('AndroidManifest.xml is not Android binary XML');
  }
  let doc = { strings: [], ids: [], elements: [], depth: 0 };
  for (let at = bytes.readUInt16LE(2), size = 0; at + 8 <= bytes.length; at += size) {
    size = bytes.readUInt32LE(at + 4);
    if (size < 8 || at + size > bytes.length) {
      throw new ScanError(`AndroidManifest.xml: a bad chunk at byte ${at}`);
    }
    doc = readChunk(bytes.subarray(at, at + size), doc);
  }
  return doc.elements;
}

const NOT_PROTOBUF = 'the AAB manifest is not valid protobuf';

/** A varint's low 32 bits (all this reader needs: tags, lengths, uint32, int32, bool). */
function readVarint(bytes, at) {
  let value = 0n;
  for (let index = at; index < bytes.length && index < at + 10; index += 1) {
    value |= BigInt(bytes[index] & 0x7f) << BigInt(7 * (index - at));
    if ((bytes[index] & 0x80) === 0) return [Number(BigInt.asUintN(32, value)), index + 1];
  }
  throw new ScanError(`${NOT_PROTOBUF} (a varint runs off)`);
}

function protoValue(bytes, at, wire) {
  if (wire === 0) {
    const [value, next] = readVarint(bytes, at);
    return { value, next };
  }
  if (wire === 2) {
    const [length, from] = readVarint(bytes, at);
    return { bytes: bytes.subarray(from, from + length), next: from + length };
  }
  if (wire === 1 || wire === 5) return { next: at + (wire === 1 ? 8 : 4) };
  throw new ScanError(`${NOT_PROTOBUF} (wire type ${wire})`);
}

/**
 * One protobuf message's fields in order: varints as numbers, length-delimited fields as bytes.
 * @returns {{ no: number, value?: number, bytes?: Buffer }[]}
 */
export function protoFields(bytes) {
  const fields = [];
  for (let at = 0; at < bytes.length;) {
    const [key, from] = readVarint(bytes, at);
    const { next, ...field } = protoValue(bytes, from, key & 7);
    if (next > bytes.length) throw new ScanError(`${NOT_PROTOBUF} (a field runs off)`);
    fields.push({ no: key >>> 3, ...field });
    at = next;
  }
  return fields;
}

const fieldOf = (fields, no) => fields.find((field) => field.no === no);
const textOf = (fields, no) => fieldOf(fields, no)?.bytes?.toString('utf8') ?? '';

/** An Item's value: a reference, a boolean or an int; a string Item leaves the attribute's text. */
function itemValue(bytes) {
  const fields = protoFields(bytes);
  const ref = fieldOf(fields, 1)?.bytes;
  if (ref) return { ref: fieldOf(protoFields(ref), 2)?.value ?? 0 };
  const prim = protoFields(fieldOf(fields, 7)?.bytes ?? Buffer.alloc(0));
  const boolean = fieldOf(prim, 8);
  if (boolean) return boolean.value !== 0;
  const int = fieldOf(prim, 6) ?? fieldOf(prim, 7);
  return int ? int.value | 0 : undefined;
}

function protoAttr(bytes) {
  const fields = protoFields(bytes);
  const item = fieldOf(fields, 6)?.bytes;
  const [ns, name, id] = [textOf(fields, 1), textOf(fields, 2), fieldOf(fields, 5)?.value ?? 0];
  return { ns, name, id, value: (item && itemValue(item)) ?? textOf(fields, 3) };
}

/** aapt2's proto XmlNode tree's elements, in order. @returns {ReturnType<typeof parseBinaryXml>} */
export function parseProtoXml(bytes) {
  const walk = (node, depth) => {
    const element = fieldOf(protoFields(node), 1)?.bytes;
    if (!element) return [];
    const fields = protoFields(element);
    const attrs = fields.filter((field) => field.no === 4).map((field) => protoAttr(field.bytes));
    const children = fields.filter((field) => field.no === 5);
    const self = { name: textOf(fields, 3), depth, attrs };
    return [self, ...children.flatMap((child) => walk(child.bytes, depth + 1))];
  };
  const elements = walk(bytes, 0);
  if (elements.length === 0) throw new ScanError('the AAB manifest holds no element');
  return elements;
}

/** An attribute by resource id or name: an android: one when `id` is given, else a bare one. */
export function attrOf(element, name, id) {
  return element?.attrs.find((attr) =>
    id === undefined
      ? attr.name === name && attr.ns === ''
      : attr.id === id || (attr.name === name && attr.ns === ANDROID_NS),
  );
}
