import { PLANETS } from "./planets.js";

export function place(map) {
  const files = map.files || [];
  const edges = map.edges || [];
  const depth = new Map(files.map((file) => [file.path, 0]));
  const start = map.entry;
  const queue = start ? [start] : [];
  const seen = new Set(queue);
  while (queue.length) {
    const current = queue.shift();
    for (const edge of edges) {
      if (edge.from !== current || seen.has(edge.to)) continue;
      seen.add(edge.to);
      depth.set(edge.to, (depth.get(current) || 0) + 1);
      queue.push(edge.to);
    }
  }

  const connected = files
    .filter((file) => file.path !== start && seen.has(file.path))
    .sort((a, b) => (depth.get(a.path) - depth.get(b.path)) || a.path.localeCompare(b.path));
  const loose = files.filter((file) => file.path !== start && !seen.has(file.path));

  const placed = [];
  const sun = files.find((file) => file.path === start);
  if (sun) {
    placed.push({ ...sun, x: 0, y: 0, z: 0, kind: "sun", radius: 1.7, orbit: 0, body: "Sonne" });
  }

  connected.forEach((file, index) => {
    const planet = PLANETS[index];
    if (!planet) {
      loose.push(file);
      return;
    }
    const angle = Math.PI * 0.15 + index * 0.95;
    placed.push({
      ...file,
      x: Math.cos(angle) * planet.orbit,
      y: Math.sin(angle * 0.7) * 0.35,
      z: Math.sin(angle) * planet.orbit,
      kind: "planet",
      radius: planet.radius,
      orbit: planet.orbit,
      body: planet.name,
      ring: Boolean(planet.ring),
      texture: planet.id,
    });
  });

  loose.forEach((file, index) => {
    const angle = (index / Math.max(loose.length, 1)) * Math.PI * 2 + 0.4;
    const orbit = 15.6 + (index % 3) * 0.45;
    placed.push({
      ...file,
      x: Math.cos(angle) * orbit,
      y: ((index % 5) - 2) * 0.28,
      z: Math.sin(angle) * orbit,
      kind: "asteroid",
      radius: 0.38,
      orbit,
      body: "Asteroid",
      texture: "asteroid",
    });
  });

  return placed;
}
