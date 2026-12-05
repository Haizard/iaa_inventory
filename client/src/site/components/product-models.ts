import * as THREE from 'three';

/**
 * Procedural low-poly product models for the storefront showroom.
 *
 * Everything is built from primitives so the scene ships no extra assets and
 * stays small. Each factory returns a group sized so `displayHeight` world units
 * is the item's real scaled height; the scene uses that to place items on
 * shelves without floating or sinking.
 */

export type ProductKind =
  | 'cement'
  | 'rebar'
  | 'stone'
  | 'sand'
  | 'drill'
  | 'grinder'
  | 'hammer'
  | 'tape'
  | 'pipe'
  | 'tank'
  | 'tap'
  | 'cable'
  | 'bulb'
  | 'breaker'
  | 'paint'
  | 'helmet'
  | 'boots'
  | 'vest';

export interface ProductModel {
  group: THREE.Group;
  /** Height of the model in world units after scaling. */
  height: number;
  /** Materials created for this model, disposed with it. */
  dispose: () => void;
}

const palette = {
  cementPaper: 0xd8cdb6,
  cementBand: 0x1f4fa3,
  twigaBand: 0x0f7a52,
  steel: 0x9aa3b2,
  steelDark: 0x5c6572,
  rust: 0x8c4a2f,
  stone: 0xa9a396,
  sand: 0xc2a878,
  toolBody: 0x1d2430,
  toolGrip: 0x0f1116,
  brandBlue: 0x1f6feb,
  brandGreen: 0x1f9d55,
  pvc: 0xe8e9ee,
  brass: 0xc9a24a,
  chrome: 0xcfd6df,
  tank: 0x2b3648,
  cable: 0xd9822b,
  bulb: 0xfff2cc,
  paint: 0xefefef,
  hiVis: 0xd9f441,
  leather: 0x2a2018,
};

