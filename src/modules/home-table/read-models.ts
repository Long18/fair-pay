import { BufferAttribute, BufferGeometry } from "three";

/** name -> [byte offset, vertices, indices, scale] */
export type PackedModels = { h: Record<string, [number, number, number, number]>; d: string };

/** Meshes are stored planar, delta coded and quantised, so everything on the table is under 110 KB compressed. */
export function readModels({ h, d }: PackedModels): Record<string, BufferGeometry> {
  const raw = atob(d);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  const models: Record<string, BufferGeometry> = {};
  for (const [name, [offset, count, indexCount, scale]] of Object.entries(h)) {
    let at = offset;
    const wide = (n: number) => {
      const out = new Int32Array(n);
      let value = 0;
      for (let i = 0; i < n; i++) {
        const z = bytes[at + i] | (bytes[at + n + i] << 8);
        value += z & 1 ? -(z + 1) / 2 : z / 2;
        out[i] = value;
      }
      at += 2 * n;
      return out;
    };
    const narrow = (n: number, signed: boolean) => {
      const out = new Int32Array(n);
      let value = 0;
      for (let i = 0; i < n; i++) {
        value = (value + bytes[at + i]) & 255;
        out[i] = signed && value > 127 ? value - 256 : value;
      }
      at += n;
      return out;
    };
    const position = new Float32Array(count * 3);
    const normal = new Int8Array(count * 3);
    const color = new Uint16Array(count * 3);
    for (let c = 0; c < 3; c++) wide(count).forEach((v, i) => { position[i * 3 + c] = (v / 2047) * scale; });
    for (let c = 0; c < 3; c++) narrow(count, true).forEach((v, i) => { normal[i * 3 + c] = (v / 31) * 127; });
    for (let c = 0; c < 3; c++) narrow(count, false).forEach((v, i) => { color[i * 3 + c] = (v / 63) ** 2 * 65535; });
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(position, 3));
    geometry.setAttribute("normal", new BufferAttribute(normal, 3, true));
    geometry.setAttribute("color", new BufferAttribute(color, 3, true));
    geometry.setIndex(new BufferAttribute(Uint16Array.from(wide(indexCount)), 1));
    models[name] = geometry;
  }
  return models;
}
