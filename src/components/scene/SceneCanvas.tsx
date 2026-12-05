import { Suspense, useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls, Stars } from '@react-three/drei';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { OrnamentRecord } from '../../types';
import { SnowParticles } from './SnowParticles';
import { TreeScene } from './TreeScene';
import { Fireworks } from './Fireworks';

interface SceneCanvasProps {
  isMobile: boolean;
  cameraResetTrigger: number;
  fireworkTrigger: number;
  onFireworkBurst?: () => void;
  ornaments: OrnamentRecord[];
  onlineCount: number;
  onSelectOrnament: (ornament: OrnamentRecord) => void;
  onTreeBranchClick?: (position: [number, number, number]) => void;
  celebrationBurst: { position: [number, number, number]; key: number } | null;
}

const CAMERA_PRESETS = {
  desktop: {
    pos: [0, 1.8, 11.4] as [number, number, number],
    target: [0, 1.25, -1.0] as [number, number, number],
    fov: 48,
  },
  mobile: {
    pos: [0, 2.35, 14.8] as [number, number, number],
    target: [0, 1.35, -1.2] as [number, number, number],
    fov: 58,
  },
};

function CameraRig({
  isMobile,
  resetTrigger,
}: {
  isMobile: boolean;
  resetTrigger: number;
}) {
  const { camera, size } = useThree();
  const isPortrait = isMobile || size.width / Math.max(1, size.height) < 0.85;
  const presetKey = isPortrait ? 'mobile' : 'desktop';

  const controlsRef = useRef<OrbitControlsImpl>(null);
  const desiredPos = useRef(new THREE.Vector3(...CAMERA_PRESETS[presetKey].pos));
  const desiredTarget = useRef(new THREE.Vector3(...CAMERA_PRESETS[presetKey].target));
  const isAnimating = useRef(true);

  useEffect(() => {
    const preset = CAMERA_PRESETS[presetKey];
    desiredPos.current.set(...preset.pos);
    desiredTarget.current.set(...preset.target);
    isAnimating.current = true;

    if (camera instanceof THREE.PerspectiveCamera && camera.fov !== preset.fov) {
      camera.fov = preset.fov;
      camera.updateProjectionMatrix();
    }
  }, [presetKey, resetTrigger, camera]);

  useFrame((_, rawDelta) => {
    const controls = controlsRef.current;
    if (!controls) return;

    if (isAnimating.current) {
      const delta = Math.min(rawDelta, 0.05);
      const factor = 1 - Math.exp(-4.5 * delta);
      camera.position.lerp(desiredPos.current, factor);
      controls.target.lerp(desiredTarget.current, factor);

      if (
        camera.position.distanceTo(desiredPos.current) < 0.04 &&
        controls.target.distanceTo(desiredTarget.current) < 0.04
      ) {
        isAnimating.current = false;
      }
    }

    controls.update();
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.055}
      enablePan={false}
      rotateSpeed={isPortrait ? 0.85 : 1.0}
      minDistance={4.8}
      maxDistance={isPortrait ? 22.0 : 18.5}
      minPolarAngle={0.28}
      maxPolarAngle={Math.PI / 2 - 0.04}
      onStart={() => {
        isAnimating.current = false;
      }}
    />
  );
}

export function SceneCanvas({
  isMobile,
  cameraResetTrigger,
  fireworkTrigger,
  onFireworkBurst,
  ornaments,
  onlineCount,
  onSelectOrnament,
  onTreeBranchClick,
  celebrationBurst,
}: SceneCanvasProps) {
  const snowCount = isMobile ? 600 : 1600;

  return (
    <div className="fixed inset-0 z-0 h-screen w-screen touch-none">
      <Canvas
        shadows
        dpr={[1, isMobile ? 1.5 : 2]}
        camera={{
          position: isMobile ? [0, 2.35, 14.8] : [0, 1.8, 11.4],
          fov: isMobile ? 58 : 48,
          near: 0.1,
          far: 120,
        }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.12,
        }}
      >
        <color attach="background" args={['#091A42']} />
        <fogExp2 attach="fog" args={['#0D2458', 0.015]} />

        <CameraRig isMobile={isMobile} resetTrigger={cameraResetTrigger} />

        <Suspense fallback={null}>
          {/* Offline-safe procedural HDRI reflections for lifelike gold, glass & ice */}
          <Environment resolution={256} frames={1}>
            <Lightformer
              form="circle"
              intensity={2.4}
              color="#FFE2A3"
              scale={[8, 8, 1]}
              position={[0, 7, 8]}
              target={[0, 0, 0]}
            />
            <Lightformer
              form="ring"
              intensity={1.5}
              color="#7FB8FF"
              scale={[12, 12, 1]}
              position={[0, 12, -8]}
              target={[0, 0, 0]}
            />
            <Lightformer
              form="rect"
              intensity={1.2}
              color="#D94B64"
              scale={[6, 4, 1]}
              position={[-9, 3, 2]}
              target={[0, 0, 0]}
            />
            <Lightformer
              form="rect"
              intensity={1.4}
              color="#FFD384"
              scale={[6, 4, 1]}
              position={[9, 3, 2]}
              target={[0, 0, 0]}
            />
          </Environment>

          <Stars
            radius={42}
            depth={25}
            count={isMobile ? 900 : 2200}
            factor={3}
            saturation={0.2}
            fade
            speed={0.4}
          />
          <SnowParticles count={snowCount} opacity={0.82} />
          <Fireworks salvoTrigger={fireworkTrigger} onBurst={onFireworkBurst} />
          <TreeScene
            ornaments={ornaments}
            onlineCount={onlineCount}
            onSelectOrnament={onSelectOrnament}
            onTreeBranchClick={onTreeBranchClick}
            celebrationBurst={celebrationBurst}
          />

          <EffectComposer multisampling={0}>
            <Bloom luminanceThreshold={0.74} intensity={0.85} mipmapBlur />
            <Vignette eskil={false} offset={0.22} darkness={0.42} />
          </EffectComposer>
        </Suspense>
      </Canvas>
    </div>
  );
}
