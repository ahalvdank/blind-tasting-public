import { mkdirSync } from 'node:fs';
import sharp from 'sharp';

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#faf7f2"/>
  <path d="M160 130h192l-15 120c-6 48-39 77-81 77s-75-29-81-77z" fill="none" stroke="#5a1a2e" stroke-width="18" stroke-linejoin="round"/>
  <path d="M183 228h146l-4 23c-7 39-34 61-69 61s-62-22-69-61z" fill="#5a1a2e"/>
  <path d="M256 327v65m-81 0h162" fill="none" stroke="#5a1a2e" stroke-width="18" stroke-linecap="round"/>
</svg>`;

mkdirSync('public/icons', { recursive: true });
for (const [size, name] of [[192, 'icon-192.png'], [512, 'icon-512.png'], [180, 'apple-touch-icon.png']]) {
  await sharp(Buffer.from(svg)).resize(size, size).png().toFile(`public/icons/${name}`);
}
