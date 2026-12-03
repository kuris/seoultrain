// Assembles the world's data model from a single seed (and optional route pack).
// Pure JS: runs identically on the main thread and in the chunk workers.
import { SEED } from './config.js';
import { createNoise } from '../core/noise.js';
import { createLayout } from './layout.js';
import { createTrack } from './track.js';
import { createTerrain } from './terrain.js';

export function createWorld(seed = SEED, route = null) {
  const noise = createNoise(seed);
  const layout = createLayout(seed, route);
  const track = createTrack(layout, noise, route);
  const terrain = createTerrain(layout, track, noise, route);
  return { seed, route, noise, layout, track, terrain };
}
