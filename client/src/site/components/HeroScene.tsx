import { useEffect, useRef } from 'react';
import * as THREE from 'three';

type HeroSceneProps = {
  className?: string;
  /** `panel` renders a lighter, smaller scene for inline sections. */
  variant?: 'hero' | 'panel';
};

type Crate = {
  mesh: THREE.Mesh;
  edges: THREE.LineSegments;
  baseY: number;
  phase: number;
  spin: number;
};

/**
 * Three.js hero visual: a floating cluster of warehouse crates over a glowing
 * grid. Rendered once and animated with a single requestAnimationFrame loop.
 */
export default function HeroScene({ className = '', variant = 'hero' }: HeroSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isPanel = variant === 'panel';

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x060a14, isPanel ? 0.05 : 0.038);

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, isPanel ? 1.2 : 1.7, isPanel ? 9.4 : 9.4);
    camera.lookAt(0, 0.35, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.3;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    mount.appendChild(renderer.domElement);

    // ── Lighting ────────────────────────────────────────────────────────────
    const ambient = new THREE.AmbientLight(0x4a5a8f, 1.5);
    scene.add(ambient);

    const key = new THREE.DirectionalLight(0xe8eeff, 5.2);
    key.position.set(5, 9, 6);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x4f6bff, 4.2);
    rim.position.set(-7, 3, -5);
    scene.add(rim);

    const bluePoint = new THREE.PointLight(0x3b5bff, 110, 26, 2);
    bluePoint.position.set(-4.5, 2.2, 3.2);
    scene.add(bluePoint);

    const cyanPoint = new THREE.PointLight(0x22d3ee, 55, 20, 2);
    cyanPoint.position.set(4.6, -1.4, 3.8);
    scene.add(cyanPoint);

    // ── Crates ──────────────────────────────────────────────────────────────
    const group = new THREE.Group();
    group.rotation.set(0.16, -0.5, 0.02);
    group.scale.setScalar(isPanel ? 0.78 : 0.8);
    group.position.set(0, isPanel ? -0.55 : -0.15, 0);
    scene.add(group);

    const geometry = new THREE.BoxGeometry(1.02, 1.02, 1.02);
    const edgeGeometry = new THREE.EdgesGeometry(geometry);
    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: 0x1b2c6e,
      metalness: 0.3,
      roughness: 0.55,
      emissive: 0x2b4bff,
      emissiveIntensity: 0.32,
    });
    const edgeMaterial = new THREE.LineBasicMaterial({
      color: 0xa8b8ff,
      transparent: true,
      opacity: 0.9,
    });

    const layout: [number, number, number][] = isPanel
      ? [
          [-1.15, 0, 0.1],
          [0, 0, -0.15],
          [1.15, 0, 0.1],
          [0, 1.15, 0],
          [-0.58, 0.58, 0.7],
        ]
      : [
          [-2.3, 0, 0.1],
          [-1.15, 0, -0.2],
          [0, 0, 0.15],
          [1.15, 0, -0.2],
          [2.3, 0, 0.1],
          [-1.72, 1.15, 0],
          [-0.58, 1.15, 0.2],
          [0.58, 1.15, -0.15],
          [1.72, 1.15, 0],
          [-1.15, 2.3, 0.1],
          [0, 2.3, -0.1],
          [1.15, 2.3, 0.1],
        ];

    const crates: Crate[] = layout.map(([x, y, z], index) => {
      const mesh = new THREE.Mesh(geometry, bodyMaterial);
      mesh.position.set(x, y, z);
      mesh.rotation.set(0, 0, 0);

      const edges = new THREE.LineSegments(edgeGeometry, edgeMaterial);
      edges.position.copy(mesh.position);

      group.add(mesh);
      group.add(edges);

      return {
        mesh,
        edges,
        baseY: y,
        phase: index * 0.7,
        spin: (index % 2 === 0 ? 1 : -1) * (0.05 + (index % 3) * 0.02),
      };
    });

    // A brighter "hero" crate near the centre.
    const heroMaterial = new THREE.MeshStandardMaterial({
      color: 0x1d2f74,
      metalness: 0.7,
      roughness: 0.25,
      emissive: 0x3b5bff,
      emissiveIntensity: 1.25,
    });
    const heroCrate = new THREE.Mesh(geometry, heroMaterial);
    heroCrate.position.set(0, 1.15, 0.95);
    heroCrate.rotation.set(0.15, 0.6, 0);
    const heroEdges = new THREE.LineSegments(
      edgeGeometry,
      new THREE.LineBasicMaterial({ color: 0x9fb0ff, transparent: true, opacity: 0.85 })
    );
    heroEdges.position.copy(heroCrate.position);
    heroEdges.rotation.copy(heroCrate.rotation);
    group.add(heroCrate, heroEdges);

    // ── Floor grid ──────────────────────────────────────────────────────────
    const grid = new THREE.GridHelper(34, 34, 0x2b4bff, 0x0f1a3d);
    grid.position.y = -2.05;
    const gridMaterials = Array.isArray(grid.material) ? grid.material : [grid.material];
    gridMaterials.forEach((material) => {
      material.transparent = true;
      material.opacity = isPanel ? 0.24 : 0.42;
    });
    scene.add(grid);

    // ── Dust particles ──────────────────────────────────────────────────────
    const particleCount = isPanel ? 140 : 320;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 16;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 10;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 10;
    }
    const particleGeometry = new THREE.BufferGeometry();
    particleGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const particleMaterial = new THREE.PointsMaterial({
      color: 0x9fb0ff,
      size: 0.035,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const particles = new THREE.Points(particleGeometry, particleMaterial);
    scene.add(particles);

    // Soft additive glow behind the crate cluster.
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = 256;
    glowCanvas.height = 256;
    const glowContext = glowCanvas.getContext('2d');
    if (glowContext) {
      const gradient = glowContext.createRadialGradient(128, 128, 0, 128, 128, 128);
      gradient.addColorStop(0, 'rgba(90, 120, 255, 0.55)');
      gradient.addColorStop(0.45, 'rgba(43, 75, 255, 0.18)');
      gradient.addColorStop(1, 'rgba(43, 75, 255, 0)');
      glowContext.fillStyle = gradient;
      glowContext.fillRect(0, 0, 256, 256);
    }
    const glowTexture = new THREE.CanvasTexture(glowCanvas);
    const glowMaterial = new THREE.SpriteMaterial({
      map: glowTexture,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.85,
    });
    const glow = new THREE.Sprite(glowMaterial);
    glow.scale.set(isPanel ? 6 : 7.4, isPanel ? 6 : 7.4, 1);
    glow.position.set(0, 0.5, -2.4);
    scene.add(glow);

    // ── Interaction & sizing ────────────────────────────────────────────────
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
      camera.position.z = isPanel ? 8.2 : 9.4 * Math.max(1, 1.3 / camera.aspect);
      camera.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(mount);

    // ── Render loop ─────────────────────────────────────────────────────────
    let frame = 0;
    let visible = true;
    let elapsed = 0;
    let last = performance.now();

    const render = () => {
      renderer.render(scene, camera);
    };

    const animate = (now: number) => {
      frame = requestAnimationFrame(animate);
      const delta = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (!visible) return;

      elapsed += delta;

      target.x += (pointer.x - target.x) * 0.045;
      target.y += (pointer.y - target.y) * 0.045;

      group.rotation.y += delta * 0.11;
      group.rotation.x = 0.16 + target.y * 0.12;
      group.position.x = target.x * 0.25;

      camera.position.x = target.x * 0.55;
      camera.position.y = (isPanel ? 1.2 : 1.7) - target.y * 0.35;
      camera.lookAt(0, 0.35, 0);

      crates.forEach((crate) => {
        const bob = Math.sin(elapsed * 0.9 + crate.phase) * 0.055;
        crate.mesh.position.y = crate.baseY + bob;
        crate.edges.position.y = crate.baseY + bob;
        crate.mesh.rotation.y += delta * crate.spin;
        crate.edges.rotation.y = crate.mesh.rotation.y;
      });

      heroCrate.rotation.y += delta * 0.28;
      heroEdges.rotation.y = heroCrate.rotation.y;
      heroCrate.position.y = 1.15 + Math.sin(elapsed * 0.8 + 1.2) * 0.07;
      heroEdges.position.y = heroCrate.position.y;

      particles.rotation.y = elapsed * 0.012;

      render();
    };

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.01 }
    );
    intersectionObserver.observe(mount);

    if (reduceMotion) {
      render();
    } else {
      frame = requestAnimationFrame(animate);
    }

    const handleVisibility = () => {
      visible = document.visibilityState === 'visible';
      last = performance.now();
    };
    document.addEventListener('visibilitychange', handleVisibility);

    // ── Cleanup ─────────────────────────────────────────────────────────────
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', handleVisibility);
      mount.removeEventListener('pointermove', handlePointerMove);
      observer.disconnect();
      intersectionObserver.disconnect();

      geometry.dispose();
      edgeGeometry.dispose();
      bodyMaterial.dispose();
      edgeMaterial.dispose();
      heroMaterial.dispose();
      (heroEdges.material as THREE.Material).dispose();
      particleGeometry.dispose();
      particleMaterial.dispose();
      glowTexture.dispose();
      glowMaterial.dispose();
      gridMaterials.forEach((material) => material.dispose());
      grid.geometry.dispose();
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
