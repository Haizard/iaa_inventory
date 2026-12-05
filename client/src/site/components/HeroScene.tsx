import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { createProductModel, type ProductKind } from './product-models';

type HeroSceneProps = {
  className?: string;
  /** `panel` renders a lighter, smaller scene for inline sections. */
  variant?: 'hero' | 'panel';
};

type Showpiece = {
  kind: ProductKind;
  label: string;
  /** Display height in world units. */
  height: number;
  /** Horizontal slot on the display arc. */
  x: number;
  /** Push the outer items back so the arc reads in depth. */
  z: number;
};

/**
 * The showroom line-up: one representative item from each department, staged
 * centre-out with the flagship (cement) in the middle.
 */
const DISPLAY: Showpiece[] = [
  { kind: 'drill', label: 'Impact drill', height: 0.82, x: -2.8, z: -0.35 },
  { kind: 'tank', label: 'Water tank', height: 1.0, x: -1.45, z: -0.62 },
  { kind: 'cement', label: 'Cement · 50 kg', height: 1.16, x: 0, z: 0 },
  { kind: 'paint', label: 'Emulsion 20L', height: 0.86, x: 1.45, z: -0.62 },
  { kind: 'helmet', label: 'Safety helmet', height: 0.78, x: 2.8, z: -0.35 },
];

function roundedRect(context: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  context.beginPath();
  context.moveTo(x + r, y);
  context.lineTo(x + w - r, y);
  context.quadraticCurveTo(x + w, y, x + w, y + r);
  context.lineTo(x + w, y + h - r);
  context.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  context.lineTo(x + r, y + h);
  context.quadraticCurveTo(x, y + h, x, y + h - r);
  context.lineTo(x, y + r);
  context.quadraticCurveTo(x, y, x + r, y);
  context.closePath();
}

/**
 * Three.js storefront showroom: catalogue items modelled from primitives, each
 * turning on its own lit plinth across a dark stage.
 */
