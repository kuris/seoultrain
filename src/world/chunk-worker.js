// Chunk worker: builds terrain, ground maps, planting and water meshes off the main thread.
import { createWorld } from './world.js';
import { buildChunk, buildWater } from './chunk.js';
import { getRoute } from '../routes/registry.js';

let world = null;

self.onmessage = ({ data: msg }) => {
  if (msg.type === 'init') {
    const route = getRoute(msg.routeId);
    world = createWorld(msg.seed, route);
    return;
  }
  try {
    const data = msg.type === 'chunk' ? buildChunk(world, msg.index) : buildWater(world, msg.index);
    const xfer = [];
    if (msg.type === 'chunk') {
      const m = data.terrain;
      xfer.push(m.position.buffer, m.normal.buffer, m.color.buffer, m.weights.buffer, m.extra.buffer, m.furrows.buffer);
      for (const p of m.parts) xfer.push(p.indices.buffer);
      xfer.push(data.ground.data.buffer, data.ground.albedo.buffer, data.trees.data.buffer);
    } else if (data) {
      xfer.push(data.position.buffer, data.depth.buffer, data.flow.buffer, data.indices.buffer);
    }
    self.postMessage({ id: msg.id, data }, xfer);
  } catch (error) {
    self.postMessage({ id: msg.id, error: error.message });
  }
};
