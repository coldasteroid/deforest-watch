import {
  AmbientLight,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  InstancedMesh,
  MathUtils,
  Mesh,
  MeshLambertMaterial,
  Object3D,
  PerspectiveCamera,
  Scene,
  Timer,
  WebGLRenderer,
} from 'three';

/**
 * The animated forest in the header brand mark.
 *
 * Written against three.js r186 per the threejs-skills plugin, which flags the
 * patterns a model otherwise reaches for by habit:
 *   - `Timer`, not `Clock` (deprecated r183, warns on construction).
 *   - `renderer.setAnimationLoop`, not a hand-rolled `requestAnimationFrame`.
 *   - dispose has to reach geometry and materials; `Object3D.dispose()` frees
 *     only per-object renderer state.
 *   - no per-frame allocations: every vector and colour below is hoisted, so
 *     the collector is never asked to reclaim garbage mid-animation.
 *
 * Kept as a plain module rather than a component so the whole three.js import
 * stays behind one dynamic `import()` and lands in its own chunk.
 */

const TREE_COUNT = 7;
/** Fixed positions: a deterministic mark, not a different logo on each load. */
const TREES: { x: number; z: number; scale: number }[] = [
  { x: 0.0, z: 0.0, scale: 1.0 },
  { x: -0.62, z: 0.22, scale: 0.82 },
  { x: 0.6, z: 0.18, scale: 0.86 },
  { x: -0.3, z: -0.55, scale: 0.72 },
  { x: 0.34, z: -0.52, scale: 0.76 },
  { x: -0.72, z: -0.18, scale: 0.6 },
  { x: 0.74, z: -0.1, scale: 0.64 },
];

export type ForestMark = {
  /** Pointer position over the mark, -1..1 on each axis. */
  setPointer: (x: number, y: number) => void;
  setHovered: (hovered: boolean) => void;
  dispose: () => void;
};

export function createForestMark(canvas: HTMLCanvasElement, size: number): ForestMark {
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  // Cap the pixel ratio: a 40px mark on a 3x display gains nothing visible
  // from the third sample and costs fill rate on every frame.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(size, size, false);

  const scene = new Scene();
  const camera = new PerspectiveCamera(34, 1, 0.1, 50);
  camera.position.set(0, 1.5, 4.1);
  camera.lookAt(0, 0.45, 0);

  // Lambert rather than Standard: no metalness/roughness maths for a mark this
  // size, and one fewer shader permutation to compile.
  const foliage = new MeshLambertMaterial({ color: new Color('#34d399') });
  const trunk = new MeshLambertMaterial({ color: new Color('#78350f') });
  const coneGeometry = new ConeGeometry(0.34, 0.86, 7);
  const trunkGeometry = new CylinderGeometry(0.07, 0.09, 0.34, 6);

  const canopy = new InstancedMesh(coneGeometry, foliage, TREE_COUNT);
  const trunks = new InstancedMesh(trunkGeometry, trunk, TREE_COUNT);

  const group = new Group();
  group.add(canopy, trunks);
  group.position.y = -0.18;
  scene.add(group);

  scene.add(new AmbientLight(0xffffff, 1.5));
  const key = new DirectionalLight(0xffffff, 2.4);
  key.position.set(2.5, 4, 3);
  scene.add(key);
  const rim = new DirectionalLight(0x93c5fd, 1.1);
  rim.position.set(-3, 1.5, -2);
  scene.add(rim);

  // Hoisted scratch objects — reused every frame, never reallocated.
  const dummy = new Object3D();
  const pointer = { x: 0, y: 0 };
  const target = { x: 0, y: 0 };
  let hovered = false;
  let hoverAmount = 0;

  const writeTrees = (time: number) => {
    for (let index = 0; index < TREE_COUNT; index += 1) {
      const tree = TREES[index];
      // Each tree sways on its own phase, faster and wider while hovered.
      const phase = index * 1.7;
      const sway = Math.sin(time * 1.1 + phase) * (0.05 + hoverAmount * 0.09);
      const lift = hoverAmount * 0.12 * Math.sin(time * 2.4 + phase);

      dummy.position.set(tree.x, 0.52 * tree.scale + lift, tree.z);
      dummy.rotation.set(sway, 0, sway * 0.6);
      dummy.scale.setScalar(tree.scale);
      dummy.updateMatrix();
      canopy.setMatrixAt(index, dummy.matrix);

      dummy.position.set(tree.x, 0.1 * tree.scale + lift, tree.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(tree.scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(index, dummy.matrix);
    }
    canopy.instanceMatrix.needsUpdate = true;
    trunks.instanceMatrix.needsUpdate = true;
  };

  const timer = new Timer();
  // Freezes the delta while the tab is hidden, so the mark does not jump
  // forward by the whole background interval when it is shown again.
  timer.connect(document);

  if (reducedMotion) {
    // Render exactly one upright frame and stop. No loop, no sway.
    writeTrees(0);
    group.rotation.y = 0.5;
    renderer.render(scene, camera);
  } else {
    renderer.setAnimationLoop(() => {
      timer.update();
      const time = timer.getElapsed();

      hoverAmount += ((hovered ? 1 : 0) - hoverAmount) * 0.08;
      // Ease the pointer toward its target so the tilt settles instead of
      // snapping with the cursor.
      target.x += (pointer.x - target.x) * 0.09;
      target.y += (pointer.y - target.y) * 0.09;

      group.rotation.y = time * 0.28 + target.x * 0.55;
      group.rotation.x = MathUtils.clamp(-target.y * 0.3, -0.35, 0.35);
      writeTrees(time);

      renderer.render(scene, camera);
    });
  }

  return {
    setPointer: (x, y) => {
      pointer.x = x;
      pointer.y = y;
    },
    setHovered: (value) => {
      hovered = value;
      if (!value) {
        pointer.x = 0;
        pointer.y = 0;
      }
    },
    dispose: () => {
      // Object3D.dispose() frees only per-object renderer state, so the
      // geometries and materials are released explicitly. No textures here.
      renderer.setAnimationLoop(null);
      timer.disconnect();
      canopy.dispose();
      trunks.dispose();
      coneGeometry.dispose();
      trunkGeometry.dispose();
      foliage.dispose();
      trunk.dispose();
      scene.traverse((child) => {
        if (child instanceof Mesh) child.geometry?.dispose();
      });
      renderer.dispose();
    },
  };
}
