// Renders PNG app icons from public/raven.svg (run: npm run icons)
import { Resvg } from "@resvg/resvg-js";
import { readFileSync, writeFileSync } from "node:fs";

const mark = readFileSync(new URL("../public/raven.svg", import.meta.url), "utf8");
const [vx, vy, vw, vh] = /viewBox="([^"]+)"/.exec(mark)[1].split(/\s+/).map(Number);
const inner = mark.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");

// Square tile with the mark centred; `pad` is the margin as a share of the side.
function tile(size, pad, bg, body = inner) {
  const side = Math.max(vw, vh) / (1 - pad * 2);
  const x = vx - (side - vw) / 2;
  const y = vy - (side - vh) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${x} ${y} ${side} ${side}">
    <rect x="${x}" y="${y}" width="${side}" height="${side}" fill="${bg}"/>${body}</svg>`;
}

const silhouette = inner
  .replace(/fill="#[0-9A-Fa-f]{6}"/g, 'fill="#000"')
  .replace(/stroke="#[0-9A-Fa-f]{6}"/g, 'stroke="transparent"')
  .replace(/<circle[^>]*\/>/, "");

const out = [
  ["icon-192.png", 192, 0.1, "#F3F1F6"],
  ["icon-512.png", 512, 0.1, "#F3F1F6"],
  ["maskable-512.png", 512, 0.2, "#F3F1F6"],
  ["apple-touch-icon.png", 180, 0.1, "#F3F1F6"],
  ["badge-96.png", 96, 0.04, "transparent", silhouette],
];
for (const [name, size, pad, bg, body] of out) {
  const png = new Resvg(tile(size, pad, bg, body), { fitTo: { mode: "width", value: size } }).render().asPng();
  writeFileSync(new URL(`../public/icons/${name}`, import.meta.url), png);
}
console.log("icons written");