export function createProductModel(kind: ProductKind): ProductModel {
  const group = new THREE.Group();
  const materials: THREE.Material[] = [];

  const mat = (options: THREE.MeshStandardMaterialParameters) => {
    const material = new THREE.MeshStandardMaterial(options);
    materials.push(material);
    return material;
  };

  const add = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    position: [number, number, number] = [0, 0, 0],
    rotation: [number, number, number] = [0, 0, 0]
  ) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.rotation.set(...rotation);
    group.add(mesh);
    return mesh;
  };

  const disc = (radiusTop: number, radiusBottom: number, thickness: number, segments = 20) =>
    new THREE.CylinderGeometry(radiusTop, radiusBottom, thickness, segments, 1, false);

  let height = 1;

  switch (kind) {
    case 'cement': {
      // 50kg paper sack with a printed brand band.
      const bag = new THREE.BoxGeometry(1.1, 0.62, 0.62, 2, 2, 2);
      const pos = bag.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i += 1) {
        const y = pos.getY(i);
        pos.setY(i, y + Math.sin(pos.getX(i) * 1.6) * 0.05 - Math.abs(y) * 0.04);
      }
      bag.computeVertexNormals();
      add(bag, mat({ color: palette.cementPaper, roughness: 0.92, metalness: 0.02 }));
      add(new THREE.BoxGeometry(1.02, 0.14, 0.64), mat({ color: palette.cementBand, roughness: 0.7 }), [0, 0.02, 0]);
      add(new THREE.BoxGeometry(0.38, 0.1, 0.645), mat({ color: 0xf1e9d6, roughness: 0.8 }), [-0.22, 0.03, 0]);
      height = 0.72;
      break;
    }

    case 'rebar': {
      // Bundle of deformed bars: ribbed cylinders with a dark steel finish.
      const rodMaterial = mat({ color: palette.steelDark, roughness: 0.45, metalness: 0.9 });
      const rod = new THREE.CylinderGeometry(0.055, 0.055, 2.6, 10);
      const rib = new THREE.TorusGeometry(0.058, 0.012, 4, 10);
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2;
        const x = Math.cos(a) * 0.12;
        const z = Math.sin(a) * 0.12;
        add(rod, rodMaterial, [x, 0, z]);
        for (let r = 0; r < 5; r += 1) {
          add(rib, rodMaterial, [x, -1.05 + r * 0.52, z], [Math.PI / 2, 0, 0]);
        }
      }
      const strap = mat({ color: palette.brandBlue, roughness: 0.6 });
      add(new THREE.TorusGeometry(0.2, 0.022, 5, 16), strap, [0, -0.6, 0], [Math.PI / 2, 0, 0]);
      add(new THREE.TorusGeometry(0.2, 0.022, 5, 16), strap, [0, 0.7, 0], [Math.PI / 2, 0, 0]);
      group.rotation.z = Math.PI / 2;
      height = 2.6;
      break;
    }

    case 'stone': {
      const stoneMaterial = mat({ color: palette.stone, roughness: 1, metalness: 0 });
      const stone = new THREE.BoxGeometry(0.62, 0.36, 0.42, 2, 1, 1);
      const pos = stone.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i += 1) {
        pos.setX(i, pos.getX(i) + (Math.random() - 0.5) * 0.05);
        pos.setY(i, pos.getY(i) + (Math.random() - 0.5) * 0.04);
        pos.setZ(i, pos.getZ(i) + (Math.random() - 0.5) * 0.04);
      }
      stone.computeVertexNormals();
      for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < 2; col += 1) {
          add(stone, stoneMaterial, [(col - 0.5) * 0.64, row * 0.37, (row % 2) * 0.04], [0, (row + col) * 0.03, 0]);
        }
      }
      height = 1.12;
      break;
    }

    case 'sand': {
      const pile = new THREE.ConeGeometry(1.05, 0.8, 18, 3);
      const pos = pile.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i += 1) {
        pos.setY(i, pos.getY(i) + (Math.random() - 0.5) * 0.05);
      }
      pile.computeVertexNormals();
      add(pile, mat({ color: palette.sand, roughness: 1, metalness: 0, flatShading: true }), [0, -0.1, 0]);
      height = 0.8;
      break;
    }

    case 'drill': {
      const shell = mat({ color: palette.brandBlue, roughness: 0.38, metalness: 0.35 });
      const black = mat({ color: palette.toolGrip, roughness: 0.7, metalness: 0.2 });
      const metal = mat({ color: palette.steel, roughness: 0.3, metalness: 0.95 });
      // Body lying on its side, chuck forward along +X.
      add(disc(0.2, 0.2, 0.5, 18), shell, [-0.05, 0.05, 0], [0, 0, Math.PI / 2]);
      add(disc(0.14, 0.17, 0.26, 14), black, [0.3, 0.05, 0], [0, 0, Math.PI / 2]);
      add(disc(0.075, 0.075, 0.26, 12), metal, [0.53, 0.05, 0], [0, 0, Math.PI / 2]);
      add(new THREE.ConeGeometry(0.03, 0.24, 8), metal, [0.78, 0.05, 0], [0, 0, -Math.PI / 2]);
      // Handle and side grip.
      add(new THREE.BoxGeometry(0.19, 0.42, 0.17), shell, [-0.16, -0.22, 0]);
      add(new THREE.BoxGeometry(0.2, 0.1, 0.19), black, [-0.16, -0.44, 0]);
      add(new THREE.BoxGeometry(0.12, 0.1, 0.12), black, [0.1, 0.06, 0]);
      add(new THREE.BoxGeometry(0.06, 0.06, 0.22), black, [0.1, 0.06, 0.14]);
      height = 0.62;
      group.rotation.y = -0.5;
      break;
    }

    case 'grinder': {
      const body = mat({ color: 0x2b3546, roughness: 0.45, metalness: 0.45 });
      const orange = mat({ color: 0xe0662b, roughness: 0.55 });
      const metal = mat({ color: palette.steel, roughness: 0.25, metalness: 0.95 });
      add(disc(0.15, 0.15, 0.66, 20), body, [0, 0, 0], [0, 0, Math.PI / 2]);
      add(disc(0.16, 0.16, 0.12, 20), orange, [-0.32, 0, 0], [0, 0, Math.PI / 2]);
      add(disc(0.19, 0.16, 0.16, 20), metal, [0.4, 0, 0], [0, 0, Math.PI / 2]);
      // Cutting disc plus its guard, the part that reads as "angle grinder".
      add(disc(0.32, 0.32, 0.022, 28), metal, [0.44, 0, 0], [0, 0, Math.PI / 2]);
      add(new THREE.TorusGeometry(0.3, 0.055, 8, 24, Math.PI * 1.1), orange, [0.46, 0, 0], [0, Math.PI / 2, 0.4]);
      add(disc(0.05, 0.05, 0.24, 10), orange, [0.12, 0.2, 0.1], [0.5, 0, 0.35]);
      height = 0.66;
      group.rotation.y = -0.35;
      group.rotation.z = 0.06;
      break;
    }

    case 'hammer': {
      const wood = mat({ color: 0x8a5a32, roughness: 0.85 });
      const steel = mat({ color: 0x7d8899, roughness: 0.32, metalness: 0.92 });
      add(new THREE.CylinderGeometry(0.05, 0.06, 1.35, 10), wood, [0, 0, 0]);
      add(new THREE.BoxGeometry(0.62, 0.1, 0.13), steel, [0, 0.66, 0]);
      add(new THREE.CylinderGeometry(0.09, 0.09, 0.16, 12), steel, [0.26, 0.66, 0], [0, 0, Math.PI / 2]);
      add(new THREE.BoxGeometry(0.14, 0.12, 0.15), steel, [-0.3, 0.66, 0]);
      height = 1.35;
      group.rotation.z = 0.5;
      group.rotation.y = 0.4;
      break;
    }

    case 'tape': {
      const caseMaterial = mat({ color: 0xf2b52b, roughness: 0.5 });
      const dark = mat({ color: palette.toolGrip, roughness: 0.7 });
      add(new THREE.BoxGeometry(0.58, 0.58, 0.24), caseMaterial);
      add(new THREE.CylinderGeometry(0.16, 0.16, 0.26, 20), dark, [0.05, 0.05, 0]);
      add(new THREE.BoxGeometry(0.2, 0.14, 0.26), mat({ color: 0xffffff, roughness: 0.5 }), [-0.18, -0.16, 0]);
      add(new THREE.BoxGeometry(0.1, 0.06, 0.02), dark, [-0.2, -0.16, 0.135]);
      height = 0.58;
      break;
    }

    case 'pipe': {
      const pvc = mat({ color: palette.pvc, roughness: 0.42, metalness: 0.05 });
      const socket = mat({ color: 0xd3d5dc, roughness: 0.45 });
      const pipe = new THREE.CylinderGeometry(0.26, 0.26, 2.4, 22, 1, true);
      const inner = new THREE.CylinderGeometry(0.235, 0.235, 2.4, 22, 1, true);
      const shell = add(pipe, pvc);
      shell.material = pvc;
      add(inner, new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: 0.9, side: THREE.DoubleSide }));
      add(new THREE.CylinderGeometry(0.29, 0.29, 0.26, 22, 1, true), socket, [0, 1.1, 0]);
      add(new THREE.TorusGeometry(0.26, 0.03, 6, 22), socket, [0, 1.23, 0], [Math.PI / 2, 0, 0]);
      add(new THREE.TorusGeometry(0.26, 0.03, 6, 22), socket, [0, 0.97, 0], [Math.PI / 2, 0, 0]);
      group.rotation.z = Math.PI / 2;
      height = 2.4;
      break;
    }

    case 'tank': {
      const tank = mat({ color: palette.tank, roughness: 0.55, metalness: 0.1, flatShading: true });
      add(new THREE.CylinderGeometry(0.72, 0.72, 1.15, 24), tank, [0, 0.58, 0]);
      add(new THREE.CylinderGeometry(0.72, 0.58, 0.22, 24), tank, [0, 1.26, 0]);
      add(new THREE.CylinderGeometry(0.34, 0.34, 0.06, 20), mat({ color: 0x11151d, roughness: 0.8 }), [0, 1.38, 0]);
      add(new THREE.CylinderGeometry(0.05, 0.05, 0.18, 10), mat({ color: palette.brandBlue, roughness: 0.5 }), [0.5, 0.14, 0.35]);
      const band = mat({ color: palette.brandBlue, roughness: 0.6 });
      add(new THREE.TorusGeometry(0.725, 0.025, 6, 30), band, [0, 0.35, 0], [Math.PI / 2, 0, 0]);
      add(new THREE.TorusGeometry(0.725, 0.025, 6, 30), band, [0, 0.9, 0], [Math.PI / 2, 0, 0]);
      height = 1.4;
      break;
    }

    case 'tap': {
      const brass = mat({ color: palette.brass, roughness: 0.28, metalness: 1 });
      add(new THREE.CylinderGeometry(0.11, 0.13, 0.16, 16), brass, [0, -0.18, 0]);
      add(new THREE.CylinderGeometry(0.085, 0.085, 0.42, 14), brass, [0, 0.03, 0]);
      add(new THREE.TorusGeometry(0.18, 0.075, 10, 18, Math.PI), brass, [0.16, 0.24, 0], [0, 0, -Math.PI / 2]);
      add(new THREE.CylinderGeometry(0.075, 0.09, 0.18, 14), brass, [0.33, 0.14, 0]);
      add(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 14), brass, [0, 0.27, 0]);
      const handle = new THREE.BoxGeometry(0.3, 0.05, 0.05);
      add(handle, brass, [0, 0.3, 0], [0, 0.6, 0]);
      add(handle, brass, [0, 0.3, 0], [0, -0.9, 0]);
      height = 0.6;
      break;
    }

    case 'cable': {
      const copper = mat({ color: palette.cable, roughness: 0.55, metalness: 0.15 });
      const dark = mat({ color: 0x2a2118, roughness: 0.8 });
      add(new THREE.CylinderGeometry(0.5, 0.5, 0.5, 26), copper);
      add(new THREE.TorusGeometry(0.5, 0.06, 8, 26), dark, [0, 0.26, 0], [Math.PI / 2, 0, 0]);
      add(new THREE.TorusGeometry(0.5, 0.06, 8, 26), dark, [0, -0.26, 0], [Math.PI / 2, 0, 0]);
      add(new THREE.CylinderGeometry(0.16, 0.16, 0.56, 14), dark);
      height = 1.0;
      group.rotation.x = Math.PI / 2;
      group.rotation.z = 0.2;
      break;
    }

    case 'bulb': {
      const glass = new THREE.MeshStandardMaterial({
        color: palette.bulb,
        emissive: 0xffdf8a,
        emissiveIntensity: 1.6,
        roughness: 0.15,
        metalness: 0,
        transparent: true,
        opacity: 0.92,
      });
      materials.push(glass);
      add(new THREE.SphereGeometry(0.3, 22, 18), glass, [0, 0.34, 0]).scale.set(1, 0.9, 1);
      add(new THREE.CylinderGeometry(0.16, 0.2, 0.12, 18), mat({ color: 0x2c3440, roughness: 0.6 }), [0, 0.08, 0]);
      const screw = mat({ color: 0xb9bec7, roughness: 0.35, metalness: 0.9 });
      add(new THREE.CylinderGeometry(0.15, 0.15, 0.26, 18), screw, [0, -0.1, 0]);
      for (let i = 0; i < 4; i += 1) {
        add(new THREE.TorusGeometry(0.152, 0.018, 4, 18), screw, [0, -0.2 + i * 0.065, 0], [Math.PI / 2, 0, 0]);
      }
      const light = new THREE.PointLight(0xffdc9a, 3.4, 3.2, 2);
      light.position.set(0, 0.34, 0);
      group.add(light);
      height = 0.72;
      break;
    }

    case 'paint': {
      const bucket = mat({ color: 0xe6e6e6, roughness: 0.45, metalness: 0.55 });
      add(new THREE.CylinderGeometry(0.42, 0.36, 0.56, 26), bucket);
      add(new THREE.CylinderGeometry(0.43, 0.43, 0.05, 26), mat({ color: 0xcfd0d4, roughness: 0.4, metalness: 0.6 }), [0, 0.29, 0]);
      add(new THREE.TorusGeometry(0.42, 0.022, 6, 26), mat({ color: 0x9aa0aa, roughness: 0.35, metalness: 0.9 }), [0, 0.3, 0], [Math.PI / 2, 0, 0]);
      add(new THREE.BoxGeometry(0.62, 0.22, 0.02), mat({ color: 0xff6b3d, roughness: 0.6 }), [0, 0.05, 0.4]);
      add(new THREE.BoxGeometry(0.3, 0.08, 0.02), mat({ color: 0x1a2a4a, roughness: 0.6 }), [0, -0.12, 0.402]);
      height = 0.6;
      break;
    }

    case 'helmet': {
      const shellMaterial = mat({ color: 0xf2c22a, roughness: 0.38, metalness: 0.1 });
      add(new THREE.SphereGeometry(0.42, 26, 16, 0, Math.PI * 2, 0, Math.PI / 2), shellMaterial, [0, 0.12, 0]);
      add(new THREE.TorusGeometry(0.41, 0.05, 8, 30), shellMaterial, [0, 0.12, 0], [Math.PI / 2, 0, 0]);
      add(new THREE.TorusGeometry(0.36, 0.035, 8, 26), shellMaterial, [0, 0.14, 0], [Math.PI / 2, 0, 0]);
      add(new THREE.BoxGeometry(0.12, 0.06, 0.26), shellMaterial, [0, 0.5, 0.08]);
      add(new THREE.BoxGeometry(0.42, 0.05, 0.14), mat({ color: 0x1a1a1a, roughness: 0.8 }), [0, 0.06, 0.34], [0.25, 0, 0]);
      height = 0.55;
      break;
    }

    case 'boots': {
      const leather = mat({ color: palette.leather, roughness: 0.75, metalness: 0.05 });
      const sole = mat({ color: 0x14161c, roughness: 0.9 });
      const steel = mat({ color: 0xb7c0cc, roughness: 0.3, metalness: 0.9 });
      for (const side of [-1, 1]) {
        const x = side * 0.24;
        add(new THREE.BoxGeometry(0.34, 0.12, 0.82), sole, [x, 0.06, 0.06]);
        add(new THREE.BoxGeometry(0.32, 0.28, 0.6), leather, [x, 0.26, 0.0]);
        add(new THREE.BoxGeometry(0.31, 0.3, 0.28), leather, [x, 0.42, -0.03]);
        add(new THREE.BoxGeometry(0.33, 0.16, 0.2), steel, [x, 0.2, 0.41]);
        add(new THREE.BoxGeometry(0.34, 0.04, 0.3), mat({ color: 0x3b3227, roughness: 0.7 }), [x, 0.3, 0.3], [0.2, 0, 0]);
      }
      height = 0.6;
      break;
    }

    case 'vest': {
      const fabric = mat({ color: palette.hiVis, roughness: 0.8, emissive: 0x35400a, emissiveIntensity: 0.35 });
      const reflective = mat({ color: 0xdfe6ee, roughness: 0.25, metalness: 0.6, emissive: 0x1b2634, emissiveIntensity: 0.4 });
      // Flat "hanging" vest silhouette facing the camera.
      add(new THREE.BoxGeometry(0.5, 0.66, 0.05), fabric, [-0.2, 0.9, 0]);
      add(new THREE.BoxGeometry(0.5, 0.66, 0.05), fabric, [0.2, 0.9, 0]);
      add(new THREE.BoxGeometry(0.9, 0.2, 0.05), fabric, [0, 1.28, 0]);
      for (const y of [0.78, 1.05]) {
        add(new THREE.BoxGeometry(0.9, 0.05, 0.06), reflective, [0, y, 0.002]);
      }
      add(new THREE.BoxGeometry(0.04, 0.62, 0.06), reflective, [-0.16, 0.94, 0], [0, 0, 0.1]);
      add(new THREE.BoxGeometry(0.04, 0.62, 0.06), reflective, [0.16, 0.94, 0], [0, 0, -0.1]);
      height = 1.42;
      break;
    }
  }

  return {
    group,
    height,
    dispose: () => {
      group.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) {
          object.geometry.dispose();
        }
      });
      materials.forEach((material) => material.dispose());
    },
  };
}