export default function HeroScene({ className = '', variant = 'hero' }: HeroSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isPanel = variant === 'panel';

    // ── Shared disposal ──────────────────────────────────────────────────────
    const disposables: { dispose: () => void }[] = [];
    const track = <T extends { dispose: () => void }>(value: T): T => {
      disposables.push(value);
      return value;
    };
    const material = (params: THREE.MeshStandardMaterialParameters) =>
      track(new THREE.MeshStandardMaterial(params));

    // ── Scene & camera ───────────────────────────────────────────────────────
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x060a14, isPanel ? 0.055 : 0.04);

    const baseCameraZ = isPanel ? 7 : 9.8;
    const baseCameraY = isPanel ? 2.05 : 2.4;
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.set(0, baseCameraY, baseCameraZ);
    camera.lookAt(0, 1, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    mount.appendChild(renderer.domElement);

    // ── Lighting ─────────────────────────────────────────────────────────────
    scene.add(new THREE.AmbientLight(0x4a5b86, 1.4));

    const key = new THREE.DirectionalLight(0xf2f6ff, 3.4);
    key.position.set(4, 8.5, 6);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x4f6bff, 3);
    rim.position.set(-6, 4.5, -5);
    scene.add(rim);

    const warmFill = new THREE.DirectionalLight(0xffd9a8, 1.2);
    warmFill.position.set(-4, 3, 5);
    scene.add(warmFill);

    const bluePoint = new THREE.PointLight(0x3b5bff, 45, 20, 2);
    bluePoint.position.set(-3.8, 2, 3);
    scene.add(bluePoint);

    const cyanPoint = new THREE.PointLight(0x22d3ee, 26, 16, 2);
    cyanPoint.position.set(3.9, 1.4, 2.6);
    scene.add(cyanPoint);

    // ── Stage floor ──────────────────────────────────────────────────────────
    const stageRadius = isPanel ? 6.4 : 7;

    const floor = new THREE.Mesh(
      track(new THREE.CylinderGeometry(stageRadius, stageRadius, 0.16, 72)),
      material({ color: 0x0b1223, metalness: 0.92, roughness: 0.28 })
    );
    floor.position.y = -0.08;
    scene.add(floor);

    [2.2, 4.1, 5.9].forEach((radius, index) => {
      const ring = new THREE.Mesh(
        track(new THREE.TorusGeometry(radius, 0.012, 6, 96)),
        material({
          color: 0x3d63ff,
          emissive: 0x3358ff,
          emissiveIntensity: index === 0 ? 2 : 1,
          metalness: 0.4,
          roughness: 0.4,
          transparent: true,
          opacity: index === 0 ? 0.8 : 0.4,
        })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.02;
      scene.add(ring);
    });

    // ── Pedestal ─────────────────────────────────────────────────────────────
    const pedestal = (radius: number, height: number) => {
      const group = new THREE.Group();

      const body = new THREE.Mesh(
        track(new THREE.CylinderGeometry(radius, radius * 0.92, height, 48)),
        material({ color: 0x121d34, metalness: 0.88, roughness: 0.3 })
      );
      body.position.y = height / 2;

      const cap = new THREE.Mesh(
        track(new THREE.CylinderGeometry(radius * 1.02, radius * 1.02, 0.045, 48)),
        material({ color: 0x18253f, emissive: 0x1b34b8, emissiveIntensity: 0.4, metalness: 0.85, roughness: 0.24 })
      );
      cap.position.y = height + 0.022;

      const halo = new THREE.Mesh(
        track(new THREE.TorusGeometry(radius * 1.05, 0.015, 8, 64)),
        material({ color: 0xa6bcff, emissive: 0x4f7bff, emissiveIntensity: 2, metalness: 0.4, roughness: 0.4 })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = height + 0.055;

      group.add(body, cap, halo);
      return { group, top: height + 0.055 };
    };

    // ── Label plate ──────────────────────────────────────────────────────────
    const labelSprite = (text: string) => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 128;
      const context = canvas.getContext('2d');
      if (context) {
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.fillStyle = 'rgba(6, 12, 26, 0.78)';
        context.strokeStyle = 'rgba(140, 170, 255, 0.4)';
        context.lineWidth = 3;
        roundedRect(context, 10, 30, 492, 68, 28);
        context.fill();
        context.stroke();

        context.font = '700 36px Inter, "Segoe UI", system-ui, sans-serif';
        context.fillStyle = '#dde5ff';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(text, 256, 65);
      }

      const texture = track(new THREE.CanvasTexture(canvas));
      texture.colorSpace = THREE.SRGBColorSpace;
      const sprite = new THREE.Sprite(
        track(
          new THREE.SpriteMaterial({
            map: texture,
            transparent: true,
            depthWrite: false,
            opacity: 0.95,
          })
        )
      );
      const scale = isPanel ? 1.05 : 1.2;
      sprite.scale.set(scale, scale * 0.25, 1);
      return sprite;
    };

    /**
     * Normalise a procedural model so it stands on y = 0, is roughly `height`
     * units tall and never wider than `maxFootprint`.
     */
    const placeModel = (piece: Showpiece, maxFootprint: number) => {
      const model = createProductModel(piece.kind);
      const box = new THREE.Box3();
      box.setFromObject(model.group);
      const size = box.getSize(new THREE.Vector3());
      const scale = Math.min(
        piece.height / Math.max(size.y, 0.0001),
        maxFootprint / Math.max(size.x, size.z, 0.0001)
      );
      model.group.scale.setScalar(scale);

      box.setFromObject(model.group);
      model.group.position.y -= box.min.y;

      const holder = new THREE.Group();
      holder.add(model.group);
      disposables.push(model);
      return { holder, height: size.y * scale };
    };

    // ── Display ──────────────────────────────────────────────────────────────
    const display = new THREE.Group();
    scene.add(display);

    const turntables: { holder: THREE.Group; baseY: number; phase: number; sway: number }[] = [];

    DISPLAY.forEach((piece, index) => {
      const isHero = index === Math.floor(DISPLAY.length / 2);
      const plinth = pedestal(isHero ? 0.8 : 0.54, isHero ? 0.62 : 0.42);
      plinth.group.position.set(piece.x, 0, piece.z);
      display.add(plinth.group);

      const placed = placeModel(piece, isHero ? 1.45 : 1.15);
      placed.holder.position.set(piece.x, plinth.top, piece.z);
      display.add(placed.holder);

      const label = labelSprite(piece.label);
      label.position.set(piece.x, plinth.top + placed.height + (isHero ? 0.4 : 0.3), piece.z);
      display.add(label);

      turntables.push({
        holder: placed.holder,
        baseY: plinth.top,
        phase: index * 1.1,
        sway: isHero ? 0.32 : 0.5,
      });
    });

    // ── Dust ─────────────────────────────────────────────────────────────────
    const particleCount = isPanel ? 110 : 220;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i += 1) {
      const radius = 2 + Math.random() * 6;
      const angle = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = Math.random() * 5;
      positions[i * 3 + 2] = Math.sin(angle) * radius;
    }
    const particleGeometry = track(new THREE.BufferGeometry());
    particleGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const particleMaterial = track(
      new THREE.PointsMaterial({
        color: 0x9fb0ff,
        size: 0.03,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        sizeAttenuation: true,
      })
    );
    const particles = new THREE.Points(particleGeometry, particleMaterial);
    scene.add(particles);

    // ── Backdrop glow ────────────────────────────────────────────────────────
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = 256;
    glowCanvas.height = 256;
    const glowContext = glowCanvas.getContext('2d');
    if (glowContext) {
      const gradient = glowContext.createRadialGradient(128, 128, 0, 128, 128, 128);
      gradient.addColorStop(0, 'rgba(80, 115, 255, 0.5)');
      gradient.addColorStop(0.45, 'rgba(43, 75, 255, 0.16)');
      gradient.addColorStop(1, 'rgba(43, 75, 255, 0)');
      glowContext.fillStyle = gradient;
      glowContext.fillRect(0, 0, 256, 256);
    }
    const glowTexture = track(new THREE.CanvasTexture(glowCanvas));
    const glowMaterial = track(
      new THREE.SpriteMaterial({
        map: glowTexture,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0.75,
      })
    );
    const glow = new THREE.Sprite(glowMaterial);
    glow.scale.set(isPanel ? 7.4 : 9, isPanel ? 7.4 : 9, 1);
    glow.position.set(0, 1.5, -3.8);
    scene.add(glow);

    // ── Interaction & sizing ─────────────────────────────────────────────────
    const pointer = { x: 0, y: 0 };
    const target = { x: 0, y: 0 };

    const handlePointerMove = (event: PointerEvent) => {
      const rect = mount.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    };
    mount.addEventListener('pointermove', handlePointerMove);

    const resize = () => {
      const { clientWidth, clientHeight } = mount;
      if (!clientWidth || !clientHeight) return;
      renderer.setSize(clientWidth, clientHeight, false);
      camera.aspect = clientWidth / clientHeight;
      camera.position.z = baseCameraZ * Math.max(1, 1.25 / camera.aspect);
      camera.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(mount);

    // ── Render loop ──────────────────────────────────────────────────────────
    let frame = 0;
    let visible = true;
    let elapsed = 0;
    let last = performance.now();

    const animate = (now: number) => {
      frame = requestAnimationFrame(animate);
      const delta = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (!visible) return;

      elapsed += delta;

      target.x += (pointer.x - target.x) * 0.05;
      target.y += (pointer.y - target.y) * 0.05;

      // Gentle parallax; the line-up only sways, it never spins away.
      display.rotation.y = Math.sin(elapsed * 0.18) * 0.07 + target.x * 0.1;
      camera.position.x = target.x * 0.5;
      camera.position.y = baseCameraY - target.y * 0.3;
      camera.lookAt(0, 1, 0);

      // Each item sways across its showcase angle instead of spinning away.
      turntables.forEach((table) => {
        table.holder.rotation.y = Math.sin(elapsed * 0.35 + table.phase) * table.sway;
        table.holder.position.y = table.baseY + Math.sin(elapsed * 0.8 + table.phase) * 0.008;
      });

      particles.rotation.y = elapsed * 0.01;
      particles.position.y = Math.sin(elapsed * 0.2) * 0.08;

      renderer.render(scene, camera);
    };

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.01 }
    );
    intersectionObserver.observe(mount);

    if (reduceMotion) {
      renderer.render(scene, camera);
    } else {
      frame = requestAnimationFrame(animate);
    }

    const handleVisibility = () => {
      visible = document.visibilityState === 'visible';
      last = performance.now();
    };
    document.addEventListener('visibilitychange', handleVisibility);

    // ── Cleanup ──────────────────────────────────────────────────────────────
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', handleVisibility);
      mount.removeEventListener('pointermove', handlePointerMove);
      observer.disconnect();
      intersectionObserver.disconnect();

      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) {
          object.geometry.dispose();
        }
      });
      disposables.forEach((item) => item.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [variant]);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 ${className}`}
    />
  );
}
