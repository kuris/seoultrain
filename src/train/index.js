// Dual train renderer supporting live switching between:
// - 'emu': 6-car Seoul Metropolitan Subway Line 1 EMU (Mc - M' - T - M - M' - Tc)
// - 'steam': Classic 4-6-0 express steam locomotive + 6-wheel tender + 5 coaches
import * as THREE from 'three/webgpu';
import {
  CAMERA_COACH, LOCO_ANCHORS, EMU_HEADLAMP, CONSIST, STEAM_CONSIST,
  DRIVER_RADIUS, BOGIE_WHEEL_RADIUS, TENDER_WHEEL_RADIUS, COACH_WHEEL_RADIUS,
} from './consist.js';
import { createTrainTextures, COACH_NAMES } from './textures.js';
import { createMaterials } from './materials.js';
import { buildCoach, buildLeadCar, buildSteamCoach, buildCoachShadow } from './coach.js';
import { buildLoco } from './loco.js';
import { buildTender, TENDER_AXLES } from './tender.js';
import { buildCab } from './cab.js';
import { buildSaloon } from './saloon.js';
import { buildSteamSaloon } from './steam-saloon.js';
import { createWindowSpill } from './spill.js';
import { createContactShadow } from './ground.js';
import { occludeBody, occludeBoiler, occludeWheels, occludeBogie } from './occlusion.js';
import { smoothstep, clamp } from '../core/math.js';

const LOD_NEAR = 36;

function mergeGlass(a, b) {
  const out = new THREE.BufferGeometry();
  for (const name of Object.keys(a.attributes)) {
    const x = a.attributes[name], y = b.attributes[name];
    const array = new Float32Array(x.array.length + y.array.length);
    array.set(x.array, 0); array.set(y.array, x.array.length);
    out.setAttribute(name, new THREE.BufferAttribute(array, x.itemSize));
  }
  const offset = a.attributes.position.count;
  const index = Array.from(a.index.array).concat(Array.from(b.index.array, (i) => i + offset));
  out.setIndex(index);
  out.computeBoundingSphere();
  return out;
}

function rotateGlassY180(geo) {
  const out = geo.clone().rotateY(Math.PI);
  const gl = out.attributes.gl;
  if (gl) {
    for (let i = 0; i < gl.count; i++) gl.setX(i, -gl.getX(i));
  }
  return out;
}

