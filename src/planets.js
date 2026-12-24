import * as THREE from "three";

export const PLANETS = [
  { id: "mercury", name: "Merkur", radius: 0.48, orbit: 3.6 },
  { id: "venus", name: "Venus", radius: 0.7, orbit: 4.8 },
  { id: "earth", name: "Erde", radius: 0.74, orbit: 6.1 },
  { id: "mars", name: "Mars", radius: 0.58, orbit: 7.4 },
  { id: "jupiter", name: "Jupiter", radius: 1.25, orbit: 9.4 },
  { id: "saturn", name: "Saturn", radius: 1.05, orbit: 11.4, ring: true },
  { id: "uranus", name: "Uranus", radius: 0.82, orbit: 13.2 },
  { id: "neptune", name: "Neptun", radius: 0.8, orbit: 14.8 },
];

function noise(x, y, seed) {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function tint(r, g, b, sky) {
  if (sky === "alpha") return [Math.min(255, r * 1.08 + 22), Math.min(255, g * 0.86 + 8), b * 0.62];
  if (sky === "trappist") return [Math.min(255, r * 1.15 + 48), g * 0.38, b * 0.28];
  if (sky === "milky") return [r * 0.62, g * 0.7, Math.min(255, b * 1.05 + 18)];
  return [r, g, b];
}

function paint(id, sky) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(512, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 512; x++) {
      const u = x / 512;
      const v = y / 256;
      const n = noise(u * 8, v * 6, id.length);
      const n2 = noise(u * 18, v * 14, id.length + 3);
      let r = 180;
      let g = 180;
      let b = 180;
      if (id === "sun") {
        r = 255;
        g = 140 + n * 90;
        b = 20 + n2 * 50;
        if (n2 > 0.72) {
          r = 210;
          g = 90;
          b = 16;
        }
      } else if (id === "sun-a") {
        r = 255;
        g = 220 + n * 30;
        b = 150 + n2 * 40;
      } else if (id === "sun-red") {
        r = 210 + n * 40;
        g = 36 + n2 * 28;
        b = 18;
      } else if (id === "mercury") {
        const c = 110 + n * 70 + n2 * 30;
        r = c;
        g = c - 6;
        b = c - 12;
      } else if (id === "venus") {
        r = 214 + n * 30;
        g = 176 + n2 * 28;
        b = 110 + n * 20;
      } else if (id === "earth") {
        const land = n > 0.48;
        r = land ? 62 + n2 * 70 : 12;
        g = land ? 128 + n * 50 : 78 + n2 * 30;
        b = land ? 52 : 168 + n * 40;
        if (v < 0.08 || v > 0.92) {
          r = 230;
          g = 236;
          b = 240;
        }
      } else if (id === "mars") {
        r = 168 + n * 50;
        g = 78 + n2 * 30;
        b = 42;
        if (v < 0.07 || v > 0.93) {
          r = 220;
          g = 210;
          b = 200;
        }
      } else if (id === "jupiter") {
        const band = Math.sin(v * 28 + n * 1.4);
        r = 196 + band * 36;
        g = 150 + band * 28;
        b = 104 + band * 16;
        if (Math.abs(u - 0.62) < 0.06 && Math.abs(v - 0.58) < 0.05) {
          r = 176;
          g = 72;
          b = 48;
        }
      } else if (id === "saturn") {
        const band = Math.sin(v * 22);
        r = 214 + band * 18;
        g = 186 + band * 16;
        b = 132 + band * 10;
      } else if (id === "uranus") {
        r = 150 + n * 16;
        g = 206 + n2 * 12;
        b = 210;
      } else if (id === "neptune") {
        r = 40 + n * 20;
        g = 80 + n2 * 24;
        b = 170 + n * 40;
      } else {
        const c = 90 + n * 50;
        r = c;
        g = c - 4;
        b = c - 8;
      }
      const shaded = id.startsWith("sun") ? [r, g, b] : tint(r, g, b, sky);
      const i = (y * 512 + x) * 4;
      image.data[i] = shaded[0];
      image.data[i + 1] = shaded[1];
      image.data[i + 2] = shaded[2];
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

const cache = new Map();

export function planetTexture(id, sky = "solar") {
  const key = id + ":" + sky;
  if (!cache.has(key)) cache.set(key, paint(id, sky));
  return cache.get(key);
}
