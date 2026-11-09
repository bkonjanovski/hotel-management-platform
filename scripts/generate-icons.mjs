import sharp from "sharp";
import { readFile } from "node:fs/promises";
const source = await readFile("public/icons/icon.svg", "utf8");
await Promise.all([
  sharp(Buffer.from(source))
    .resize(192, 192)
    .png()
    .toFile("public/icons/icon-192.png"),
  sharp(Buffer.from(source))
    .resize(512, 512)
    .png()
    .toFile("public/icons/icon-512.png"),
  sharp(Buffer.from(source.replace('rx="112"', 'rx="0"')))
    .resize(512, 512)
    .png()
    .toFile("public/icons/maskable-512.png"),
  sharp(Buffer.from(source.replace('rx="112"', 'rx="0"')))
    .resize(180, 180)
    .png()
    .toFile("public/icons/apple-touch-icon.png"),
]);
console.log(
  "Generated standard, maskable and Apple icons from the source SVG.",
);