/** Map a catalogue product name/SKU to the closest procedural model. */
export function kindForProduct(name: string, sku: string): ProductKind {
  const value = `${name} ${sku}`.toLowerCase();
  const has = (...keys: string[]) => keys.some((key) => value.includes(key));

  if (has('cement')) return 'cement';
  if (has('rebar', 'reinforcement', 'steel bar', 'y12')) return 'rebar';
  if (has('stone')) return 'stone';
  if (has('sand', 'aggregate', 'gravel')) return 'sand';
  if (has('drill')) return 'drill';
  if (has('grinder')) return 'grinder';
  if (has('hammer', 'mallet')) return 'hammer';
  if (has('tape')) return 'tape';
  if (has('pipe', 'pvc')) return 'pipe';
  if (has('tank')) return 'tank';
  if (has('tap', 'faucet')) return 'tap';
  if (has('cable', 'wire')) return 'cable';
  if (has('bulb', 'lamp', 'led')) return 'bulb';
  if (has('paint', 'emulsion', 'gloss', 'primer')) return 'paint';
  if (has('helmet', 'hard hat')) return 'helmet';
  if (has('boot', 'shoe')) return 'boots';
  if (has('vest', 'hi-vis', 'reflective')) return 'vest';

  // Category fallbacks from the SKU prefix.
  if (sku.startsWith('BLD')) return 'cement';
  if (sku.startsWith('TOL')) return 'drill';
  if (sku.startsWith('PLB')) return 'pipe';
  if (sku.startsWith('ELE')) return 'bulb';
  if (sku.startsWith('PNT')) return 'paint';
  if (sku.startsWith('PPE')) return 'helmet';
  return 'cement';
}
