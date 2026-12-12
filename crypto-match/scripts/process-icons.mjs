// Converts AI-generated icons (drawn on pure black) into transparent WebP images.
// Usage: node scripts/process-icons.mjs <srcDir> <outDir> [size]
import sharp from 'sharp';
import { mkdirSync, readdirSync } from 'node:fs';
import { basename, extname, join } from 'node:path';

const [src = 'art-src', out = 'public/assets', sizeArg = '160'] = process.argv.slice(2);
const SIZE = Number(sizeArg);
mkdirSync(out, { recursive: true });

for (const file of readdirSync(src).filter((f) => /\.(jpe?g|png)$/i.test(f))) {
  const { data, info } = await sharp(join(src, file))
    .resize(SIZE, SIZE)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const rgba = Buffer.alloc(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) {
    const r = data[i * info.channels];
    const g = data[i * info.channels + 1];
    const b = data[i * info.channels + 2];
    const m = Math.max(r, g, b);
    // Brightness is treated as coverage over black, then un-premultiplied so glows fade softly.
    const a = Math.min(1, Math.max(0, (m - 18) / 110));
    const k = a > 0 ? 1 / Math.max(a, m / 255) : 0;
    rgba[i * 4] = Math.min(255, r * k);
    rgba[i * 4 + 1] = Math.min(255, g * k);
    rgba[i * 4 + 2] = Math.min(255, b * k);
    rgba[i * 4 + 3] = Math.round(a * 255);
  }
  const name = basename(file, extname(file));
  await sharp(rgba, { raw: { width: SIZE, height: SIZE, channels: 4 } })
    .webp({ quality: 85, alphaQuality: 90, effort: 6 })
    .toFile(join(out, `${name}.webp`));
  console.log('wrote', join(out, `${name}.webp`));
}
