// A minimal GRIB2 reader for NOAA's GFS cut-outs (NOMADS grib filter). Reads only what the outlook needs:
// each message's discipline, category, parameter, product template, forecast hour, and the first grid
// point's value, for simple packing (template 5.0). Anything else is skipped, never guessed. Pure: no imports.

export type GribField = {
  discipline: number;
  category: number;
  parameter: number;
  /** product template: 0 = at a moment, 8 = accumulated/averaged over a period */
  template: number;
  /** hours from the run: the moment, or the start of the period */
  forecastHour: number;
  /** length of the period in hours (template 8), else 0 */
  periodHours: number;
  value: number | null;
};

const u32 = (b: Uint8Array, o: number) => ((b[o] << 24) >>> 0) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3];
const u16 = (b: Uint8Array, o: number) => (b[o] << 8) + b[o + 1];
/** GRIB2 signed integers are sign-and-magnitude. */
const s16 = (b: Uint8Array, o: number) => (b[o] & 0x80 ? -(((b[o] & 0x7f) << 8) + b[o + 1]) : u16(b, o));
const f32 = (b: Uint8Array, o: number) => new DataView(b.buffer, b.byteOffset + o, 4).getFloat32(0, false);

function readBits(b: Uint8Array, start: number, bitOffset: number, nbits: number): number {
  let v = 0;
  for (let i = 0; i < nbits; i++) {
    const bit = bitOffset + i;
    v = v * 2 + ((b[start + (bit >> 3)] >> (7 - (bit & 7))) & 1);
  }
  return v;
}

export function readGrib(bytes: Uint8Array): GribField[] {
  const out: GribField[] = [];
  let o = 0;
  while (o + 16 <= bytes.length) {
    if (bytes[o] !== 0x47 || bytes[o + 1] !== 0x52 || bytes[o + 2] !== 0x49 || bytes[o + 3] !== 0x42) { o++; continue; } // "GRIB"
    const discipline = bytes[o + 6];
    const len = u32(bytes, o + 8) * 2 ** 32 + u32(bytes, o + 12);
    const end = o + len;
    let p = o + 16;
    let f: Partial<GribField> = { discipline };
    let pack: { tmpl: number; R: number; E: number; D: number; nbits: number } | null = null;
    let bitmap = false;
    while (p + 5 <= end && !(bytes[p] === 0x37 && bytes[p + 1] === 0x37 && bytes[p + 2] === 0x37 && bytes[p + 3] === 0x37)) {
      const sl = u32(bytes, p);
      const sn = bytes[p + 4];
      if (sl < 5) break;
      if (sn === 4) {
        const tmpl = u16(bytes, p + 7);
        f = { discipline, category: bytes[p + 9], parameter: bytes[p + 10], template: tmpl, forecastHour: bytes[p + 17] === 1 ? u32(bytes, p + 18) : NaN, periodHours: 0 };
        // Template 4.8: the time range (octets 50-53 of the section) follows the end-time block.
        if (tmpl === 8 && sl >= 58 && bytes[p + 48] === 1) f.periodHours = u32(bytes, p + 49);
      } else if (sn === 5) {
        const tmpl = u16(bytes, p + 9);
        pack = tmpl === 0 ? { tmpl, R: f32(bytes, p + 11), E: s16(bytes, p + 15), D: s16(bytes, p + 17), nbits: bytes[p + 19] } : { tmpl, R: 0, E: 0, D: 0, nbits: 0 };
      } else if (sn === 6) {
        bitmap = bytes[p + 5] !== 255;
      } else if (sn === 7 && f.category !== undefined) {
        let value: number | null = null;
        if (pack && pack.tmpl === 0 && !bitmap) {
          const x = pack.nbits === 0 ? 0 : readBits(bytes, p + 5, 0, pack.nbits);
          value = (pack.R + x * 2 ** pack.E) / 10 ** pack.D;
        }
        out.push({ ...(f as GribField), value });
      }
      p += sl;
    }
    o = end > o ? end : o + 1;
  }
  return out;
}
