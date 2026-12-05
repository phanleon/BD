import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface SnowParticlesProps {
  count: number;
  areaWidth?: number;
  areaHeight?: number;
  opacity?: number;
}

/**
 * Generates a soft radial snowflake glow texture procedurally on an offscreen canvas
 * so zero external image assets are required.
 */
function createSnowflakeTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const gradient = ctx.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2
    );
    gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
    gradient.addColorStop(0.35, 'rgba(232, 242, 255, 0.85)');
    gradient.addColorStop(0.7, 'rgba(200, 224, 255, 0.25)');
    gradient.addColorStop(1, 'rgba(200, 224, 255, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

export function SnowParticles({
  count,
  areaWidth = 26,
  areaHeight = 16,
  opacity = 0.78,
}: SnowParticlesProps) {
  const pointsRef = useRef<THREE.Points>(null);

  const snowTexture = useMemo(() => createSnowflakeTexture(), []);

  const { positions, speeds, driftPhases, driftAmplitudes } = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const spd = new Float32Array(count);
    const phases = new Float32Array(count);
    const amps = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      pos[i3] = (Math.random() - 0.5) * areaWidth;
      pos[i3 + 1] = Math.random() * areaHeight - 1.5;
      pos[i3 + 2] = (Math.random() - 0.5) * areaWidth;

      spd[i] = 0.45 + Math.random() * 0.85;
      phases[i] = Math.random() * Math.PI * 2;
      amps[i] = 0.15 + Math.random() * 0.35;
    }

    return {
      positions: pos,
      speeds: spd,
      driftPhases: phases,
      driftAmplitudes: amps,
    };
  }, [count, areaWidth, areaHeight]);

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, [positions]);

  useFrame((state, rawDelta) => {
    const pts = pointsRef.current;
    if (!pts) return;

    // Clamp delta to prevent large jumps when tabbing back
    const delta = Math.min(rawDelta, 0.05);
    const elapsed = state.clock.elapsedTime;
    const posAttr = pts.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const halfWidth = areaWidth / 2;

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const phase = driftPhases[i];
      const amp = driftAmplitudes[i];

      arr[i3 + 1] -= speeds[i] * delta;
      arr[i3] += Math.sin(elapsed * 0.65 + phase) * amp * delta;
      arr[i3 + 2] += Math.cos(elapsed * 0.5 + phase) * amp * 0.6 * delta;

      if (arr[i3 + 1] < -1.2) {
        arr[i3 + 1] = areaHeight - 1.2;
        arr[i3] = (Math.random() - 0.5) * areaWidth;
        arr[i3 + 2] = (Math.random() - 0.5) * areaWidth;
      }

      if (arr[i3] > halfWidth) arr[i3] = -halfWidth;
      if (arr[i3] < -halfWidth) arr[i3] = halfWidth;
    }

    posAttr.needsUpdate = true;
  });

  return (
    <points ref={pointsRef} geometry={geometry} frustumCulled={false}>
      <pointsMaterial
        map={snowTexture}
        size={0.14}
        sizeAttenuation
        transparent
        opacity={opacity}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        color="#EAF4FF"
      />
    </points>
  );
}
