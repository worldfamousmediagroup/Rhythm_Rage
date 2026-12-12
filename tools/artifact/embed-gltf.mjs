// Converts every .glb under a build folder into a self-contained JSON glTF
// (`name.gltf.json`, binary buffer embedded as a base64 data URI) and removes the
// .glb. Used for hosts that serve JSON but not .glb files (the claude.ai artifact
// preview). Build with VITE_MODEL_FORMAT=gltf-json so the game asks for these files.
import { readFileSync, writeFileSync, unlinkSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2] ?? 'dist';
const walk = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
for (const file of walk(root).filter((f) => f.endsWith('.glb'))) {
  const b = readFileSync(file);
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error(`${file}: not a GLB`);
  let off = 12;
  let json = null, bin = null;
  while (off < b.length) {
    const len = b.readUInt32LE(off), type = b.readUInt32LE(off + 4);
    const chunk = b.subarray(off + 8, off + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(chunk.toString('utf8'));
    else if (type === 0x004e4942) bin = chunk;
    off += 8 + len;
  }
  if (!json) throw new Error(`${file}: no JSON chunk`);
  if (bin && json.buffers?.[0] && !json.buffers[0].uri) json.buffers[0].uri = 'data:application/octet-stream;base64,' + bin.toString('base64');
  const out = file.replace(/\.glb$/, '.gltf.json');
  writeFileSync(out, JSON.stringify(json));
  unlinkSync(file);
  console.log(`${file} -> ${out} (${(statSync(out).size / 1e6).toFixed(1)} MB)`);
}