export async function create(ctx) {
  const { scene, consist, world, LAYER } = ctx;
  const { track, terrain } = world;
  const textures = createTrainTextures();
  const materials = createMaterials(ctx, textures);

  const maxCars = Math.max(CONSIST.length, STEAM_CONSIST.length);
  const allIndices = Array.from({ length: maxCars }, (_, i) => i);
  const emuIndices = CONSIST.map((_, i) => i);
  const steamCoachIndices = STEAM_CONSIST.map((t, i) => (t === 'coach' ? i : -1)).filter((i) => i >= 0);
  const last = CONSIST.length - 1;

  const states = allIndices.map((index) => ({
    lamps: 0,
    skyOpen: 1,
    horizon: -1,
    seed: index * 1.37,
    nameRow: (index % COACH_NAMES.length) * textures.decals.nameRowV,
  }));
  const groups = allIndices.map((index) => {
    const group = new THREE.Group();
    group.name = `train-car-${index}`;
    scene.add(group);
    return group;
  });

  function addMesh(index, geometry, material, { cast = true, receive = true, name = '', order = -3, parent = null } = {}) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    mesh.renderOrder = order;
    mesh.userData = states[index];
    (parent || groups[index]).add(mesh);
    return mesh;
  }

  // ---------------------------------------------------------------- Shared Coach & EMU Geometries
  const coach = buildCoach(textures);
  const steamCoach = buildSteamCoach();
  const steamCoachGeo = steamCoach.body;
  const lead = buildLeadCar(textures);
  occludeBody(coach.body, { deck: 1.2, endAt: 10.1 });
  occludeBody(steamCoachGeo, { deck: 1.2, endAt: 10.1 });
  occludeBody(lead.body, { deck: 1.2, endAt: 10.3 });
  occludeBogie(coach.bogie);
  occludeWheels(coach.wheelset, COACH_WHEEL_RADIUS);

  const rearBody = lead.body.clone().rotateY(Math.PI);
  const rearSideGlass = rotateGlassY180(lead.sideGlass);
  const rearWindshield = rotateGlassY180(lead.windshield);
  const rearTailLamps = lead.rearLamps.clone().rotateY(Math.PI);

  const allCoachGlass = mergeGlass(coach.saloonGlass, coach.endGlass);
  const allSteamCoachGlass = mergeGlass(coach.saloonGlass, steamCoach.endGlass);

  let nearGlass = null, farGlass = null;
  let nearInterior = true;
  const solidShadow = buildCoachShadow(false), openShadow = buildCoachShadow(true);
  let windowShadow = null, seatedShadow = null;

  // ---------------------------------------------------------------- Car 0: EMU Front vs Steam Loco
  const emuFrontGroup = new THREE.Group();
  groups[0].add(emuFrontGroup);
  addMesh(0, lead.body, materials.paint, { name: 'emu-lead-front', cast: false, parent: emuFrontGroup });
  addMesh(0, solidShadow, materials.shadowOnly, { name: 'emu-shadow-front', receive: false, order: 5, parent: emuFrontGroup });
  addMesh(0, lead.sideGlass, materials.mapped, { name: 'emu-front-side-glass', cast: false, parent: emuFrontGroup });
  const frontWindshield = addMesh(0, lead.windshield, materials.windshield, { name: 'emu-front-windshield', cast: false, receive: false, order: 2, parent: emuFrontGroup });
  frontWindshield.layers.set(LAYER.NO_REFLECT);
  const frontLampMesh = addMesh(0, lead.frontLamps, materials.lens, { name: 'emu-headlamps', cast: false, receive: false, parent: emuFrontGroup });
  const frontLampState = { lamps: 0.85 };
  frontLampMesh.userData = frontLampState;

  const loco = buildLoco(textures);
  const cab = buildCab(textures);
  occludeBoiler(loco.body);
  occludeWheels(loco.driver, DRIVER_RADIUS);
  occludeWheels(loco.driverMain, DRIVER_RADIUS);
  occludeWheels(loco.bogie, BOGIE_WHEEL_RADIUS);

  const steamLocoGroup = new THREE.Group();
  steamLocoGroup.visible = false;
  groups[0].add(steamLocoGroup);
  addMesh(0, loco.body, materials.paint, { name: 'steam-loco-body', cast: false, parent: steamLocoGroup });
  const steamLamps = addMesh(0, loco.lamps, materials.lens, { name: 'steam-loco-lamps', cast: false, receive: false, parent: steamLocoGroup });
  steamLamps.userData = frontLampState;
  addMesh(0, cab.body, materials.cab, { name: 'steam-cab-body', cast: false, parent: steamLocoGroup });
  addMesh(0, cab.glass, materials.mapped, { name: 'steam-cab-glass', cast: false, parent: steamLocoGroup });
  if (cab.lamps) addMesh(0, cab.lamps, materials.lens, { name: 'steam-cab-lamps', cast: false, receive: false, parent: steamLocoGroup });

  const { AY, CRANK, MAIN_ROD, DRIVERS, MAIN_AXLE, BOGIE } = loco.constants;
  const driverMeshes = DRIVERS.map((zd, i) => {
    const m = addMesh(0, i === 1 ? loco.driverMain : loco.driver, materials.paint, { name: `steam-driver-${i}`, cast: false, parent: steamLocoGroup });
    m.position.set(0, AY, zd);
    return m;
  });
  const steamBogieMeshes = BOGIE.map((zb, i) => {
    const m = addMesh(0, loco.bogie, materials.paint, { name: `steam-bogie-${i}`, cast: false, parent: steamLocoGroup });
    m.position.set(0, BOGIE_WHEEL_RADIUS, zb);
    return m;
  });
  const rodMeshes = loco.rods.map((r) => ({
    ...r,
    couplingMesh: addMesh(0, r.coupling, materials.paint, { name: 'steam-coupling-rod', cast: false, parent: steamLocoGroup }),
    connectingMesh: addMesh(0, r.connecting, materials.paint, { name: 'steam-connecting-rod', cast: false, parent: steamLocoGroup }),
    crossheadMesh: addMesh(0, r.crosshead, materials.paint, { name: 'steam-crosshead', cast: false, parent: steamLocoGroup }),
  }));

  // ---------------------------------------------------------------- Car 1: EMU Coach 1 vs Steam Tender
  const emuCoach1Group = new THREE.Group();
  groups[1].add(emuCoach1Group);
  addMesh(1, coach.body, materials.paint, { name: 'coach-body-1', cast: false, parent: emuCoach1Group });
  addMesh(1, solidShadow, materials.shadowOnly, { name: 'coach-shadow-1', receive: false, order: 5, parent: emuCoach1Group });
  addMesh(1, allCoachGlass, materials.mapped, { name: 'coach-glass-1', cast: false, parent: emuCoach1Group });

  const tender = buildTender(textures);
  occludeBody(tender.body, { deck: 1.35, endAt: 3.6 });
  occludeWheels(tender.wheel, TENDER_WHEEL_RADIUS);
  const steamTenderGroup = new THREE.Group();
  steamTenderGroup.visible = false;
  groups[1].add(steamTenderGroup);
  addMesh(1, tender.body, materials.paint, { name: 'steam-tender-body', cast: false, parent: steamTenderGroup });
  if (tender.lamps) {
    const tl = addMesh(1, tender.lamps, materials.lens, { name: 'steam-tender-lamps', cast: false, receive: false, parent: steamTenderGroup });
    tl.userData = frontLampState;
  }
  const tenderWheelMeshes = TENDER_AXLES.map((za, i) => {
    const m = addMesh(1, tender.wheel, materials.paint, { name: `steam-tender-wheel-${i}`, cast: false, parent: steamTenderGroup });
    m.position.set(0, TENDER_WHEEL_RADIUS, za);
    return m;
  });

  // ---------------------------------------------------------------- Cars 2 .. last-1: EMU Coaches vs Steam Heritage Coaches
  const emuMidBodies = [];
  const steamMidBodies = [];
  let emuCamEndGlass = null, steamCamEndGlass = null;
  for (let index = 2; index < last; index++) {
    emuMidBodies.push(addMesh(index, coach.body, materials.paint, { name: 'coach-body', cast: false }));
    const sc = addMesh(index, steamCoachGeo, materials.paint, { name: 'steam-coach-body', cast: false });
    sc.visible = false;
    steamMidBodies.push(sc);
    const shadow = addMesh(index, index === CAMERA_COACH ? openShadow : solidShadow, materials.shadowOnly, { name: 'coach-shadow', receive: false, order: 5 });
    if (index === CAMERA_COACH) {
      windowShadow = shadow;
      seatedShadow = addMesh(index, buildCoachShadow('seated'), materials.shadowOnly, { name: 'coach-shadow-seated', receive: false, order: 5 });
      seatedShadow.visible = false;
      emuCamEndGlass = addMesh(index, coach.endGlass, materials.mapped, { name: 'coach-end-glass', cast: false });
      steamCamEndGlass = addMesh(index, steamCoach.endGlass, materials.mapped, { name: 'steam-coach-end-glass', cast: false });
      steamCamEndGlass.visible = false;
      const stub = coach.saloonGlass.clone();
      const glassIndex = Array.from(stub.index.array);
      stub.setIndex([0, 0, 0, ...glassIndex]);
      farGlass = addMesh(index, stub, materials.mapped, { name: 'coach-far-glass', cast: false });
      farGlass.onBeforeRender = (renderer, drawScene, drawCamera) => {
        const sees = nearInterior && drawCamera.layers.isEnabled(LAYER.NO_REFLECT);
        farGlass.geometry.setDrawRange(0, sees ? 3 : Infinity);
      };
      nearGlass = addMesh(index, coach.saloonGlass, materials.clear, { name: 'coach-clear-glass', cast: false, receive: false, order: 2 });
      nearGlass.layers.set(LAYER.NO_REFLECT);
    } else {
      const eg = addMesh(index, allCoachGlass, materials.mapped, { name: 'coach-glass', cast: false });
      const sg = addMesh(index, allSteamCoachGlass, materials.mapped, { name: 'steam-coach-glass', cast: false });
      sg.visible = false;
      emuMidBodies.push(eg);
      steamMidBodies.push(sg);
    }
  }

  // ---------------------------------------------------------------- Last Car: EMU Rear Cab vs Steam Tail Coach
  const emuRearGroup = new THREE.Group();
  groups[last].add(emuRearGroup);
  addMesh(last, rearBody, materials.paint, { name: 'emu-lead-rear', cast: false, parent: emuRearGroup });
  addMesh(last, solidShadow, materials.shadowOnly, { name: 'emu-shadow-rear', receive: false, order: 5, parent: emuRearGroup });
  addMesh(last, rearSideGlass, materials.mapped, { name: 'emu-rear-side-glass', cast: false, parent: emuRearGroup });
  const backWindshield = addMesh(last, rearWindshield, materials.windshield, { name: 'emu-rear-windshield', cast: false, receive: false, order: 2, parent: emuRearGroup });
  backWindshield.layers.set(LAYER.NO_REFLECT);
  const tailLens = addMesh(last, rearTailLamps, materials.lens, { name: 'tail-lamp-lens', cast: false, receive: false, parent: emuRearGroup });
  const tailState = { lamps: 0.65 };
  tailLens.userData = tailState;

  const steamTailGroup = new THREE.Group();
  steamTailGroup.visible = false;
  groups[last].add(steamTailGroup);
  addMesh(last, steamCoachGeo, materials.paint, { name: 'steam-tail-coach', cast: false, parent: steamTailGroup });
  addMesh(last, solidShadow, materials.shadowOnly, { name: 'steam-tail-shadow', receive: false, order: 5, parent: steamTailGroup });
  addMesh(last, allSteamCoachGlass, materials.mapped, { name: 'steam-tail-glass', cast: false, parent: steamTailGroup });

  // Extra 5th steam coach (Car 6, only visible in steam mode)
  const steamExtraGroups = [];
  for (let index = CONSIST.length; index < maxCars; index++) {
    const g = new THREE.Group();
    g.visible = false;
    groups[index].add(g);
    addMesh(index, steamCoachGeo, materials.paint, { name: `steam-coach-${index}`, cast: false, parent: g });
    addMesh(index, solidShadow, materials.shadowOnly, { name: `steam-shadow-${index}`, receive: false, order: 5, parent: g });
    addMesh(index, allSteamCoachGlass, materials.mapped, { name: `steam-glass-${index}`, cast: false, parent: g });
    steamExtraGroups.push(g);
  }

  // Furnished modern subway interior vs classic Pullman dining car interior inside CAMERA_COACH
  const saloonMeshes = buildSaloon(ctx, textures, materials);
  let furnitureShadow = null;
  for (const item of saloonMeshes) {
    const mesh = addMesh(CAMERA_COACH, item.geometry, item.material, { name: item.name, cast: item.cast, receive: item.receive ?? true, order: item.order ?? -4 });
    mesh.layers.set(LAYER.NO_REFLECT);
    item.mesh = mesh;
    if (item.name === 'saloon-shadow') furnitureShadow = mesh;
  }
  const steamSaloonMeshes = buildSteamSaloon(ctx, textures, materials);
  for (const item of steamSaloonMeshes) {
    const mesh = addMesh(CAMERA_COACH, item.geometry, item.material, { name: item.name, cast: item.cast, receive: item.receive ?? true, order: item.order ?? -4 });
    mesh.layers.set(LAYER.NO_REFLECT);
    mesh.visible = false;
    item.mesh = mesh;
  }

  // Instanced bolsterless subway bogies and wheelsets
  const bogieState = { lamps: 0, skyOpen: 1, horizon: -1 };
  const instanced = (geometry, count, name) => {
    const mesh = new THREE.InstancedMesh(geometry, materials.paint, count);
    mesh.name = name;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.renderOrder = -3;
    mesh.userData = bogieState;
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 90);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
    return mesh;
  };
  const coachBogies = instanced(coach.bogie, allIndices.length * 2, 'emu-bogies');
  const coachWheels = instanced(coach.wheelset, allIndices.length * 4, 'emu-wheelsets');
  const spill = createWindowSpill(ctx, allIndices);
  scene.add(spill.mesh);
  const contact = createContactShadow(ctx);
  scene.add(contact.mesh);

  // ---------------------------------------------------------------- LED & Steam headlamps, tail lights & forward beam
  const halos = [];
  const haloMaterial = materials.haloMaterial();
  const addHalo = (index, position, size, colour, strength, facing, modeTag, parent) => {
    const sprite = new THREE.Sprite(haloMaterial);
    sprite.position.set(...position);
    sprite.scale.setScalar(size);
    sprite.renderOrder = 4;
    sprite.userData = { halo: 0, haloColour: new THREE.Color(...colour) };
    (parent || groups[index]).add(sprite);
    halos.push({ sprite, index, strength, facing, modeTag });
  };
  for (const s of [1, -1]) addHalo(0, [s * 0.87, 1.69, 10.30], 1.25, [0.92, 0.95, 1.0], 1.75, 1, 'emu', emuFrontGroup);
  addHalo(0, [0, 3.56, 9.32], 0.95, [0.95, 0.96, 1.0], 1.15, 1, 'emu', emuFrontGroup);
  for (const s of [1, -1]) addHalo(last, [s * 0.87, 1.69, -10.30], 0.85, [1.0, 0.06, 0.03], 1.35, -1, 'emu', emuRearGroup);
  addHalo(0, LOCO_ANCHORS.headlamp, 1.55, [1.0, 0.86, 0.56], 2.0, 1, 'steam', steamLocoGroup);
  for (const s of [1, -1]) addHalo(0, [s * 1.02, 1.455, 6.56], 0.65, [1.0, 0.72, 0.36], 0.9, 1, 'steam', steamLocoGroup);

  const headlight = new THREE.SpotLight(0xeef4ff, 0, 175, 0.48, 0.95, 1.65);
  headlight.name = 'headlight';
  scene.add(headlight, headlight.target);

  // ---------------------------------------------------------------- baked hill shadows along the line
  const horizons = new Map();
  function horizonAt(z) {
    for (const c of horizons.values()) {
      const row = (z - c.z0) / 2;
      if (row >= 0 && row <= c.values.length - 1) {
        const i = Math.min(c.values.length - 2, Math.floor(row));
        return c.values[i] + (c.values[i + 1] - c.values[i]) * (row - i);
      }
    }
    return null;
  }

  // ---------------------------------------------------------------- per frame
  const matrix = new THREE.Matrix4(), local = new THREE.Matrix4(), spin = new THREE.Matrix4();
  const basisX = new THREE.Vector3(), basisY = new THREE.Vector3(), basisZ = new THREE.Vector3();
  const frameOut = {};
  const point = new THREE.Vector3(), toCamera = new THREE.Vector3();
  let snap = true;

  function placeVehicles(frame) {
    const base = frame.params.lamps;
    const activeCount = consist.vehicles.length;
    for (let i = 0; i < groups.length; i++) {
      groups[i].visible = i < activeCount;
    }
    for (const v of consist.vehicles) {
      const group = groups[v.index];
      group.position.set(v.position.x, v.position.y, v.position.z - frame.originZ);
      group.quaternion.copy(v.quaternion);

      const state = states[v.index];
      const line = terrain.lineStateAt(v.position.z);
      let depth = 0;
      if (line.tunnel) depth = smoothstep(-4, 16, Math.min(v.position.z - line.span[0], line.span[1] - v.position.z));
      state.onBridge = !!line.bridge;
      state.lamps = Math.max(0.42, base, depth * 0.95);
      state.skyOpen = 1 - 0.93 * depth;
      let h = line.bridge ? -1 : horizonAt(v.position.z);
      if (h === null) h = -1;
      state.horizon = snap ? h : state.horizon + (h - state.horizon) * (1 - Math.exp(-frame.dt * 6));
    }
  }

  function animate(frame) {
    const s = frame.sFront;
    const dir = consist.dir ?? 1;
    const isSteam = consist.trainType === 'steam';
    emuFrontGroup.visible = !isSteam;
    steamLocoGroup.visible = isSteam;
    emuCoach1Group.visible = !isSteam;
    steamTenderGroup.visible = isSteam;
    emuRearGroup.visible = !isSteam;
    steamTailGroup.visible = isSteam;
    for (const g of steamExtraGroups) g.visible = isSteam;
    for (const m of emuMidBodies) m.visible = !isSteam;
    for (const m of steamMidBodies) m.visible = isSteam;
    if (emuCamEndGlass) emuCamEndGlass.visible = !isSteam;
    if (steamCamEndGlass) steamCamEndGlass.visible = isSteam;

    const coachList = isSteam ? steamCoachIndices : emuIndices;
    let bogie = 0, wheel = 0;
    const wheelAngle = (s / COACH_WHEEL_RADIUS) % (Math.PI * 2);
    let horizon = 0, lamps = 0, open = 0;
    for (const index of coachList) {
      const v = consist.vehicles[index];
      for (const pivot of [v.pivotFront, v.pivotRear]) {
        track.frameAt(s - dir * (v.front + pivot), frameOut);
        basisZ.set(dir * frameOut.tx, dir * frameOut.ty, dir * frameOut.tz);
        basisX.set(dir * frameOut.sx, 0, dir * frameOut.sz);
        basisY.crossVectors(basisZ, basisX).normalize();
        matrix.makeBasis(basisX, basisY, basisZ).setPosition(frameOut.x, frameOut.y, frameOut.z - frame.originZ);
        coachBogies.setMatrixAt(bogie++, matrix);
        for (const dz of [1.2, -1.2]) {
          spin.makeRotationX(wheelAngle + wheel * 0.83).setPosition(0, COACH_WHEEL_RADIUS, dz);
          coachWheels.setMatrixAt(wheel++, local.multiplyMatrices(matrix, spin));
        }
      }
      horizon += states[index].horizon;
      lamps += states[index].lamps;
      open += states[index].skyOpen;
    }
    coachBogies.count = bogie;
    coachWheels.count = wheel;
    bogieState.horizon = horizon / coachList.length;
    bogieState.lamps = lamps / coachList.length;
    bogieState.skyOpen = open / coachList.length;
    coachBogies.instanceMatrix.needsUpdate = true;
    coachWheels.instanceMatrix.needsUpdate = true;
    const middle = consist.vehicles[CAMERA_COACH].position;
    coachBogies.boundingSphere.center.set(middle.x, middle.y, middle.z - frame.originZ);
    coachWheels.boundingSphere.center.copy(coachBogies.boundingSphere.center);

    if (isSteam) {
      const driverAngle = (s * dir) / DRIVER_RADIUS;
      for (const m of driverMeshes) m.rotation.x = driverAngle;
      const bogieAngle = (s * dir) / BOGIE_WHEEL_RADIUS;
      for (const m of steamBogieMeshes) m.rotation.x = bogieAngle;
      const tenderAngle = (s * dir) / TENDER_WHEEL_RADIUS;
      for (const m of tenderWheelMeshes) m.rotation.x = tenderAngle;
      for (const r of rodMeshes) {
        const ph = driverAngle + r.phase;
        const cy = Math.sin(ph) * CRANK;
        const cz = Math.cos(ph) * CRANK;
        r.couplingMesh.position.set(0, cy, cz);
        const pinY = AY + cy;
        const pinZ = MAIN_AXLE + cz;
        const gudgeonZ = pinZ + Math.sqrt(Math.max(0.01, MAIN_ROD * MAIN_ROD - cy * cy));
        r.crossheadMesh.position.set(0, AY, gudgeonZ);
        r.connectingMesh.position.set(r.s * loco.constants.CONNECTING_X, pinY, pinZ);
        r.connectingMesh.rotation.x = Math.atan2(AY - pinY, gudgeonZ - pinZ);
      }
    }

    spill.update(frame, states, groups);
    contact.update(frame);
  }

  function lights(frame) {
    const isSteam = consist.trainType === 'steam';
    if (isSteam) {
      materials.shared.fire.value = 0.65 + 0.35 * Math.sin(frame.time * 5.3) * Math.cos(frame.time * 3.1);
      materials.shared.hearth.value = 0.85;
      headlight.color.setHex(0xffd79a);
    } else {
      materials.shared.fire.value = 0;
      materials.shared.hearth.value = 0;
      headlight.color.setHex(0xeef4ff);
    }
    frontLampState.lamps = Math.max(0.55, states[0].lamps);
    tailState.lamps = Math.max(0.55, states[last].lamps);

    const leadState = states[0];
    const lit = smoothstep(0.35, 0.85, Math.max(frame.params.lamps, 1 - leadState.skyOpen));
    const lampPt = isSteam ? LOCO_ANCHORS.headlamp : EMU_HEADLAMP;
    consist.localToWorld(0, lampPt[0], lampPt[1], lampPt[2] + 0.12, point);
    headlight.position.set(point.x, point.y, point.z - frame.originZ);
    consist.pointAlong(frame.sFront, -18, 0, -0.35, point);
    headlight.target.position.set(point.x, point.y, point.z - frame.originZ);
    headlight.target.updateMatrixWorld();
    headlight.intensity = 210 * Math.max(0.18, lit);

    for (const h of halos) {
      const active = (h.modeTag === 'steam') === isSteam;
      h.sprite.visible = active;
      if (!active) continue;
      const v = consist.vehicles[h.index];
      h.sprite.getWorldPosition(point);
      toCamera.copy(frame.camera.position).sub(point).normalize();
      const facing = smoothstep(-0.1, 0.8, toCamera.dot(v.forward) * h.facing);
      const level = h.facing < 0
        ? Math.max(0.28, states[h.index].lamps)
        : Math.max(0.32, smoothstep(0.2, 0.9, Math.max(frame.params.lamps, 1 - states[h.index].skyOpen)));
      h.sprite.userData.halo = h.strength * level * facing;
    }
  }

  let lastSaloonSteam = null;
  function detail(frame) {
    const isSteam = consist.trainType === 'steam';
    if (seatedShadow.visible !== frame.interior) {
      seatedShadow.visible = frame.interior;
      windowShadow.visible = !frame.interior;
    }
    const p = consist.vehicles[CAMERA_COACH].position;
    const d = Math.hypot(frame.cameraTrue.x - p.x, frame.cameraTrue.y - p.y, frame.cameraTrue.z - p.z);
    const want = frame.interior || d < (nearInterior ? LOD_NEAR + 3 : LOD_NEAR - 3);
    if (want !== nearInterior || isSteam !== lastSaloonSteam || snap) {
      nearInterior = want;
      lastSaloonSteam = isSteam;
      for (const item of saloonMeshes) item.mesh.visible = want && !isSteam;
      for (const item of steamSaloonMeshes) item.mesh.visible = want && isSteam;
      nearGlass.visible = want;
    }
    furnitureShadow.visible = nearInterior && !frame.interior;
  }

  let lastDisplayAt = -1;
  let lastDisplayKey = '';
  function updateInteriorDisplay(frame) {
    if (!nearInterior) return;
    if (!frame.jumped && frame.time - lastDisplayAt < 0.45) return;
    lastDisplayAt = frame.time;
    const z = track.zOfS(frame.sFront);
    const route = world.route;
    if (route?.mode === 'real-route' && route.stations?.length) {
      const dir = consist.dir ?? 1;
      const sts = dir === 1 ? route.stations : [...route.stations].reverse();
      let pos = 0;
      for (let i = 0; i < sts.length - 1; i++) {
        const a = sts[i].z * dir;
        const b = sts[i + 1].z * dir;
        const cz = z * dir;
        if (cz >= a && cz <= b) {
          pos = i + clamp((cz - a) / Math.max(1, b - a), 0, 1);
          break;
        }
        if (cz > b) pos = i + 1;
      }
      const nextIdx = Math.min(sts.length - 1, Math.max(0, Math.ceil(pos - 0.02)));
      const curSt = sts[nextIdx];
      const dist = (curSt.z - z) * dir;
      const atStation = Math.abs(dist) < 48 || (frame.speed < 0.5 && Math.abs(dist) < 75);
      const header = atStation ? '이번 역 · THIS STATION' : '다음 역 · NEXT STATION';
      const midIdx = clamp(nextIdx, 1, Math.max(1, sts.length - 2));
      const tri = [sts[midIdx - 1]?.name || '', sts[midIdx]?.name || '', sts[midIdx + 1]?.name || ''];
      const triActive = nextIdx < midIdx ? 0 : nextIdx > midIdx ? 2 : 1;
      const key = `${dir}|${pos.toFixed(2)}|${curSt.name}|${atStation ? 1 : 0}`;
      if (key === lastDisplayKey && !frame.jumped) return;
      lastDisplayKey = key;
      textures.updateRouteDisplay({
        stops: sts.map((s) => s.name),
        trainPos: pos,
        header,
        dest: dir === 1 ? '1호선 신길행' : '1호선 용산행',
        currentName: `${curSt.name} · ${curSt.nameEn}`,
        tri,
        triActive,
      });
    } else {
      const seg = world.layout.nextOfType('town', z - 60);
      const stName = seg?.town?.name || '서울 · Seoul';
      const key = `scenic|${stName}`;
      if (key === lastDisplayKey && !frame.jumped) return;
      lastDisplayKey = key;
      textures.updateRouteDisplay({
        stops: ['용산', '노량진', '대방', '신길'],
        trainPos: 1.0,
        header: '다음 역 · NEXT STATION',
        dest: '1호선 한강선',
        currentName: stName,
        tri: ['용산', stName.split(' ')[0], '영등포'],
        triActive: 1,
      });
    }
  }

  function update(frame) {
    if (frame.jumped) snap = true;
    placeVehicles(frame);
    animate(frame);
    lights(frame);
    detail(frame);
    updateInteriorDisplay(frame);
    snap = false;
  }

  return {
    update,
    onJump(frame) { snap = true; update(frame); },
    onCut() { snap = true; },
    addChunk(data) {
      const { ground, z0, index } = data;
      if (!ground?.albedo) return;
      const values = new Float32Array(101);
      for (let j = 0; j < 101; j++) values[j] = clamp(ground.albedo[(j * 257 + 128) * 4 + 3], -1, 4);
      horizons.set(index, { z0, values });
    },
    removeChunk(index) { horizons.delete(index); },
  };
}
