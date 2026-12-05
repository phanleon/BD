import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface FireworksProps {
  salvoTrigger: number;
  onBurst?: () => void;
}

const MAX_ROCKETS = 6;
const SPARKS_PER_ROCKET = 84;
const TOTAL_SPARKS = MAX_ROCKETS * SPARKS_PER_ROCKET;

const FIREWORK_PALETTES: Array<[THREE.Color, THREE.Color]> = [
  [new THREE.Color('#FFE48C'), new THREE.Color('#FF9F45')], // Champagne Gold
  [new THREE.Color('#FF4B6E'), new THREE.Color('#FFD699')], // Ruby Crimson & Gold
  [new THREE.Color('#3BF5A4'), new THREE.Color('#C4FFE8')], // Emerald Mint
  [new THREE.Color('#5EC2FF'), new THREE.Color('#E3F4FF')], // Sapphire Ice
  [new THREE.Color('#DF7BFF'), new THREE.Color('#FF8AD4')], // Orchid Rose
];

interface RocketState {
  phase: 'idle' | 'rising' | 'bursting';
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  targetY: number;
  age: number;
  burstDuration: number;
  paletteIndex: number;
  sparkDirs: Float32Array;
  sparkSpeeds: Float32Array;
}

function createFireworkGlowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const c = size / 2;
    const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.28, 'rgba(255, 245, 210, 0.9)');
    grad.addColorStop(0.65, 'rgba(255, 215, 140, 0.28)');
    grad.addColorStop(1, 'rgba(255, 200, 120, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function Fireworks({ salvoTrigger, onBurst }: FireworksProps) {
  const pointsRef = useRef<THREE.Points>(null);
  const autoTimerRef = useRef(1.2);
  const nextSlotRef = useRef(0);
  const prevTriggerRef = useRef(salvoTrigger);
  const onBurstRef = useRef(onBurst);
  onBurstRef.current = onBurst;

  const glowTexture = useMemo(() => createFireworkGlowTexture(), []);

  const rockets = useRef<RocketState[]>(
    Array.from({ length: MAX_ROCKETS }).map(() => {
      const dirs = new Float32Array(SPARKS_PER_ROCKET * 3);
      const speeds = new Float32Array(SPARKS_PER_ROCKET);
      return {
        phase: 'idle',
        pos: new THREE.Vector3(0, -100, 0),
        vel: new THREE.Vector3(),
        targetY: 11,
        age: 0,
        burstDuration: 2.3,
        paletteIndex: 0,
        sparkDirs: dirs,
        sparkSpeeds: speeds,
      };
    })
  );

  const launchRocket = (offsetX?: number) => {
    const idx = nextSlotRef.current % MAX_ROCKETS;
    nextSlotRef.current++;
    const r = rockets.current[idx];

    const startX = offsetX !== undefined ? offsetX : (Math.random() - 0.5) * 18;
    const startZ = -10.5 - Math.random() * 6.5;
    const targetY = 9.2 + Math.random() * 4.2;

    r.phase = 'rising';
    r.pos.set(startX, 0.8, startZ);
    r.vel.set((Math.random() - 0.5) * 1.2, 8.8 + Math.random() * 2.2, 0);
    r.targetY = targetY;
    r.age = 0;
    r.burstDuration = 2.1 + Math.random() * 0.65;
    r.paletteIndex = Math.floor(Math.random() * FIREWORK_PALETTES.length);

    // Precompute spherical starburst directions for crisp chrysanthemum explosion
    for (let i = 0; i < SPARKS_PER_ROCKET; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      r.sparkDirs[i * 3] = Math.sin(phi) * Math.cos(theta);
      r.sparkDirs[i * 3 + 1] = Math.cos(phi);
      r.sparkDirs[i * 3 + 2] = Math.sin(phi) * Math.sin(theta);
      // Outer shell + inner glittering ring
      const isOuter = i < SPARKS_PER_ROCKET * 0.72;
      r.sparkSpeeds[i] = isOuter ? 3.2 + Math.random() * 1.5 : 1.4 + Math.random() * 1.2;
    }
  };

  // Launch a celebratory 3-rocket salvo whenever the user clicks "Bắn Pháo Hoa"
  useEffect(() => {
    if (salvoTrigger !== prevTriggerRef.current) {
      prevTriggerRef.current = salvoTrigger;
      launchRocket(-5.5 + (Math.random() - 0.5) * 2);
      window.setTimeout(() => launchRocket(0 + (Math.random() - 0.5) * 2), 220);
      window.setTimeout(() => launchRocket(5.5 + (Math.random() - 0.5) * 2), 440);
    }
  }, [salvoTrigger]);

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(TOTAL_SPARKS * 3);
    const colors = new Float32Array(TOTAL_SPARKS * 3);
    positions.fill(-999);
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  }, []);

  const tmpColor = useMemo(() => new THREE.Color(), []);

  useFrame((_, rawDelta) => {
    const pts = pointsRef.current;
    if (!pts) return;

    const delta = Math.min(rawDelta, 0.05);

    // Periodic automatic festive fireworks every ~3.6 seconds
    autoTimerRef.current -= delta;
    if (autoTimerRef.current <= 0) {
      autoTimerRef.current = 3.2 + Math.random() * 1.6;
      launchRocket();
    }

    const posAttr = pts.geometry.getAttribute('position') as THREE.BufferAttribute;
    const colAttr = pts.geometry.getAttribute('color') as THREE.BufferAttribute;
    const posArr = posAttr.array as Float32Array;
    const colArr = colAttr.array as Float32Array;

    for (let rIdx = 0; rIdx < MAX_ROCKETS; rIdx++) {
      const r = rockets.current[rIdx];
      const baseOffset = rIdx * SPARKS_PER_ROCKET;

      if (r.phase === 'idle') {
        for (let i = 0; i < SPARKS_PER_ROCKET; i++) {
          const i3 = (baseOffset + i) * 3;
          posArr[i3 + 1] = -999;
          colArr[i3] = 0;
          colArr[i3 + 1] = 0;
          colArr[i3 + 2] = 0;
        }
        continue;
      }

      if (r.phase === 'rising') {
        r.pos.addScaledVector(r.vel, delta);
        r.vel.y -= 2.2 * delta;

        // Render glowing comet head + trailing sparks along rocket path
        for (let i = 0; i < SPARKS_PER_ROCKET; i++) {
          const i3 = (baseOffset + i) * 3;
          if (i < 10) {
            const trail = i * 0.12;
            posArr[i3] = r.pos.x - r.vel.x * trail * 0.08 + (Math.random() - 0.5) * 0.06;
            posArr[i3 + 1] = r.pos.y - trail * 0.7;
            posArr[i3 + 2] = r.pos.z + (Math.random() - 0.5) * 0.06;
            const fade = Math.max(0, 1 - i / 10) * 1.8;
            colArr[i3] = 1.0 * fade;
            colArr[i3 + 1] = 0.88 * fade;
            colArr[i3 + 2] = 0.55 * fade;
          } else {
            posArr[i3 + 1] = -999;
            colArr[i3] = 0;
            colArr[i3 + 1] = 0;
            colArr[i3 + 2] = 0;
          }
        }

        if (r.pos.y >= r.targetY || r.vel.y <= 1.2) {
          r.phase = 'bursting';
          r.age = 0;
          onBurstRef.current?.();
        }
      } else if (r.phase === 'bursting') {
        r.age += delta;
        const progress = r.age / r.burstDuration;

        if (progress >= 1) {
          r.phase = 'idle';
          continue;
        }

        const [primary, secondary] = FIREWORK_PALETTES[r.paletteIndex];
        // Smooth radial expansion with air drag + gentle willow gravity droop
        const dragFactor = (1 - Math.exp(-r.age * 2.4)) / 2.4;
        const gravityDrop = 0.5 * 1.55 * r.age * r.age;
        const fade = Math.pow(1 - progress, 1.35);

        for (let i = 0; i < SPARKS_PER_ROCKET; i++) {
          const i3 = (baseOffset + i) * 3;
          const spd = r.sparkSpeeds[i];
          posArr[i3] = r.pos.x + r.sparkDirs[i * 3] * spd * dragFactor;
          posArr[i3 + 1] = r.pos.y + r.sparkDirs[i * 3 + 1] * spd * dragFactor - gravityDrop;
          posArr[i3 + 2] = r.pos.z + r.sparkDirs[i * 3 + 2] * spd * dragFactor;

          const twinkle = progress > 0.45 ? 0.65 + 0.35 * Math.sin(r.age * 22 + i * 3.1) : 1.0;
          const intensity = fade * twinkle * 2.1;
          tmpColor.copy(i % 3 === 0 ? secondary : primary).multiplyScalar(intensity);

          colArr[i3] = tmpColor.r;
          colArr[i3 + 1] = tmpColor.g;
          colArr[i3 + 2] = tmpColor.b;
        }
      }
    }

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  });

  return (
    <points ref={pointsRef} position={[0, -2.55, 0]} geometry={geometry} frustumCulled={false}>
      <pointsMaterial
        map={glowTexture}
        size={0.42}
        sizeAttenuation
        vertexColors
        transparent
        opacity={0.95}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </points>
  );
}
