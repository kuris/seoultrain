// Vegetation: trees and bushes from the chunk data, plus grass, wheat, flowers and reeds near the camera.
// WebGPU runs full GPU compute culling + grass blades; WebGL2 fallback uses lightweight CPU instanced trees.
import * as THREE from 'three/webgpu';
import { createFoliageAtlas, createBarkTexture } from './textures.js';
import { PROTOS, buildPrototype } from './treegen.js';
import { captureImpostors } from './impostor.js';
import { createTreeSystem } from './trees.js';
import { createWind } from './shading.js';
import { createGrassAtlas } from './grass-textures.js';
import { createGrassSystem } from './grass.js';
import { createReeds } from './reeds.js';
import { terrainSampler } from './ground.js';

function createLiteTreeSystem(ctx, { protos, foliage }) {
  const { scene, world } = ctx;
  const CAP = 720;
  const RANGE = 550;
  const chunks = new Map();
  const proto = protos[2] || protos[0];
  const mat = new THREE.MeshStandardMaterial({
    map: foliage,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
    roughness: 0.9,
    metalness: 0,
    color: new THREE.Color(0x5d7a44),
  });
  const mesh = new THREE.InstancedMesh(proto.geometries.mid, mat, CAP);
  mesh.name = 'veg-lite-trees';
  mesh.count = 0;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(mesh);

  const dummy = new THREE.Object3D();
  let lastCamX = Infinity, lastCamZ = Infinity, lastOriginZ = null;

  function addChunk(data) {
    const source = data.trees?.data;
    if (!source) return;
    const meshHeight = terrainSampler(data);
    const list = [];
    // Sample every 4th tree for lightweight WebGL2 performance
    for (let i = 0; i < source.length; i += 32) {
      const x = source[i], zl = source[i + 2], scale = source[i + 3], yaw = source[i + 4];
      const z = data.z0 + zl;
      const offset = x - world.track.X(z);
      const y = Math.min(source[i + 1] + 0.1, meshHeight(offset, zl)) - 0.12;
      list.push(x, y, z, scale, yaw);
    }
    chunks.set(data.index, list);
    lastCamZ = Infinity;
  }

  function removeChunk(index) {
    if (chunks.delete(index)) lastCamZ = Infinity;
  }

  function update(frame) {
    const cam = frame.cameraTrue;
    if (Math.hypot(cam.x - lastCamX, cam.z - lastCamZ) < 16 && frame.originZ === lastOriginZ && !frame.jumped) return;
    lastCamX = cam.x;
    lastCamZ = cam.z;
    lastOriginZ = frame.originZ;
    let count = 0;
    for (const list of chunks.values()) {
      for (let i = 0; i < list.length && count < CAP; i += 5) {
        const x = list[i], y = list[i + 1], z = list[i + 2], scale = list[i + 3], yaw = list[i + 4];
        if (Math.abs(z - cam.z) > RANGE || Math.abs(x - cam.x) > RANGE) continue;
        dummy.position.set(x, y, z - frame.originZ);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(count++, dummy.matrix);
      }
    }
    mesh.count = count;
    mesh.visible = count > 0;
    if (count) mesh.instanceMatrix.needsUpdate = true;
  }

  return { update, addChunk, removeChunk, group: mesh };
}

export async function create(ctx) {
  const foliage = createFoliageAtlas();
  const bark = createBarkTexture();
  const protos = PROTOS.map(buildPrototype);
  const wind = createWind(ctx);
  const grassAtlas = createGrassAtlas();
  const reeds = createReeds(ctx, { atlas: grassAtlas, wind });

  if (!ctx.renderer.isWebGPU) {
    const trees = createLiteTreeSystem(ctx, { protos, foliage });
    const noopGrass = { update() {}, addChunk() {}, removeChunk() {}, jumped() {} };
    return {
      update(frame) {
        wind.uniforms.time.value = frame.time % 4096;
        trees.update(frame);
        reeds.update(frame);
      },
      addSegment(seg, water) { reeds.addSegment(seg, water); },
      removeSegment(seg) { reeds.removeSegment(seg); },
      warmup(on) { reeds.warmup(on); },
      addChunk(data) { trees.addChunk(data); },
      removeChunk(index) { trees.removeChunk(index); },
      onJump() {},
      debug: { trees, grass: noopGrass, reeds, foliage, bark, protos },
    };
  }

  const impostors = await captureImpostors(ctx.renderer, protos, foliage, bark);
  const trees = createTreeSystem(ctx, { protos, foliage, bark, impostors, wind });
  const grass = createGrassSystem(ctx, { atlas: grassAtlas, wind });

  const api = {
    update(frame) {
      wind.uniforms.time.value = frame.time % 4096;
      trees.update(frame);
      grass.update(frame);
      reeds.update(frame);
    },
    addSegment(seg, water) { reeds.addSegment(seg, water); },
    removeSegment(seg) { reeds.removeSegment(seg); },
    warmup(on) { reeds.warmup(on); },
    addChunk(data) { trees.addChunk(data); grass.addChunk(data); },
    removeChunk(index) { trees.removeChunk(index); grass.removeChunk(index); },
    onJump() { grass.jumped(); },
    debug: { trees, grass, reeds, impostors, foliage, bark, protos },
  };
  return api;
}
