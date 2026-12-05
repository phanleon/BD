import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html, MeshReflectorMaterial, RoundedBox, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import type { OrnamentRecord, OrnamentType } from '../../types';
import { getTreeRadiusAtY, projectPointToTreeSurface } from '../../utils/fibonacciTree';

interface TreeSceneProps {
  ornaments: OrnamentRecord[];
  onlineCount?: number;
  onSelectOrnament: (ornament: OrnamentRecord) => void;
  onTreeBranchClick?: (position: [number, number, number]) => void;
  celebrationBurst: { position: [number, number, number]; key: number } | null;
}

function seededRandom(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Procedural dense velvety Fraser Fir pine-bough texture matching Image 2:
 * rich deep emerald interior, lush mid-green needles, and fresh bright-green
 * softly upturned curled tips with zero sparse gaps.
 */
function createPineFrondTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, size, size);

    const drawDenseFirSpray = (
      startX: number,
      startY: number,
      angle: number,
      length: number,
      needleSpread: number
    ) => {
      const endX = startX + Math.cos(angle) * length;
      const endY = startY + Math.sin(angle) * length;

      // Rich dark interior base for lush depth
      ctx.strokeStyle = '#0D2B14';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(endX, endY);
      ctx.stroke();

      // Dense overlapping Fraser fir needles (deep green -> mid green -> fresh bright curled tips)
      const steps = 48;
      for (let i = 0; i < steps; i++) {
        const t = i / (steps - 1);
        const bx = startX + (endX - startX) * t;
        const by = startY + (endY - startY) * t;
        const nLen = (1 - t * 0.28) * needleSpread;

        for (const side of [-1, 1]) {
          const nAngle = angle + side * (0.56 + (i % 3) * 0.12);
          const nx = bx + Math.cos(nAngle) * nLen;
          const ny = by + Math.sin(nAngle) * nLen;

          if (t > 0.68) {
            ctx.strokeStyle = i % 2 === 0 ? '#69B558' : '#4C9844';
          } else if (t > 0.35) {
            ctx.strokeStyle = i % 2 === 0 ? '#2D7533' : '#215E28';
          } else {
            ctx.strokeStyle = '#133D1B';
          }
          ctx.lineWidth = 4.2;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(nx, ny);
          ctx.stroke();
        }
      }

      // Soft upturned fresh-green tip rosette at end of twig
      ctx.fillStyle = '#6DB85C';
      ctx.beginPath();
      ctx.arc(endX, endY, 7, 0, Math.PI * 2);
      ctx.fill();
    };

    // Dense fan of 9 overlapping fir sprays for ultra-plush velvety foliage
    drawDenseFirSpray(size * 0.5, size * 0.96, -Math.PI / 2, size * 0.9, 46);
    drawDenseFirSpray(size * 0.5, size * 0.88, -Math.PI / 2 - 0.68, size * 0.68, 36);
    drawDenseFirSpray(size * 0.5, size * 0.88, -Math.PI / 2 + 0.68, size * 0.68, 36);
    drawDenseFirSpray(size * 0.5, size * 0.72, -Math.PI / 2 - 0.56, size * 0.6, 34);
    drawDenseFirSpray(size * 0.5, size * 0.72, -Math.PI / 2 + 0.56, size * 0.6, 34);
    drawDenseFirSpray(size * 0.5, size * 0.54, -Math.PI / 2 - 0.44, size * 0.48, 28);
    drawDenseFirSpray(size * 0.5, size * 0.54, -Math.PI / 2 + 0.44, size * 0.48, 28);
    drawDenseFirSpray(size * 0.5, size * 0.36, -Math.PI / 2 - 0.32, size * 0.34, 22);
    drawDenseFirSpray(size * 0.5, size * 0.36, -Math.PI / 2 + 0.32, size * 0.34, 22);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a gently drooping, curved pine-bough card geometry so every branch
 * arches naturally downward under the weight of winter snow.
 */
function createCurvedBoughGeometry(): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(1.0, 1.35, 4, 6);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  // Shift pivot to base of branch (y = 0..1.35) and curve gracefully outward/downward
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) + 0.675; // 0 at stem, 1.35 at tip
    const t = y / 1.35;
    // Drooping arch in Z + slight cup across X for volumetric fullness
    const zCurve = Math.sin(t * Math.PI * 0.85) * 0.22 - t * t * 0.28 - Math.abs(x) * 0.14;
    pos.setXYZ(i, x, y, zCurve);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Organic feathery 16-whorl Christmas Tree built from drooping curved pine-needle fronds
 * around a soft tapered dark-evergreen core.
 */
function OrganicFeatheryTree({
  onDoubleClick,
}: {
  onDoubleClick: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const frondTex = useMemo(() => createPineFrondTexture(), []);
  const frondGeo = useMemo(() => createCurvedBoughGeometry(), []);
  const instancedRef = useRef<THREE.InstancedMesh>(null);

  const fronds = useMemo(() => {
    const list: Array<{
      pos: THREE.Vector3;
      rot: THREE.Euler;
      scale: THREE.Vector3;
      color: THREE.Color;
    }> = [];

    const palette = [
      new THREE.Color('#8CE08A'),
      new THREE.Color('#A0EA98'),
      new THREE.Color('#B4F2A8'),
      new THREE.Color('#C8F7BC'),
    ];

    const whorls = 26;
    let seed = 1;

    for (let w = 0; w < whorls; w++) {
      const t = w / (whorls - 1);
      const y = 0.72 + t * 5.62;
      const baseR = getTreeRadiusAtY(y);
      const countInWhorl = Math.max(12, Math.round(34 * (1 - t * 0.55)));

      for (let i = 0; i < countInWhorl; i++) {
        seed++;
        const r1 = seededRandom(seed * 5 + 1);
        const r2 = seededRandom(seed * 5 + 2);
        const r3 = seededRandom(seed * 5 + 3);

        const angle = (i / countInWhorl) * Math.PI * 2 + w * 0.55 + (r1 - 0.5) * 0.22;
        const innerOffset = baseR * (0.24 + r2 * 0.26);
        const px = Math.cos(angle) * innerOffset;
        const pz = Math.sin(angle) * innerOffset;
        const py = y + (r3 - 0.5) * 0.14;

        const boughLen = Math.max(0.54, baseR * (0.82 + r1 * 0.26));
        const boughWidth = boughLen * (0.98 + r2 * 0.26);

        const dummy = new THREE.Object3D();
        dummy.position.set(px, py, pz);
        // Orient frond radially outward and pitched gently downward like a real spruce
        dummy.rotation.set(0, -angle + Math.PI / 2, 0);
        dummy.rotateX(1.08 + (1 - t) * 0.22 + (r3 - 0.5) * 0.18);
        dummy.rotateZ((r1 - 0.5) * 0.35);

        list.push({
          pos: dummy.position.clone(),
          rot: dummy.rotation.clone(),
          scale: new THREE.Vector3(boughWidth, boughLen, 1),
          color: palette[Math.floor(r2 * palette.length) % palette.length],
        });
      }
    }

    return list;
  }, []);

  useEffect(() => {
    const mesh = instancedRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < fronds.length; i++) {
      const f = fronds[i];
      dummy.position.copy(f.pos);
      dummy.rotation.copy(f.rot);
      dummy.scale.copy(f.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, f.color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [fronds]);

  // Softly curved sculpted inner core so no gaps show through
  const coreGeo = useMemo(() => {
    const points: THREE.Vector2[] = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const y = 0.7 + t * 5.65;
      const r = Math.max(0.02, getTreeRadiusAtY(y) * 0.68);
      points.push(new THREE.Vector2(r, y));
    }
    return new THREE.LatheGeometry(points, 24);
  }, []);

  return (
    <group>
      {/* Sculpted curved inner evergreen body */}
      <mesh geometry={coreGeo} castShadow receiveShadow>
        <meshStandardMaterial color="#0A1E10" roughness={0.94} />
      </mesh>

      {/* Feathery drooping curved pine-needle fronds */}
      <instancedMesh
        ref={instancedRef}
        args={[frondGeo, undefined, fronds.length]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          map={frondTex}
          alphaTest={0.35}
          side={THREE.DoubleSide}
          roughness={0.82}
          metalness={0.04}
        />
      </instancedMesh>

      {/* Smooth invisible raycast surface for double-click branch placement */}
      <mesh position={[0, 3.7, 0]} onDoubleClick={onDoubleClick}>
        <coneGeometry args={[2.45, 5.5, 24]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

/**
 * Procedural soft radial starburst/bokeh texture for dreamy photographic glow.
 */
function createStarGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, size / 2);
    grad.addColorStop(0, 'rgba(255, 250, 225, 1)');
    grad.addColorStop(0.22, 'rgba(255, 220, 140, 0.72)');
    grad.addColorStop(0.55, 'rgba(245, 185, 85, 0.2)');
    grad.addColorStop(1, 'rgba(245, 185, 85, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = 'rgba(255, 248, 220, 0.48)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, size * 0.46, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, cy, 2.2, size * 0.46, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Dense 320 warm incandescent fairy lights nestled inside and along the boughs.
 */
function DenseWarmFairyLights() {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const bulbCount = 320;

  const bulbData = useMemo(() => {
    const items: Array<{
      position: THREE.Vector3;
      phase: number;
      baseColor: THREE.Color;
      scale: number;
    }> = [];

    const warmGlow = new THREE.Color('#FFF0C2');
    const incandescent = new THREE.Color('#FFD27A');
    const softAmber = new THREE.Color('#FFB84D');

    const turns = 11.5;
    for (let i = 0; i < bulbCount; i++) {
      const t = i / (bulbCount - 1);
      const y = 0.88 + t * 5.42;
      const outerR = getTreeRadiusAtY(y);
      const depthFactor = i % 3 === 0 ? 0.72 : i % 3 === 1 ? 0.94 : 1.04;
      const r = outerR * depthFactor;
      const theta = t * Math.PI * 2 * turns + seededRandom(i * 7) * 0.45;

      const colorChoice = i % 4 === 0 ? warmGlow : i % 3 === 0 ? softAmber : incandescent;
      items.push({
        position: new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r),
        phase: seededRandom(i * 13) * Math.PI * 2,
        baseColor: colorChoice,
        scale: i % 5 === 0 ? 0.05 : 0.035,
      });
    }
    return items;
  }, []);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const colorTmp = useMemo(() => new THREE.Color(), []);

  useFrame((state) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const t = state.clock.elapsedTime;

    for (let i = 0; i < bulbData.length; i++) {
      const bulb = bulbData[i];
      const wave = 0.5 + 0.5 * Math.sin(t * 2.4 + bulb.phase);
      const s = bulb.scale * (0.85 + wave * 0.45);

      dummy.position.copy(bulb.position);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      const brightness = 1.15 + wave * 1.45;
      colorTmp.copy(bulb.baseColor).multiplyScalar(brightness);
      mesh.setColorAt(i, colorTmp);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, bulbCount]}>
      <sphereGeometry args={[1, 8, 8]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

/**
 * Dreamy photographic bokeh starlight halos layered around the tree's fairy lights.
 */
function TreeBokehGlow() {
  const glowTex = useMemo(() => createStarGlowTexture(), []);
  const pointsRef = useRef<THREE.Points>(null);

  const geometry = useMemo(() => {
    const count = 90;
    const pos = new Float32Array(count * 3);
    const turns = 9.2;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const y = 0.95 + t * 5.3;
      const r = getTreeRadiusAtY(y) * 1.02;
      const theta = t * Math.PI * 2 * turns + seededRandom(i * 19) * 0.5;
      pos[i * 3] = Math.cos(theta) * r;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = Math.sin(theta) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return geo;
  }, []);

  useFrame((state) => {
    if (!pointsRef.current) return;
    const mat = pointsRef.current.material as THREE.PointsMaterial;
    mat.opacity = 0.56 + Math.sin(state.clock.elapsedTime * 1.8) * 0.14;
  });

  return (
    <points ref={pointsRef} geometry={geometry}>
      <pointsMaterial
        map={glowTex}
        size={0.58}
        sizeAttenuation
        transparent
        opacity={0.62}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        color="#FFE29B"
        toneMapped={false}
      />
    </points>
  );
}

/**
 * Procedural spiral red-and-white peppermint stripe texture for 3D Candy Canes.
 */
let sharedCandyCaneTex: THREE.CanvasTexture | null = null;
function getCandyCaneTexture(): THREE.CanvasTexture {
  if (sharedCandyCaneTex) return sharedCandyCaneTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#FFF9F5';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#D91A32';
    ctx.lineWidth = 22;
    for (let offset = -size; offset < size * 2; offset += 48) {
      ctx.beginPath();
      ctx.moveTo(offset, 0);
      ctx.lineTo(offset + size, size);
      ctx.stroke();
    }
    // Delicate thin mint-crimson accent stripe
    ctx.strokeStyle = '#1E7A48';
    ctx.lineWidth = 4;
    for (let offset = -size + 24; offset < size * 2; offset += 48) {
      ctx.beginPath();
      ctx.moveTo(offset, 0);
      ctx.lineTo(offset + size, size);
      ctx.stroke();
    }
  }
  sharedCandyCaneTex = new THREE.CanvasTexture(canvas);
  sharedCandyCaneTex.colorSpace = THREE.SRGBColorSpace;
  sharedCandyCaneTex.wrapS = THREE.RepeatWrapping;
  sharedCandyCaneTex.wrapT = THREE.RepeatWrapping;
  sharedCandyCaneTex.repeat.set(6, 1);
  sharedCandyCaneTex.needsUpdate = true;
  return sharedCandyCaneTex;
}

let sharedCandyCaneGeo: THREE.TubeGeometry | null = null;
function getCandyCaneGeometry(): THREE.TubeGeometry {
  if (sharedCandyCaneGeo) return sharedCandyCaneGeo;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.45, 0),
    new THREE.Vector3(0, 0.0, 0),
    new THREE.Vector3(0, 0.34, 0),
    new THREE.Vector3(0.05, 0.48, 0),
    new THREE.Vector3(0.18, 0.52, 0),
    new THREE.Vector3(0.27, 0.43, 0),
    new THREE.Vector3(0.27, 0.31, 0),
  ]);
  sharedCandyCaneGeo = new THREE.TubeGeometry(curve, 28, 0.046, 10, false);
  return sharedCandyCaneGeo;
}

/**
 * Reusable 3D curved red-and-white peppermint Candy Cane with optional red bow.
 */
function CandyCane3D({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  withBow = false,
}: {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  withBow?: boolean;
}) {
  const tex = useMemo(() => getCandyCaneTexture(), []);
  const geo = useMemo(() => getCandyCaneGeometry(), []);

  return (
    <group position={position} rotation={rotation} scale={scale}>
      <mesh geometry={geo} castShadow>
        <meshStandardMaterial map={tex} roughness={0.22} metalness={0.08} />
      </mesh>
      {withBow && (
        <group position={[0, 0.16, 0.05]}>
          <mesh position={[-0.06, 0, 0]} rotation={[0, 0, 0.35]}>
            <torusGeometry args={[0.055, 0.018, 8, 14]} />
            <meshStandardMaterial color="#C8182C" roughness={0.45} />
          </mesh>
          <mesh position={[0.06, 0, 0]} rotation={[0, 0, -0.35]}>
            <torusGeometry args={[0.055, 0.018, 8, 14]} />
            <meshStandardMaterial color="#C8182C" roughness={0.45} />
          </mesh>
          <mesh>
            <sphereGeometry args={[0.028, 8, 8]} />
            <meshStandardMaterial color="#F5C76B" metalness={0.85} roughness={0.2} />
          </mesh>
        </group>
      )}
    </group>
  );
}

/**
 * Reusable 3D plush Christmas Stocking with fluffy white fur cuff, heel/toe accents,
 * gold hanging loop, and a mini candy cane peeking out the top!
 */
function ChristmasStocking3D({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  mainColor = '#B81424',
  accentColor = '#1E5B34',
}: {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  mainColor?: string;
  accentColor?: string;
}) {
  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Gold hanging loop */}
      <mesh position={[-0.08, 0.36, 0]}>
        <torusGeometry args={[0.048, 0.012, 8, 14]} />
        <meshStandardMaterial color="#F5C76B" metalness={0.88} roughness={0.2} />
      </mesh>
      {/* Fluffy white plush cuff */}
      <RoundedBox args={[0.28, 0.12, 0.16]} radius={0.05} smoothness={3} position={[0, 0.25, 0]}>
        <meshStandardMaterial color="#F8FBFF" roughness={0.88} />
      </RoundedBox>
      {/* Stocking leg */}
      <mesh position={[0, 0.02, 0]} castShadow>
        <capsuleGeometry args={[0.105, 0.26, 8, 14]} />
        <meshStandardMaterial color={mainColor} roughness={0.78} />
      </mesh>
      {/* Heel patch */}
      <mesh position={[-0.06, -0.14, 0]}>
        <sphereGeometry args={[0.095, 12, 12]} />
        <meshStandardMaterial color={accentColor} roughness={0.78} />
      </mesh>
      {/* Rounded boot foot & toe */}
      <mesh position={[0.1, -0.16, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <capsuleGeometry args={[0.098, 0.18, 8, 14]} />
        <meshStandardMaterial color={mainColor} roughness={0.78} />
      </mesh>
      <mesh position={[0.2, -0.16, 0]}>
        <sphereGeometry args={[0.095, 12, 12]} />
        <meshStandardMaterial color={accentColor} roughness={0.78} />
      </mesh>
      {/* Mini candy cane peeking playfully out of the stocking */}
      <CandyCane3D position={[0.04, 0.34, 0.01]} rotation={[0, 0, -0.25]} scale={0.38} />
    </group>
  );
}

/**
 * Festive Candy Canes & Christmas Stockings decorating the main Christmas Tree,
 * framing the gift pile on the snow island, and lining the lakeside boardwalk!
 */
function FestiveStockingsAndCandyCanes() {
  const treeStockings = useMemo(() => {
    const items: Array<{ pos: [number, number, number]; rotY: number; green: boolean }> = [];
    const count = 8;
    for (let i = 0; i < count; i++) {
      const y = 1.45 + (i % 4) * 1.05;
      const angle = (i / count) * Math.PI * 2 + 0.35;
      const r = getTreeRadiusAtY(y) + 0.09;
      items.push({
        pos: [Math.cos(angle) * r, y, Math.sin(angle) * r],
        rotY: Math.atan2(Math.cos(angle), Math.sin(angle)),
        green: i % 2 === 1,
      });
    }
    return items;
  }, []);

  const treeCandyCanes = useMemo(() => {
    const items: Array<{ pos: [number, number, number]; rotY: number; tilt: number }> = [];
    const count = 10;
    for (let i = 0; i < count; i++) {
      const y = 1.25 + (i % 5) * 0.96;
      const angle = (i / count) * Math.PI * 2 + 0.72;
      const r = getTreeRadiusAtY(y) + 0.08;
      items.push({
        pos: [Math.cos(angle) * r, y, Math.sin(angle) * r],
        rotY: Math.atan2(Math.cos(angle), Math.sin(angle)),
        tilt: i % 2 === 0 ? 0.28 : -0.28,
      });
    }
    return items;
  }, []);

  return (
    <group>
      {/* Plush Christmas Stockings hanging around the Christmas Tree */}
      {treeStockings.map((s, idx) => (
        <ChristmasStocking3D
          key={`ts-${idx}`}
          position={s.pos}
          rotation={[0, s.rotY, 0.08]}
          scale={0.62}
          mainColor={s.green ? '#1B5E38' : '#C8182C'}
          accentColor={s.green ? '#C8182C' : '#F5C76B'}
        />
      ))}

      {/* Striped Peppermint Candy Canes tucked around the Christmas Tree */}
      {treeCandyCanes.map((c, idx) => (
        <CandyCane3D
          key={`tc-${idx}`}
          position={c.pos}
          rotation={[0, c.rotY, c.tilt]}
          scale={0.55}
          withBow={idx % 2 === 0}
        />
      ))}

      {/* Giant Festive Candy Cane Posts flanking the Gift Pile & Boardwalk Entrance */}
      <CandyCane3D position={[-2.35, 0.72, 1.95]} rotation={[0, 0.45, -0.1]} scale={1.55} withBow />
      <CandyCane3D position={[2.35, 0.72, 2.05]} rotation={[0, -2.6, 0.1]} scale={1.55} withBow />
      <CandyCane3D position={[3.35, 0.65, 2.15]} rotation={[0, -0.6, 0.08]} scale={1.35} withBow />
      <CandyCane3D position={[8.15, 0.75, 5.55]} rotation={[0, -2.2, -0.06]} scale={1.55} withBow />
      <CandyCane3D position={[9.25, 0.75, 4.75]} rotation={[0, 0.85, 0.06]} scale={1.55} withBow />
    </group>
  );
}

/**
 * Handcrafted tree decor matching the user's reference photo:
 * - Swooping red-and-white ruffled ribbon garland
 * - Multi-color felt pom-pom baubles (white, sky-blue, raspberry, lime-green, gold & silver)
 * - Dangling cream, red & yellow pinecone/teardrop ornaments
 * - Slender vertical blue-and-white striped icicle twists
 */
function ClassicTreeDecor() {
  const baublesRef = useRef<THREE.InstancedMesh>(null);
  const pineconesRef = useRef<THREE.InstancedMesh>(null);
  const iciclesRef = useRef<THREE.InstancedMesh>(null);

  // Paired wavy ruffled crimson & crisp white garland ribbons swooping around the tree
  const { redRibbonGeo, whiteTrimGeo } = useMemo(() => {
    const redPts: THREE.Vector3[] = [];
    const whitePts: THREE.Vector3[] = [];
    const total = 200;
    const turns = 4.6;
    for (let i = 0; i <= total; i++) {
      const t = i / total;
      const ruffle = Math.sin(t * Math.PI * 56) * 0.055;
      const swag = Math.sin(t * Math.PI * 18) * 0.14;
      const y = 1.05 + t * 4.95 + swag + ruffle * 0.6;
      const r = getTreeRadiusAtY(y) + 0.12 + ruffle;
      const theta = t * Math.PI * 2 * turns;
      redPts.push(new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r));
      whitePts.push(
        new THREE.Vector3(
          Math.cos(theta) * (r + 0.045),
          y + 0.055,
          Math.sin(theta) * (r + 0.045)
        )
      );
    }
    return {
      redRibbonGeo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(redPts), 220, 0.044, 8, false),
      whiteTrimGeo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(whitePts), 220, 0.024, 8, false),
    };
  }, []);

  const pineconeGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, -0.18),
      new THREE.Vector2(0.055, -0.12),
      new THREE.Vector2(0.095, -0.02),
      new THREE.Vector2(0.088, 0.08),
      new THREE.Vector2(0.04, 0.15),
      new THREE.Vector2(0.0, 0.18),
    ];
    return new THREE.LatheGeometry(pts, 12);
  }, []);

  const { baubles, pinecones, icicles } = useMemo(() => {
    const baublePalette = [
      new THREE.Color('#F5F2EC'), // snow white felt
      new THREE.Color('#78B7D8'), // powder sky blue
      new THREE.Color('#D62558'), // raspberry crimson
      new THREE.Color('#6FA84A'), // fresh moss green
      new THREE.Color('#E8BD52'), // warm mustard gold
      new THREE.Color('#D4E0EC'), // mirror silver
    ];
    const pineconePalette = [
      new THREE.Color('#F2E6CC'), // cream woven
      new THREE.Color('#C91E32'), // crimson woven
      new THREE.Color('#ECC558'), // warm yellow woven
    ];

    const bList: Array<{ pos: THREE.Vector3; scale: number; color: THREE.Color }> = [];
    for (let i = 0; i < 58; i++) {
      const frac = (i + 0.5) / 58;
      const y = 0.95 + (1 - Math.sqrt(1 - frac * 0.92)) * 5.05;
      const theta = i * 2.39996 + 0.7;
      const r = getTreeRadiusAtY(y) + 0.12;
      bList.push({
        pos: new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r),
        scale: 0.085 + seededRandom(i * 19) * 0.045,
        color: baublePalette[i % baublePalette.length],
      });
    }

    const pList: Array<{ pos: THREE.Vector3; scale: number; color: THREE.Color }> = [];
    for (let i = 0; i < 28; i++) {
      const frac = (i + 0.5) / 28;
      const y = 1.1 + (1 - Math.sqrt(1 - frac * 0.9)) * 4.7;
      const theta = i * 2.39996 + 2.1;
      const r = getTreeRadiusAtY(y) + 0.16;
      pList.push({
        pos: new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r),
        scale: 0.95 + seededRandom(i * 29) * 0.3,
        color: pineconePalette[i % pineconePalette.length],
      });
    }

    const icList: Array<{ pos: THREE.Vector3; scaleY: number }> = [];
    for (let i = 0; i < 24; i++) {
      const frac = (i + 0.5) / 24;
      const y = 1.15 + (1 - Math.sqrt(1 - frac * 0.9)) * 4.55;
      const theta = i * 2.39996 + 3.8;
      const r = getTreeRadiusAtY(y) + 0.15;
      icList.push({
        pos: new THREE.Vector3(Math.cos(theta) * r, y - 0.12, Math.sin(theta) * r),
        scaleY: 0.85 + seededRandom(i * 37) * 0.45,
      });
    }

    return { baubles: bList, pinecones: pList, icicles: icList };
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();

    if (baublesRef.current) {
      baubles.forEach((b, idx) => {
        dummy.position.copy(b.pos);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(b.scale);
        dummy.updateMatrix();
        baublesRef.current!.setMatrixAt(idx, dummy.matrix);
        baublesRef.current!.setColorAt(idx, b.color);
      });
      baublesRef.current.instanceMatrix.needsUpdate = true;
      if (baublesRef.current.instanceColor) baublesRef.current.instanceColor.needsUpdate = true;
    }

    if (pineconesRef.current) {
      pinecones.forEach((p, idx) => {
        dummy.position.copy(p.pos);
        dummy.rotation.set(0, idx * 0.7, 0);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        pineconesRef.current!.setMatrixAt(idx, dummy.matrix);
        pineconesRef.current!.setColorAt(idx, p.color);
      });
      pineconesRef.current.instanceMatrix.needsUpdate = true;
      if (pineconesRef.current.instanceColor) pineconesRef.current.instanceColor.needsUpdate = true;
    }

    if (iciclesRef.current) {
      icicles.forEach((ic, idx) => {
        dummy.position.copy(ic.pos);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, ic.scaleY, 1);
        dummy.updateMatrix();
        iciclesRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      iciclesRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [baubles, pinecones, icicles]);

  return (
    <group>
      {/* Signature Ruffled Red & Crisp White Ribbon Garland */}
      <mesh geometry={redRibbonGeo} castShadow>
        <meshStandardMaterial color="#CC1D32" roughness={0.58} metalness={0.08} />
      </mesh>
      <mesh geometry={whiteTrimGeo}>
        <meshStandardMaterial color="#FAF7F2" roughness={0.72} />
      </mesh>

      {/* Playful Multi-Color Felt Pom-Pom & Mirror Baubles */}
      <instancedMesh ref={baublesRef} args={[undefined, undefined, baubles.length]} castShadow>
        <sphereGeometry args={[1, 16, 16]} />
        <meshStandardMaterial roughness={0.62} metalness={0.18} />
      </instancedMesh>

      {/* Hanging Woven Cream, Crimson & Yellow Pinecone Teardrops */}
      <instancedMesh ref={pineconesRef} args={[pineconeGeo, undefined, pinecones.length]} castShadow>
        <meshStandardMaterial roughness={0.78} metalness={0.06} />
      </instancedMesh>

      {/* Delicate Hanging Blue-and-White Striped Icicle Spirals */}
      <instancedMesh ref={iciclesRef} args={[undefined, undefined, icicles.length]}>
        <cylinderGeometry args={[0.02, 0.012, 0.42, 8]} />
        <meshStandardMaterial color="#8BC2E8" emissive="#487CA8" emissiveIntensity={0.25} roughness={0.25} metalness={0.45} />
      </instancedMesh>
    </group>
  );
}

/**
 * Antique Champagne-Silver 8-Pointed Star Topper matching the reference photo.
 */
function CrimsonGoldTopperStar() {
  const starRef = useRef<THREE.Group>(null);
  const glowTex = useMemo(() => createStarGlowTexture(), []);

  const starGeometry = useMemo(() => {
    const shape = new THREE.Shape();
    const spikes = 8;
    const outerR = 0.42;
    const innerR = 0.13;

    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? (i % 4 === 0 ? outerR : outerR * 0.72) : innerR;
      const angle = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();

    const extrude = new THREE.ExtrudeGeometry(shape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.025,
      bevelSegments: 3,
    });
    extrude.center();
    return extrude;
  }, []);

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    if (starRef.current) {
      starRef.current.rotation.y += delta * 0.28;
      const pulse = 1 + Math.sin(state.clock.elapsedTime * 2.2) * 0.04;
      starRef.current.scale.setScalar(pulse);
    }
  });

  return (
    <group position={[0, 6.62, 0]}>
      <group ref={starRef}>
        <mesh geometry={starGeometry}>
          <meshStandardMaterial
            color="#E8DCC4"
            emissive="#C8B084"
            emissiveIntensity={0.95}
            metalness={0.88}
            roughness={0.18}
          />
        </mesh>
        <mesh position={[0, 0, 0.04]}>
          <octahedronGeometry args={[0.1, 0]} />
          <meshBasicMaterial color="#FFF6DC" toneMapped={false} />
        </mesh>
      </group>
      <sprite scale={[2.2, 2.2, 1]}>
        <spriteMaterial
          map={glowTex}
          color="#FFF0C8"
          transparent
          opacity={0.72}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </sprite>
      <pointLight color="#FFE4A8" intensity={3.6} distance={9} decay={2} />
    </group>
  );
}

/**
 * Pure-white scalloped petal tree skirt + metallic silver gift boxes tied with
 * magenta, crimson, lime-green & lavender satin ribbons (matching the reference photo!).
 */
function HandcraftedGiftPile() {
  const scallopedSkirtGeo = useMemo(() => {
    const shape = new THREE.Shape();
    const petals = 10;
    const baseR = 2.55;
    const steps = 160;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const r = baseR + Math.abs(Math.sin((a * petals) / 2)) * 0.42;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    const geo = new THREE.ShapeGeometry(shape, 24);
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, []);

  const silverGifts = useMemo(
    () => [
      { pos: [-1.75, 0.24, 1.25] as [number, number, number], size: [1.15, 0.42, 0.78] as [number, number, number], rot: 0.14, box: '#CFD8E2', ribbon: '#C9286A' },
      { pos: [-0.62, 0.26, 1.55] as [number, number, number], size: [0.82, 0.46, 0.72] as [number, number, number], rot: -0.28, box: '#DCE4EE', ribbon: '#C91E38' },
      { pos: [0.22, 0.18, 1.88] as [number, number, number], size: [0.76, 0.28, 0.58] as [number, number, number], rot: 0.18, box: '#D4DDE8', ribbon: '#8DC64B' },
      { pos: [0.08, 0.42, 1.38] as [number, number, number], size: [0.68, 0.28, 0.54] as [number, number, number], rot: -0.12, box: '#C5CFD9', ribbon: '#9AA8BA' },
      { pos: [1.02, 0.24, 1.48] as [number, number, number], size: [0.78, 0.42, 0.72] as [number, number, number], rot: 0.35, box: '#D8E0EA', ribbon: '#B82468' },
      { pos: [1.72, 0.2, 1.32] as [number, number, number], size: [1.02, 0.34, 0.74] as [number, number, number], rot: -0.08, box: '#E0E7F0', ribbon: '#93CC52' },
      { pos: [-1.45, 0.58, 1.15] as [number, number, number], size: [0.54, 0.28, 0.52] as [number, number, number], rot: 0.22, box: '#C8D2DC', ribbon: '#D62868' },
      { pos: [-1.1, 0.24, -1.42] as [number, number, number], size: [0.84, 0.44, 0.68] as [number, number, number], rot: 0.35, box: '#D4DDE8', ribbon: '#C91E38' },
      { pos: [1.15, 0.26, -1.35] as [number, number, number], size: [0.78, 0.48, 0.68] as [number, number, number], rot: -0.38, box: '#CFD8E2', ribbon: '#8DC64B' },
    ],
    []
  );

  return (
    <group>
      {/* Pure-White Scalloped Petal Christmas Tree Skirt */}
      <mesh geometry={scallopedSkirtGeo} position={[0, 0.09, 0]} receiveShadow>
        <meshStandardMaterial color="#F7F5F0" roughness={0.9} metalness={0.02} />
      </mesh>

      {/* Sleek Metallic Silver Gift Boxes with Vibrant Colorful Satin Ribbons */}
      {silverGifts.map((g, idx) => (
        <group key={idx} position={g.pos} rotation={[0, g.rot, 0]}>
          <RoundedBox args={g.size} radius={0.04} smoothness={3} castShadow receiveShadow>
            <meshStandardMaterial color={g.box} roughness={0.24} metalness={0.72} />
          </RoundedBox>
          <RoundedBox args={[g.size[0] + 0.025, g.size[1] + 0.025, 0.09]} radius={0.015} smoothness={2}>
            <meshStandardMaterial color={g.ribbon} roughness={0.32} metalness={0.35} />
          </RoundedBox>
          <RoundedBox args={[0.09, g.size[1] + 0.025, g.size[2] + 0.025]} radius={0.015} smoothness={2}>
            <meshStandardMaterial color={g.ribbon} roughness={0.32} metalness={0.35} />
          </RoundedBox>
          {/* Decorative Satin Flower Bow */}
          <mesh position={[-0.08, g.size[1] / 2 + 0.055, 0]} rotation={[0.2, 0, 0.45]}>
            <torusGeometry args={[0.08, 0.024, 10, 18]} />
            <meshStandardMaterial color={g.ribbon} roughness={0.3} metalness={0.35} />
          </mesh>
          <mesh position={[0.08, g.size[1] / 2 + 0.055, 0]} rotation={[-0.2, 0, -0.45]}>
            <torusGeometry args={[0.08, 0.024, 10, 18]} />
            <meshStandardMaterial color={g.ribbon} roughness={0.3} metalness={0.35} />
          </mesh>
          <mesh position={[0, g.size[1] / 2 + 0.055, 0]}>
            <sphereGeometry args={[0.045, 10, 10]} />
            <meshStandardMaterial color="#FFF6E8" roughness={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * Winter night sky gradient texture with 4-point star sparkles.
 */
function createWinterSkyTexture(): THREE.CanvasTexture {
  const width = 512;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0.0, '#071742');
    grad.addColorStop(0.28, '#0E2D73');
    grad.addColorStop(0.52, '#1A52AA');
    grad.addColorStop(0.68, '#2C7BE0');
    grad.addColorStop(1.0, '#0C255A');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    for (let i = 0; i < 65; i++) {
      const sx = seededRandom(i * 17 + 3) * width;
      const sy = seededRandom(i * 23 + 7) * (height * 0.48);
      const radius = 2 + seededRandom(i * 31) * 5.5;
      const alpha = 0.45 + seededRandom(i * 41) * 0.55;

      ctx.save();
      ctx.translate(sx, sy);
      ctx.fillStyle = `rgba(255, 252, 235, ${alpha})`;
      ctx.beginPath();
      for (let p = 0; p < 4; p++) {
        const angle = (p / 4) * Math.PI * 2;
        ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
        ctx.lineTo(
          Math.cos(angle + Math.PI / 4) * (radius * 0.22),
          Math.sin(angle + Math.PI / 4) * (radius * 0.22)
        );
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a warm golden full moon texture with soft lunar craters.
 */
function createFullMoonTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const r = size * 0.48;

    const baseGrad = ctx.createRadialGradient(cx - 18, cy - 18, 12, cx, cy, r);
    baseGrad.addColorStop(0, '#FFF8D6');
    baseGrad.addColorStop(0.65, '#FCE594');
    baseGrad.addColorStop(1, '#E8C15A');

    ctx.fillStyle = baseGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    const craters = [
      { x: 0.38, y: 0.36, cr: 26, a: 0.16 },
      { x: 0.62, y: 0.42, cr: 34, a: 0.18 },
      { x: 0.48, y: 0.62, cr: 22, a: 0.14 },
      { x: 0.66, y: 0.66, cr: 18, a: 0.12 },
      { x: 0.32, y: 0.58, cr: 15, a: 0.12 },
    ];
    for (const c of craters) {
      ctx.fillStyle = `rgba(190, 140, 45, ${c.a})`;
      ctx.beginPath();
      ctx.arc(size * c.x, size * c.y, c.cr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createMoonHaloTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255, 240, 175, 0.72)');
    grad.addColorStop(0.42, 'rgba(245, 205, 110, 0.25)');
    grad.addColorStop(1, 'rgba(38, 114, 201, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function FullMoon() {
  const moonTex = useMemo(() => createFullMoonTexture(), []);
  const haloTex = useMemo(() => createMoonHaloTexture(), []);

  return (
    <group position={[0.6, 15.8, -22.5]}>
      <mesh position={[0, 0, -0.2]}>
        <planeGeometry args={[9.2, 9.2]} />
        <meshBasicMaterial
          map={haloTex}
          transparent
          opacity={0.78}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      <mesh>
        <circleGeometry args={[2.2, 48]} />
        <meshBasicMaterial map={moonTex} toneMapped={false} />
      </mesh>
      <pointLight color="#FFE9A8" intensity={1.8} distance={42} decay={1.5} />
    </group>
  );
}

/**
 * Dramatic multi-layered Aurora Borealis curtains arching across the winter sky
 * in luminous magenta-pink, orchid-violet, and icy-cyan vertical rays (matching the painting).
 */
function NorthernLights() {
  const matRefs = useRef<Array<THREE.ShaderMaterial | null>>([]);

  const curtains = useMemo(
    () => [
      { pos: [-5, 11.2, -21] as [number, number, number], rot: [0.1, 0.28, 0.08] as [number, number, number], size: [34, 10.5] as [number, number], phase: 0.0 },
      { pos: [2, 12.6, -24] as [number, number, number], rot: [0.08, -0.1, -0.05] as [number, number, number], size: [42, 12.0] as [number, number], phase: 2.1 },
      { pos: [9, 10.8, -19] as [number, number, number], rot: [0.12, -0.42, -0.08] as [number, number, number], size: [30, 9.5] as [number, number], phase: 4.2 },
    ],
    []
  );

  const uniformsList = useMemo(
    () =>
      curtains.map((c) => ({
        uTime: { value: 0 },
        uPhase: { value: c.phase },
      })),
    [curtains]
  );

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    for (const mat of matRefs.current) {
      if (mat) mat.uniforms.uTime.value = t;
    }
  });

  return (
    <group>
      {curtains.map((c, idx) => (
        <mesh key={idx} position={c.pos} rotation={c.rot}>
          <planeGeometry args={[c.size[0], c.size[1], 56, 12]} />
          <shaderMaterial
            ref={(el) => {
              matRefs.current[idx] = el;
            }}
            uniforms={uniformsList[idx]}
            transparent
            depthWrite={false}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            vertexShader={`
              uniform float uTime;
              uniform float uPhase;
              varying vec2 vUv;
              void main() {
                vUv = uv;
                vec3 pos = position;
                float curve = sin(pos.x * 0.14 + uPhase + uTime * 0.25) * 3.2;
                float ripple = cos(pos.x * 0.28 - uTime * 0.35 + uPhase) * 1.1;
                pos.z += curve + ripple;
                pos.y += sin(pos.x * 0.1 + uPhase) * 1.4;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
              }
            `}
            fragmentShader={`
              uniform float uTime;
              uniform float uPhase;
              varying vec2 vUv;
              void main() {
                // Vertical sweeping aurora curtain rays
                float rays1 = sin(vUv.x * 32.0 + uTime * 0.55 + uPhase) * 0.5 + 0.5;
                float rays2 = sin(vUv.x * 58.0 - uTime * 0.4 + uPhase * 1.7) * 0.5 + 0.5;
                float rays = pow(rays1 * 0.65 + rays2 * 0.35, 1.35);

                float vFade = smoothstep(0.0, 0.24, vUv.y) * (1.0 - smoothstep(0.42, 1.0, vUv.y));
                float hFade = smoothstep(0.0, 0.16, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x));

                // Luminous rose-magenta, orchid-violet, and icy-cyan aurora palette
                vec3 cyan = vec3(0.32, 0.92, 0.86);
                vec3 magenta = vec3(0.95, 0.46, 0.78);
                vec3 violet = vec3(0.62, 0.34, 0.94);

                vec3 col = mix(cyan, magenta, smoothstep(0.12, 0.65, vUv.y));
                col = mix(col, violet, smoothstep(0.55, 0.95, vUv.y));
                col = mix(col, vec3(1.0, 0.78, 0.92), rays * 0.35);

                float alpha = vFade * hFade * (0.18 + rays * 0.36);
                gl_FragColor = vec4(col, alpha);
              }
            `}
          />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Seated 3D Pixar-style Santa Claus matching the reference image:
 * adorable rosy face, curled white mustache & lush beard, drooping red hat with pom-pom,
 * seated in the sleigh holding the reins with one hand and waving cheerfully with the other!
 */
function AnimatedSanta3D({ position }: { position: [number, number, number] }) {
  const waveArmRef = useRef<THREE.Group>(null);
  const reinArmRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);

  const coatGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.37, 0.02),
      new THREE.Vector2(0.39, 0.14),
      new THREE.Vector2(0.35, 0.34),
      new THREE.Vector2(0.31, 0.56),
      new THREE.Vector2(0.22, 0.7),
      new THREE.Vector2(0.14, 0.76),
    ];
    return new THREE.LatheGeometry(pts, 20);
  }, []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    // Left arm gently waving cheerfully toward the viewer
    if (waveArmRef.current) {
      waveArmRef.current.rotation.z = 2.15 + Math.sin(t * 5.6) * 0.38;
      waveArmRef.current.rotation.x = 0.25 + Math.cos(t * 5.6) * 0.12;
    }
    // Right arm holding the curved dark reins forward
    if (reinArmRef.current) {
      reinArmRef.current.rotation.x = -1.15 + Math.sin(t * 3.6) * 0.08;
      reinArmRef.current.rotation.z = -0.18;
    }
    // Warm joyful head nod
    if (headRef.current) {
      headRef.current.rotation.z = Math.sin(t * 2.8) * 0.07;
      headRef.current.rotation.y = 0.18 + Math.sin(t * 1.8) * 0.14;
    }
  });

  return (
    <group position={position} rotation={[0, Math.PI / 2, 0]}>
      {/* Seated red trousers & black boots tucked into the sleigh */}
      {[-0.14, 0.14].map((px, idx) => (
        <group key={idx} position={[px, 0.24, 0.22]}>
          <mesh rotation={[Math.PI / 2.2, 0, 0]}>
            <capsuleGeometry args={[0.11, 0.28, 8, 12]} />
            <meshStandardMaterial color="#B81426" roughness={0.6} />
          </mesh>
          <mesh position={[0, -0.06, 0.24]}>
            <sphereGeometry args={[0.105, 12, 12]} />
            <meshStandardMaterial color="#18161C" roughness={0.32} metalness={0.2} />
          </mesh>
        </group>
      ))}

      {/* Sculpted Velvet Crimson Santa Coat */}
      <mesh geometry={coatGeo} position={[0, 0.28, 0]} castShadow>
        <meshStandardMaterial color="#D41B30" roughness={0.54} metalness={0.05} />
      </mesh>
      {/* Thick Plush White Fur Coat Hem */}
      <mesh position={[0, 0.31, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.37, 0.068, 10, 22]} />
        <meshStandardMaterial color="#F9FCFF" roughness={0.88} />
      </mesh>

      {/* Thick Dark Leather Belt + Framed Gold Buckle */}
      <mesh position={[0, 0.58, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.36, 0.052, 10, 24]} />
        <meshStandardMaterial color="#241914" roughness={0.38} metalness={0.18} />
      </mesh>
      <group position={[0, 0.58, 0.39]}>
        <mesh position={[0, 0.06, 0]}>
          <boxGeometry args={[0.16, 0.032, 0.045]} />
          <meshStandardMaterial color="#F5C76B" metalness={0.92} roughness={0.18} />
        </mesh>
        <mesh position={[0, -0.06, 0]}>
          <boxGeometry args={[0.16, 0.032, 0.045]} />
          <meshStandardMaterial color="#F5C76B" metalness={0.92} roughness={0.18} />
        </mesh>
        <mesh position={[-0.068, 0, 0]}>
          <boxGeometry args={[0.032, 0.14, 0.045]} />
          <meshStandardMaterial color="#F5C76B" metalness={0.92} roughness={0.18} />
        </mesh>
        <mesh position={[0.068, 0, 0]}>
          <boxGeometry args={[0.032, 0.14, 0.045]} />
          <meshStandardMaterial color="#F5C76B" metalness={0.92} roughness={0.18} />
        </mesh>
      </group>

      {/* Right Arm Reaching Forward Holding the Reins */}
      <group ref={reinArmRef} position={[-0.32, 0.86, 0.05]}>
        <mesh position={[0, -0.18, 0]} castShadow>
          <capsuleGeometry args={[0.092, 0.25, 8, 12]} />
          <meshStandardMaterial color="#D41B30" roughness={0.54} />
        </mesh>
        <mesh position={[0, -0.34, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.094, 0.045, 8, 14]} />
          <meshStandardMaterial color="#F9FCFF" roughness={0.88} />
        </mesh>
        <mesh position={[0, -0.44, 0]}>
          <sphereGeometry args={[0.095, 14, 14]} />
          <meshStandardMaterial color="#2C1D18" roughness={0.42} />
        </mesh>
      </group>

      {/* Left Arm Raised Waving Happily */}
      <group ref={waveArmRef} position={[0.32, 0.86, 0.05]}>
        <mesh position={[0, -0.18, 0]} castShadow>
          <capsuleGeometry args={[0.092, 0.24, 8, 12]} />
          <meshStandardMaterial color="#D41B30" roughness={0.54} />
        </mesh>
        <mesh position={[0, -0.34, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.094, 0.045, 8, 14]} />
          <meshStandardMaterial color="#F9FCFF" roughness={0.88} />
        </mesh>
        <mesh position={[0, -0.44, 0]}>
          <sphereGeometry args={[0.095, 14, 14]} />
          <meshStandardMaterial color="#2C1D18" roughness={0.42} />
        </mesh>
      </group>

      {/* Adorable Pixar-Style Santa Head */}
      <group ref={headRef} position={[0, 1.15, 0.04]}>
        <mesh castShadow>
          <sphereGeometry args={[0.24, 20, 20]} />
          <meshStandardMaterial color="#FFCCB0" roughness={0.6} />
        </mesh>

        {/* Expressive Eyes with Catchlights, White Eyebrows & Rosy Cheeks */}
        {[-1, 1].map((side) => (
          <group key={side}>
            <mesh position={[side * 0.075, 0.045, 0.21]}>
              <sphereGeometry args={[0.028, 10, 10]} />
              <meshStandardMaterial color="#18141A" roughness={0.15} />
            </mesh>
            <mesh position={[side * 0.083, 0.056, 0.233]}>
              <sphereGeometry args={[0.01, 6, 6]} />
              <meshBasicMaterial color="#FFFFFF" />
            </mesh>
            <mesh position={[side * 0.078, 0.105, 0.21]} rotation={[0, 0, -side * 0.14]}>
              <capsuleGeometry args={[0.02, 0.052, 6, 8]} />
              <meshStandardMaterial color="#FFFFFF" roughness={0.85} />
            </mesh>
            <mesh position={[side * 0.13, -0.02, 0.195]}>
              <sphereGeometry args={[0.045, 10, 10]} />
              <meshStandardMaterial color="#FF8A96" roughness={0.78} />
            </mesh>
          </group>
        ))}

        {/* Cute Round Nose */}
        <mesh position={[0, 0.0, 0.245]}>
          <sphereGeometry args={[0.044, 12, 12]} />
          <meshStandardMaterial color="#F28A7A" roughness={0.55} />
        </mesh>

        {/* Full Scalloped White Beard & Curled Handlebar Mustache */}
        {[
          [0, -0.18, 0.17, 0.165],
          [-0.11, -0.14, 0.15, 0.135],
          [0.11, -0.14, 0.15, 0.135],
          [0, -0.27, 0.14, 0.13],
          [-0.16, -0.05, 0.1, 0.11],
          [0.16, -0.05, 0.1, 0.11],
        ].map(([bx, by, bz, br], idx) => (
          <mesh key={idx} position={[bx, by, bz]}>
            <sphereGeometry args={[br, 14, 14]} />
            <meshStandardMaterial color="#F9FCFF" roughness={0.88} />
          </mesh>
        ))}
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * 0.082, -0.055, 0.23]} rotation={[0, 0, side * 0.32]}>
            <capsuleGeometry args={[0.038, 0.075, 6, 10]} />
            <meshStandardMaterial color="#FFFFFF" roughness={0.85} />
          </mesh>
        ))}

        {/* Drooping Red Santa Hat with Thick White Fur Trim & Trailing Pom-Pom */}
        <mesh position={[0, 0.14, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.235, 0.072, 12, 22]} />
          <meshStandardMaterial color="#F9FCFF" roughness={0.88} />
        </mesh>
        <mesh position={[0, 0.3, -0.06]} rotation={[-0.35, 0, 0]}>
          <coneGeometry args={[0.22, 0.38, 16]} />
          <meshStandardMaterial color="#D41B30" roughness={0.54} />
        </mesh>
        <mesh position={[0, 0.28, -0.26]} rotation={[-1.35, 0, 0]}>
          <coneGeometry args={[0.115, 0.26, 14]} />
          <meshStandardMaterial color="#C8182C" roughness={0.56} />
        </mesh>
        <mesh position={[0, 0.15, -0.38]}>
          <sphereGeometry args={[0.078, 14, 14]} />
          <meshStandardMaterial color="#FFFFFF" roughness={0.88} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * High-detail 3D Pixar-style Reindeer matching the reference image:
 * lush evergreen pine wreath collar with red holly berries & crimson bow,
 * red & gold saddle harness with brass jingle bells, graceful tall antlers,
 * happy smiling face, pink-lined ears, leaping front legs & wagging tail!
 */
function AnimatedReindeer3D({ position }: { position: [number, number, number] }) {
  const headRef = useRef<THREE.Group>(null);
  const tailRef = useRef<THREE.Mesh>(null);
  const flLegRef = useRef<THREE.Group>(null);
  const frLegRef = useRef<THREE.Group>(null);
  const blLegRef = useRef<THREE.Group>(null);
  const brLegRef = useRef<THREE.Group>(null);

  const antlerMainGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(-0.04, 0.24, 0.1),
      new THREE.Vector3(0.04, 0.52, 0.2),
      new THREE.Vector3(0.16, 0.78, 0.22),
    ]);
    return new THREE.TubeGeometry(curve, 20, 0.03, 8, false);
  }, []);

  const antlerBranch1Geo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.02, 0.24, 0.1),
      new THREE.Vector3(0.14, 0.36, 0.14),
      new THREE.Vector3(0.26, 0.52, 0.12),
    ]);
    return new THREE.TubeGeometry(curve, 12, 0.022, 8, false);
  }, []);

  const antlerBranch2Geo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.04, 0.48, 0.19),
      new THREE.Vector3(-0.1, 0.62, 0.24),
      new THREE.Vector3(-0.14, 0.78, 0.26),
    ]);
    return new THREE.TubeGeometry(curve, 12, 0.02, 8, false);
  }, []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const gallop = Math.sin(t * 7.0);
    const gallopOpp = Math.sin(t * 7.0 + Math.PI);

    // Classic joyous mid-air leaping front legs & prancing back legs
    if (flLegRef.current) flLegRef.current.rotation.z = 0.58 + gallop * 0.42;
    if (frLegRef.current) frLegRef.current.rotation.z = 0.42 + gallopOpp * 0.42;
    if (blLegRef.current) blLegRef.current.rotation.z = -0.22 + gallopOpp * 0.45;
    if (brLegRef.current) brLegRef.current.rotation.z = -0.22 + gallop * 0.45;

    if (headRef.current) {
      headRef.current.rotation.z = Math.sin(t * 4.2) * 0.12;
      headRef.current.rotation.y = Math.sin(t * 2.1) * 0.16;
    }
    if (tailRef.current) {
      tailRef.current.rotation.x = Math.sin(t * 11.0) * 0.48;
    }
  });

  const furColor = '#A86135';
  const furLight = '#CC8B5E';
  const creamColor = '#F5E8D6';
  const antlerColor = '#54341E';

  return (
    <group position={position}>
      {/* Contoured Golden-Brown Body + Cream Belly & Tall Throat Blaze */}
      <mesh position={[0, 0.9, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <capsuleGeometry args={[0.29, 0.62, 10, 18]} />
        <meshStandardMaterial color={furColor} roughness={0.7} />
      </mesh>
      <mesh position={[0.31, 0.88, 0]}>
        <sphereGeometry args={[0.25, 16, 16]} />
        <meshStandardMaterial color={creamColor} roughness={0.82} />
      </mesh>
      <mesh position={[0, 0.72, 0]} scale={[1.3, 0.6, 0.82]}>
        <sphereGeometry args={[0.26, 14, 14]} />
        <meshStandardMaterial color={creamColor} roughness={0.82} />
      </mesh>

      {/* Red & Gold Trim Saddle Harness Strap with Shiny Golden Bells */}
      <mesh position={[-0.02, 0.9, 0]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[0.305, 0.048, 8, 24]} />
        <meshStandardMaterial color="#C8182C" roughness={0.45} />
      </mesh>
      {[-0.06, 0.02].map((ox, idx) => (
        <mesh key={idx} position={[ox, 0.9, 0]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.31, 0.012, 8, 24]} />
          <meshStandardMaterial color="#F5C76B" metalness={0.92} roughness={0.18} />
        </mesh>
      ))}
      {[-0.31, 0.31].map((bz, idx) => (
        <mesh key={idx} position={[-0.02, 0.92, bz]}>
          <sphereGeometry args={[0.065, 12, 12]} />
          <meshStandardMaterial color="#F5C76B" metalness={0.92} roughness={0.18} />
        </mesh>
      ))}

      {/* Lush Evergreen Pine Wreath Collar with Red Holly Berries & Crimson Bow! */}
      <group position={[0.36, 1.05, 0]} rotation={[0, 0, -0.45]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.25, 0.095, 10, 22]} />
          <meshStandardMaterial color="#15592D" roughness={0.82} />
        </mesh>
        {/* Red holly berry clusters around the wreath */}
        {[0.5, 1.7, 3.0, 4.3, 5.5].map((a, idx) => (
          <group key={idx} position={[Math.cos(a) * 0.28, 0.03, Math.sin(a) * 0.28]}>
            <mesh position={[0, 0, 0]}>
              <sphereGeometry args={[0.036, 8, 8]} />
              <meshStandardMaterial color="#E01E37" roughness={0.35} />
            </mesh>
            <mesh position={[0.035, 0.02, 0.02]}>
              <sphereGeometry args={[0.032, 8, 8]} />
              <meshStandardMaterial color="#E01E37" roughness={0.35} />
            </mesh>
          </group>
        ))}
        {/* Big Crimson Ribbon Bow at Front of Wreath */}
        <group position={[0.3, -0.02, 0]} rotation={[0, Math.PI / 2, 0]}>
          <mesh position={[-0.075, 0, 0]} rotation={[0, 0, 0.35]}>
            <torusGeometry args={[0.065, 0.024, 8, 14]} />
            <meshStandardMaterial color="#D41B30" roughness={0.42} />
          </mesh>
          <mesh position={[0.075, 0, 0]} rotation={[0, 0, -0.35]}>
            <torusGeometry args={[0.065, 0.024, 8, 14]} />
            <meshStandardMaterial color="#D41B30" roughness={0.42} />
          </mesh>
          <mesh>
            <sphereGeometry args={[0.035, 8, 8]} />
            <meshStandardMaterial color="#E01E37" roughness={0.4} />
          </mesh>
        </group>
      </group>

      {/* Wagging Tufted Tail */}
      <mesh ref={tailRef} position={[-0.5, 1.08, 0]} rotation={[0, 0, 0.55]}>
        <coneGeometry args={[0.095, 0.28, 10]} />
        <meshStandardMaterial color={furColor} roughness={0.8} />
      </mesh>

      {/* Arched Neck with White Throat Front */}
      <mesh position={[0.42, 1.24, 0]} rotation={[0, 0, -0.25]} castShadow>
        <cylinderGeometry args={[0.15, 0.21, 0.54, 14]} />
        <meshStandardMaterial color={furColor} roughness={0.7} />
      </mesh>
      <mesh position={[0.5, 1.22, 0]} rotation={[0, 0, -0.25]} scale={[0.7, 1, 0.8]}>
        <cylinderGeometry args={[0.12, 0.16, 0.46, 12]} />
        <meshStandardMaterial color={creamColor} roughness={0.82} />
      </mesh>

      {/* Expressive Smiling Reindeer Head */}
      <group ref={headRef} position={[0.52, 1.54, 0]}>
        <mesh castShadow>
          <sphereGeometry args={[0.215, 18, 18]} />
          <meshStandardMaterial color={furColor} roughness={0.7} />
        </mesh>
        {/* Snout + Smiling Open Mouth */}
        <mesh position={[0.21, -0.04, 0]} rotation={[0, 0, Math.PI / 2]}>
          <capsuleGeometry args={[0.105, 0.16, 8, 14]} />
          <meshStandardMaterial color={furLight} roughness={0.74} />
        </mesh>
        <mesh position={[0.23, -0.1, 0]} scale={[1.1, 0.65, 0.9]}>
          <sphereGeometry args={[0.088, 12, 12]} />
          <meshStandardMaterial color="#4D191E" roughness={0.6} />
        </mesh>
        {/* Glossy Dark-Brown Cute Nose */}
        <mesh position={[0.34, -0.015, 0]} scale={[1.0, 0.82, 1.15]}>
          <sphereGeometry args={[0.062, 14, 14]} />
          <meshStandardMaterial color="#3B241B" roughness={0.22} metalness={0.18} />
        </mesh>

        {/* Large Warm Expressive Eyes, Pink-Lined Ears & Tall Antlers */}
        {[-1, 1].map((side) => (
          <group key={side}>
            <mesh position={[0.12, 0.065, side * 0.15]}>
              <sphereGeometry args={[0.055, 12, 12]} />
              <meshStandardMaterial color="#FFFFFF" roughness={0.16} />
            </mesh>
            <mesh position={[0.16, 0.065, side * 0.165]}>
              <sphereGeometry args={[0.036, 10, 10]} />
              <meshStandardMaterial color="#2E180B" roughness={0.18} />
            </mesh>
            <mesh position={[0.18, 0.078, side * 0.176]}>
              <sphereGeometry args={[0.014, 8, 8]} />
              <meshBasicMaterial color="#FFFFFF" />
            </mesh>

            {/* Pink-lined Ear */}
            <group position={[-0.06, 0.14, side * 0.2]} rotation={[side * 0.55, 0, -0.38]}>
              <mesh>
                <coneGeometry args={[0.072, 0.24, 10]} />
                <meshStandardMaterial color={furColor} roughness={0.78} />
              </mesh>
              <mesh position={[0.025, 0, 0]} scale={[0.58, 0.72, 0.58]}>
                <coneGeometry args={[0.062, 0.19, 8]} />
                <meshStandardMaterial color="#F2A9A9" roughness={0.8} />
              </mesh>
            </group>

            {/* Tall Graceful Branching Antlers */}
            <group position={[0.0, 0.18, side * 0.06]} scale={[1, 1, side]}>
              <mesh geometry={antlerMainGeo}>
                <meshStandardMaterial color={antlerColor} roughness={0.65} />
              </mesh>
              <mesh geometry={antlerBranch1Geo}>
                <meshStandardMaterial color={antlerColor} roughness={0.65} />
              </mesh>
              <mesh geometry={antlerBranch2Geo}>
                <meshStandardMaterial color={antlerColor} roughness={0.65} />
              </mesh>
            </group>
          </group>
        ))}
      </group>

      {/* 4 Two-Segment Articulated Leaping Legs with Dark Hooves */}
      {[
        { ref: flLegRef, pos: [0.3, 0.72, 0.17] as [number, number, number], kneeBend: -0.95 },
        { ref: frLegRef, pos: [0.3, 0.72, -0.17] as [number, number, number], kneeBend: -0.85 },
        { ref: blLegRef, pos: [-0.32, 0.7, 0.17] as [number, number, number], kneeBend: 0.28 },
        { ref: brLegRef, pos: [-0.32, 0.7, -0.17] as [number, number, number], kneeBend: 0.28 },
      ].map((leg, idx) => (
        <group key={idx} ref={leg.ref} position={leg.pos}>
          <mesh position={[0, -0.16, 0]} castShadow>
            <capsuleGeometry args={[0.064, 0.24, 6, 10]} />
            <meshStandardMaterial color={furColor} roughness={0.72} />
          </mesh>
          <group position={[0, -0.32, 0]} rotation={[0, 0, leg.kneeBend]}>
            <mesh position={[0, -0.14, 0]}>
              <cylinderGeometry args={[0.045, 0.036, 0.28, 10]} />
              <meshStandardMaterial color={furLight} roughness={0.74} />
            </mesh>
            <mesh position={[0.015, -0.3, 0]}>
              <cylinderGeometry args={[0.042, 0.056, 0.095, 10]} />
              <meshStandardMaterial color="#1E1816" roughness={0.3} metalness={0.2} />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
}

/**
 * Full 3D Ornate Red & Gold Sleigh matching the reference image:
 * swooping evergreen pine garlands with red bows & baubles along both sides,
 * curled gold scroll runners & armrests, brown toy sack overflowing with
 * a 3D teddy bear, mini snowman & wrapped gifts, carrying AnimatedSanta3D & pulled by AnimatedReindeer3D!
 */
function OrnateSantaSleigh3D() {
  const runnerGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.38, 0.24, 0),
      new THREE.Vector3(-1.05, 0.04, 0),
      new THREE.Vector3(0.0, 0.02, 0),
      new THREE.Vector3(1.18, 0.06, 0),
      new THREE.Vector3(1.58, 0.38, 0),
      new THREE.Vector3(1.34, 0.56, 0),
    ]);
    return new THREE.TubeGeometry(curve, 36, 0.052, 10, false);
  }, []);

  const goldTrimGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.06, 0.44, 0),
      new THREE.Vector3(1.16, 0.74, 0),
      new THREE.Vector3(0.85, 0.82, 0),
      new THREE.Vector3(0.2, 0.66, 0),
      new THREE.Vector3(-0.35, 0.98, 0),
      new THREE.Vector3(-0.98, 1.28, 0),
      new THREE.Vector3(-1.26, 1.16, 0),
    ]);
    return new THREE.TubeGeometry(curve, 32, 0.04, 10, false);
  }, []);

  const sideGarlandGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.22, 1.12, 0),
      new THREE.Vector3(-0.78, 0.62, 0),
      new THREE.Vector3(-0.32, 0.86, 0),
      new THREE.Vector3(0.22, 0.36, 0),
      new THREE.Vector3(0.76, 0.62, 0),
    ]);
    return new THREE.TubeGeometry(curve, 28, 0.088, 10, false);
  }, []);

  const reinCurveGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.2, 0.92, 0),
      new THREE.Vector3(0.95, 0.78, 0),
      new THREE.Vector3(1.88, 1.04, 0),
    ]);
    return new THREE.TubeGeometry(curve, 20, 0.015, 6, false);
  }, []);

  const goldTraceGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.12, 0.74, 0),
      new THREE.Vector3(0.92, 0.56, 0),
      new THREE.Vector3(1.75, 0.92, 0),
    ]);
    return new THREE.TubeGeometry(curve, 20, 0.014, 6, false);
  }, []);

  const toySackGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.42, 0.04),
      new THREE.Vector2(0.54, 0.28),
      new THREE.Vector2(0.5, 0.56),
      new THREE.Vector2(0.38, 0.76),
      new THREE.Vector2(0.46, 0.86),
    ];
    return new THREE.LatheGeometry(pts, 20);
  }, []);

  const sleighSideGeo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-1.15, 0.28);
    shape.lineTo(1.05, 0.28);
    shape.bezierCurveTo(1.25, 0.42, 1.22, 0.72, 0.92, 0.78);
    shape.bezierCurveTo(0.45, 0.65, 0.05, 0.62, -0.35, 0.98);
    shape.bezierCurveTo(-0.75, 1.32, -1.12, 1.32, -1.24, 1.15);
    shape.bezierCurveTo(-1.28, 0.85, -1.22, 0.52, -1.15, 0.28);
    shape.closePath();

    return new THREE.ExtrudeGeometry(shape, {
      depth: 0.09,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.025,
      bevelSegments: 3,
    });
  }, []);

  return (
    <group scale={0.94}>
      {/* Sleigh Body */}
      <group position={[-0.78, 0, 0]}>
        {/* Left & Right Curved Gold Runners + Scroll Struts */}
        {[-0.58, 0.58].map((rz, idx) => (
          <group key={idx} position={[0, 0, rz]}>
            <mesh geometry={runnerGeo}>
              <meshStandardMaterial color="#F5C76B" metalness={0.92} roughness={0.16} />
            </mesh>
            {[-0.78, 0.02, 0.76].map((sx, sIdx) => (
              <mesh key={sIdx} position={[sx, 0.18, 0]}>
                <cylinderGeometry args={[0.028, 0.028, 0.28, 8]} />
                <meshStandardMaterial color="#E5AE44" metalness={0.9} roughness={0.2} />
              </mesh>
            ))}
          </group>
        ))}

        {/* Sleigh Floor, Crimson Side Panels, Gold Trim & Swooping Pine Garlands! */}
        <RoundedBox args={[2.15, 0.14, 1.16]} radius={0.04} smoothness={2} position={[-0.05, 0.34, 0]}>
          <meshStandardMaterial color="#7D1020" roughness={0.52} />
        </RoundedBox>
        {[-0.6, 0.51].map((sz, idx) => {
          const outwardZ = idx === 0 ? sz - 0.06 : sz + 0.14;
          return (
            <group key={idx}>
              <mesh geometry={sleighSideGeo} position={[0, 0, sz]}>
                <meshStandardMaterial color="#C8182C" roughness={0.38} metalness={0.2} />
              </mesh>
              <mesh geometry={goldTrimGeo} position={[0, 0, sz + 0.045]}>
                <meshStandardMaterial color="#F5C76B" metalness={0.92} roughness={0.18} />
              </mesh>
              {/* Swooping Evergreen Pine Garland along sleigh side */}
              <mesh geometry={sideGarlandGeo} position={[0, 0, outwardZ]}>
                <meshStandardMaterial color="#15592D" roughness={0.82} />
              </mesh>
              {/* Crimson Bow + Glossy Red, Gold & Emerald Baubles on the Garland */}
              <mesh position={[-0.32, 0.86, outwardZ + (idx === 0 ? -0.06 : 0.06)]}>
                <sphereGeometry args={[0.095, 10, 10]} />
                <meshStandardMaterial color="#D41B30" roughness={0.42} />
              </mesh>
              <mesh position={[-1.16, 0.88, outwardZ]}>
                <sphereGeometry args={[0.085, 12, 12]} />
                <meshStandardMaterial color="#C8182C" metalness={0.68} roughness={0.18} />
              </mesh>
              <mesh position={[0.16, 0.38, outwardZ]}>
                <sphereGeometry args={[0.078, 12, 12]} />
                <meshStandardMaterial color="#F5C76B" metalness={0.9} roughness={0.18} />
              </mesh>
              <mesh position={[0.66, 0.52, outwardZ]}>
                <sphereGeometry args={[0.09, 12, 12]} />
                <meshStandardMaterial color="#18A858" metalness={0.68} roughness={0.18} />
              </mesh>
            </group>
          );
        })}

        {/* Big Brown Toy Sack overflowing with Teddy Bear, Mini Snowman & Gifts (matching photo!) */}
        <group position={[-0.62, 0.4, 0]}>
          <mesh geometry={toySackGeo} castShadow>
            <meshStandardMaterial color="#6D4532" roughness={0.85} />
          </mesh>
          {/* Red & Emerald Wrapped Gifts bursting out of the top of the sack */}
          <group position={[-0.14, 0.96, 0.08]} rotation={[0, 0.25, 0.08]}>
            <RoundedBox args={[0.38, 0.34, 0.36]} radius={0.03} smoothness={2}>
              <meshStandardMaterial color="#D41B30" roughness={0.38} />
            </RoundedBox>
            <mesh>
              <boxGeometry args={[0.4, 0.36, 0.065]} />
              <meshStandardMaterial color="#F5C76B" metalness={0.85} roughness={0.2} />
            </mesh>
          </group>
          <group position={[0.18, 0.92, -0.06]} rotation={[0, -0.2, -0.06]}>
            <RoundedBox args={[0.36, 0.32, 0.36]} radius={0.03} smoothness={2}>
              <meshStandardMaterial color="#188C4B" roughness={0.4} />
            </RoundedBox>
            <mesh>
              <boxGeometry args={[0.38, 0.34, 0.065]} />
              <meshStandardMaterial color="#D41B30" roughness={0.35} />
            </mesh>
          </group>

          {/* Cute 3D Brown Teddy Bear peeking out of the sleigh! */}
          <group position={[0.04, 0.52, 0.38]} rotation={[0, 0.45, 0]}>
            <mesh position={[0, 0, 0]}>
              <sphereGeometry args={[0.16, 12, 12]} />
              <meshStandardMaterial color="#9E6238" roughness={0.82} />
            </mesh>
            <mesh position={[0, 0.21, 0.02]}>
              <sphereGeometry args={[0.13, 12, 12]} />
              <meshStandardMaterial color="#9E6238" roughness={0.82} />
            </mesh>
            {[-0.1, 0.1].map((ex, eIdx) => (
              <mesh key={eIdx} position={[ex, 0.31, 0.02]}>
                <sphereGeometry args={[0.048, 8, 8]} />
                <meshStandardMaterial color="#9E6238" roughness={0.82} />
              </mesh>
            ))}
            <mesh position={[0, 0.19, 0.13]}>
              <sphereGeometry args={[0.048, 8, 8]} />
              <meshStandardMaterial color="#E6C29F" roughness={0.8} />
            </mesh>
            <mesh position={[0, 0.09, 0.08]}>
              <torusGeometry args={[0.075, 0.024, 8, 12]} />
              <meshStandardMaterial color="#C8182C" roughness={0.5} />
            </mesh>
          </group>

          {/* Cute 3D Mini Snowman Plush peeking beside the Teddy Bear! */}
          <group position={[0.3, 0.48, 0.34]} rotation={[0, 0.3, 0]}>
            <mesh position={[0, 0, 0]}>
              <sphereGeometry args={[0.125, 12, 12]} />
              <meshStandardMaterial color="#F7FAFF" roughness={0.85} />
            </mesh>
            <mesh position={[0, 0.17, 0]}>
              <sphereGeometry args={[0.095, 12, 12]} />
              <meshStandardMaterial color="#FFFFFF" roughness={0.85} />
            </mesh>
            <mesh position={[0, 0.09, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.085, 0.026, 8, 12]} />
              <meshStandardMaterial color="#C8182C" roughness={0.5} />
            </mesh>
            <mesh position={[0, 0.17, 0.1]} rotation={[Math.PI / 2, 0, 0]}>
              <coneGeometry args={[0.02, 0.07, 8]} />
              <meshStandardMaterial color="#FF7A2F" />
            </mesh>
          </group>
        </group>

        {/* Seated Animated Waving Santa Claus */}
        <AnimatedSanta3D position={[0.34, 0.34, 0]} />

        {/* Dedicated Warm Key Light illuminating Santa, Toys & Reindeer */}
        <pointLight position={[1.2, 1.8, 2.0]} color="#FFE8BA" intensity={4.4} distance={9.5} decay={2} />
      </group>

      {/* Curved Dark Reins & Gleaming Golden Trace Chains connecting Sleigh to Reindeer */}
      {[-0.22, 0.22].map((rz, idx) => (
        <group key={idx}>
          <mesh geometry={reinCurveGeo} position={[0, 0, rz]}>
            <meshStandardMaterial color="#2D1D16" roughness={0.5} />
          </mesh>
          <mesh geometry={goldTraceGeo} position={[0, 0, rz * 1.45]}>
            <meshStandardMaterial color="#F5C76B" metalness={0.92} roughness={0.18} />
          </mesh>
        </group>
      ))}

      {/* High-Detail Animated Reindeer with Evergreen Holly Wreath Collar */}
      <AnimatedReindeer3D position={[1.82, 0.08, 0]} />
    </group>
  );
}

interface DroppingGiftState {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotSpeed: THREE.Vector3;
  targetY: number;
  landed: boolean;
  age: number;
}

const DROPPED_GIFT_COLORS = ['#C92A42', '#1DC4A8', '#E5B24C', '#D94B78', '#2E6BD9'];

/**
 * Full 3D Animated Santa Sleigh & Reindeer flying continuously across the sky
 * above the Christmas Tree, dropping a wrapped 3D gift onto the tree every 3 seconds!
 */
function FlyingSantaSleigh() {
  const sleighGroupRef = useRef<THREE.Group>(null);
  const trailRef = useRef<THREE.InstancedMesh>(null);
  const giftGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const dropTimerRef = useRef(2.2);
  const nextPoolIdxRef = useRef(0);
  const trailCount = 140;
  const giftPoolSize = 10;

  const giftStates = useRef<DroppingGiftState[]>(
    Array.from({ length: giftPoolSize }).map(() => ({
      active: false,
      pos: new THREE.Vector3(0, -50, 0),
      vel: new THREE.Vector3(),
      rot: new THREE.Euler(),
      rotSpeed: new THREE.Vector3(),
      targetY: 2.0,
      landed: false,
      age: 0,
    }))
  );

  const trailPoints = useMemo(() => {
    const pts: Array<{ pos: THREE.Vector3; scale: number; phase: number }> = [];
    for (let i = 0; i < trailCount; i++) {
      const t = i / (trailCount - 1);
      const x = -11.5 + t * 23.0;
      const y = 5.75 + Math.sin(t * Math.PI * 2) * 0.3;
      const spreadY = (seededRandom(i * 11) - 0.5) * 0.42;
      const spreadZ = (seededRandom(i * 17) - 0.5) * 0.35;
      pts.push({
        pos: new THREE.Vector3(x, y + spreadY, 2.5 + spreadZ),
        scale: 0.03 + seededRandom(i * 23) * 0.05,
        phase: seededRandom(i * 29) * Math.PI * 2,
      });
    }
    return pts;
  }, []);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;

    // Continuous horizontal glide passing right across the front of the Christmas Tree!
    const cycleDuration = 15;
    const progress = (t % cycleDuration) / cycleDuration;
    const sleighX = -11.5 + progress * 23.0;
    const sleighY = 5.65 + Math.sin(progress * Math.PI * 2) * 0.28;
    const sleighZ = 2.65 + Math.sin(progress * Math.PI) * 0.45;

    if (sleighGroupRef.current) {
      sleighGroupRef.current.position.set(sleighX, sleighY, sleighZ);
      sleighGroupRef.current.rotation.z = Math.cos(progress * Math.PI * 2) * 0.05;
    }

    // Drop a wrapped 3D gift onto the Christmas Tree every 3.0 seconds
    dropTimerRef.current += delta;
    if (dropTimerRef.current >= 3.0) {
      dropTimerRef.current -= 3.0;
      const idx = nextPoolIdxRef.current % giftPoolSize;
      nextPoolIdxRef.current++;

      const g = giftStates.current[idx];
      const targetAngle = Math.random() * Math.PI * 2;
      const targetY = 1.15 + Math.random() * 4.4;
      const targetR = getTreeRadiusAtY(targetY) + 0.12;
      const targetX = Math.cos(targetAngle) * targetR;
      const targetZ = Math.sin(targetAngle) * targetR;

      const startX = THREE.MathUtils.clamp(sleighX * 0.45, -3.2, 3.2);
      const startY = sleighY - 0.25;
      const startZ = THREE.MathUtils.clamp(sleighZ * 0.45, -2.0, 2.0);
      const fallTime = 1.75;

      g.active = true;
      g.landed = false;
      g.age = 0;
      g.targetY = targetY;
      g.pos.set(startX, startY, startZ);
      g.vel.set(
        (targetX - startX) / fallTime,
        ((targetY - startY + 0.5 * 3.8 * fallTime * fallTime) / fallTime) * -0.15,
        (targetZ - startZ) / fallTime
      );
      g.rot.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      g.rotSpeed.set(2.2 + Math.random() * 2, 2.5 + Math.random() * 2, 1.8 + Math.random() * 2);
    }

    // Update falling & landed gifts
    for (let i = 0; i < giftPoolSize; i++) {
      const g = giftStates.current[i];
      const obj = giftGroupRefs.current[i];
      if (!obj) continue;

      if (!g.active) {
        obj.visible = false;
        continue;
      }

      obj.visible = true;
      g.age += delta;

      if (!g.landed) {
        g.vel.y -= 3.8 * delta;
        g.pos.addScaledVector(g.vel, delta);
        g.rot.x += g.rotSpeed.x * delta;
        g.rot.y += g.rotSpeed.y * delta;
        g.rot.z += g.rotSpeed.z * delta;

        if (g.pos.y <= g.targetY) {
          g.pos.y = g.targetY;
          g.landed = true;
          g.rot.set(0, g.rot.y, 0);
        }
      }

      const lifeMax = 11.5;
      let s = 1;
      if (g.age < 0.25) s = g.age / 0.25;
      else if (g.age > lifeMax - 1.2) s = Math.max(0, (lifeMax - g.age) / 1.2);
      if (g.age >= lifeMax) {
        g.active = false;
      }

      obj.position.copy(g.pos);
      obj.rotation.copy(g.rot);
      obj.scale.setScalar(s);
    }

    const mesh = trailRef.current;
    if (mesh) {
      for (let i = 0; i < trailPoints.length; i++) {
        const pt = trailPoints[i];
        const twinkle = 0.55 + 0.45 * Math.sin(t * 3.1 + pt.phase);
        dummy.position.copy(pt.pos);
        dummy.scale.setScalar(pt.scale * twinkle);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      <instancedMesh ref={trailRef} args={[undefined, undefined, trailCount]}>
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color="#FFF4CC" toneMapped={false} />
      </instancedMesh>

      {/* Full 3D Animated Santa, Ornate Sleigh & Prancing Reindeer */}
      <group ref={sleighGroupRef} position={[0, 8.4, -1.6]}>
        <OrnateSantaSleigh3D />
      </group>

      {/* Pooled 3D Wrapped Gifts Dropped by Santa Every 3 Seconds */}
      {Array.from({ length: giftPoolSize }).map((_, idx) => {
        const boxColor = DROPPED_GIFT_COLORS[idx % DROPPED_GIFT_COLORS.length];
        return (
          <group
            key={idx}
            ref={(el) => {
              giftGroupRefs.current[idx] = el;
            }}
            visible={false}
          >
            <RoundedBox args={[0.26, 0.24, 0.26]} radius={0.03} smoothness={2} castShadow>
              <meshStandardMaterial
                color={boxColor}
                emissive={boxColor}
                emissiveIntensity={0.35}
                roughness={0.35}
                metalness={0.25}
              />
            </RoundedBox>
            <mesh>
              <boxGeometry args={[0.275, 0.255, 0.045]} />
              <meshStandardMaterial color="#FFE08A" metalness={0.85} roughness={0.2} />
            </mesh>
            <mesh>
              <boxGeometry args={[0.045, 0.255, 0.275]} />
              <meshStandardMaterial color="#FFE08A" metalness={0.85} roughness={0.2} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/**
 * Sculpted Alpine Lake Basin Terrain:
 * - Central snow-blanketed island (r < 3.5) rising gently above the lake for the Christmas Tree
 * - Depressed turquoise lake basin (3.6 < r < 8.5)
 * - Rising snowy alpine mountain slopes (r > 8.6) thickly carpeted with snow-laden spruces
 */
function getTerrainHeightAt(x: number, z: number): number {
  const dist = Math.hypot(x, z);

  // Central island plateau for the Christmas Tree & gifts
  if (dist < 3.15) {
    return 0.02 + (1 - dist / 3.15) * 0.06;
  }

  // Smooth drop from island shoreline into the lake bed
  const islandDrop = 1 - THREE.MathUtils.smoothstep(dist, 3.15, 4.1);
  // Lake basin rises smoothly back up to snowy shoreline around r = 8.4..10.2
  const shoreRise = THREE.MathUtils.smoothstep(dist, 7.6, 10.6);

  // Alpine mountain ridge rising steeply behind & flanking the lake (like the reference photo)
  const mountainSlope =
    THREE.MathUtils.smoothstep(dist, 10.2, 24.0) *
    (z < 2 ? 5.6 + Math.max(0, -z) * 0.24 : 2.6);

  const undulation =
    (Math.sin(x * 0.24 + 0.5) * Math.cos(z * 0.22 - 0.3) * 1.05 +
      Math.sin(x * 0.48 - z * 0.38) * 0.42) *
    shoreRise;

  const lakeBedY = -0.72 * (1 - islandDrop) * (1 - shoreRise);
  return lakeBedY + shoreRise * 0.42 + mountainSlope + undulation;
}

function SculptedSnowTerrain() {
  const terrainGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(56, 56, 88, 88);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    const snowPeak = new THREE.Color('#F2F8FF');
    const snowMid = new THREE.Color('#CFE4FA');
    const shoreRock = new THREE.Color('#3B4B5E');
    const lakeBedColor = new THREE.Color('#0B3C4E');
    const tmpColor = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getTerrainHeightAt(x, z);
      pos.setY(i, y);

      if (y < -0.22) {
        tmpColor.copy(lakeBedColor);
      } else if (y < -0.02) {
        tmpColor.copy(shoreRock).lerp(snowMid, (y + 0.22) / 0.2);
      } else {
        const h = THREE.MathUtils.clamp(y / 5.5, 0, 1);
        tmpColor.copy(snowMid).lerp(snowPeak, 0.35 + h * 0.65);
      }

      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }, []);

  return (
    <mesh geometry={terrainGeo} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.86} metalness={0.04} />
    </mesh>
  );
}

/**
 * Twinkling snow-crystal glints scattered across the winter ground.
 */
function SnowSurfaceSparkles() {
  const glowTex = useMemo(() => createStarGlowTexture(), []);
  const pointsRef = useRef<THREE.Points>(null);

  const geometry = useMemo(() => {
    const count = 140;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const angle = seededRandom(i * 11 + 1) * Math.PI * 2;
      const dist = 2.6 + seededRandom(i * 11 + 2) * 13.5;
      pos[i * 3] = Math.cos(angle) * dist;
      pos[i * 3 + 1] = 0.08 + seededRandom(i * 11 + 3) * 0.18;
      pos[i * 3 + 2] = Math.sin(angle) * dist;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return geo;
  }, []);

  useFrame((state) => {
    if (!pointsRef.current) return;
    const mat = pointsRef.current.material as THREE.PointsMaterial;
    mat.opacity = 0.45 + Math.sin(state.clock.elapsedTime * 2.3) * 0.22;
  });

  return (
    <points ref={pointsRef} geometry={geometry}>
      <pointsMaterial
        map={glowTex}
        size={0.22}
        sizeAttenuation
        transparent
        opacity={0.55}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        color="#E6F4FF"
        toneMapped={false}
      />
    </points>
  );
}

/**
 * Ornate Victorian shepherd's-hook street lamp (curved TubeGeometry arm + Lathe teardrop lantern).
 */
function VintageLampPost({ position, flipX = false }: { position: [number, number, number]; flipX?: boolean }) {
  const glowTex = useMemo(() => createStarGlowTexture(), []);

  const hookGeo = useMemo(() => {
    const dir = flipX ? -1 : 1;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 2.75, 0),
      new THREE.Vector3(0, 3.45, 0),
      new THREE.Vector3(dir * 0.28, 3.68, 0),
      new THREE.Vector3(dir * 0.56, 3.42, 0),
      new THREE.Vector3(dir * 0.56, 3.24, 0),
    ]);
    return new THREE.TubeGeometry(curve, 24, 0.036, 8, false);
  }, [flipX]);

  const lanternGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, -0.24),
      new THREE.Vector2(0.11, -0.16),
      new THREE.Vector2(0.18, 0.02),
      new THREE.Vector2(0.14, 0.18),
      new THREE.Vector2(0.0, 0.24),
    ];
    return new THREE.LatheGeometry(pts, 16);
  }, []);

  const lanternX = flipX ? -0.56 : 0.56;

  return (
    <group position={position}>
      {/* Tapered sculpted iron post */}
      <mesh position={[0, 0.2, 0]} castShadow>
        <cylinderGeometry args={[0.12, 0.2, 0.4, 14]} />
        <meshStandardMaterial color="#141C2B" metalness={0.85} roughness={0.3} />
      </mesh>
      <mesh position={[0, 1.55, 0]} castShadow>
        <cylinderGeometry args={[0.045, 0.08, 2.5, 14]} />
        <meshStandardMaterial color="#172030" metalness={0.85} roughness={0.3} />
      </mesh>
      {/* Curved shepherd's hook arm */}
      <mesh geometry={hookGeo} castShadow>
        <meshStandardMaterial color="#172030" metalness={0.85} roughness={0.3} />
      </mesh>
      {/* Holiday crimson ribbon bow */}
      <mesh position={[0, 2.35, 0]}>
        <torusGeometry args={[0.09, 0.024, 8, 18]} />
        <meshStandardMaterial color="#B81424" roughness={0.48} />
      </mesh>
      {/* Hanging teardrop glass lantern */}
      <mesh geometry={lanternGeo} position={[lanternX, 3.04, 0]}>
        <meshBasicMaterial color="#FFE4A3" toneMapped={false} />
      </mesh>
      <sprite position={[lanternX, 3.04, 0]} scale={[1.9, 1.9, 1]}>
        <spriteMaterial
          map={glowTex}
          color="#FFD684"
          transparent
          opacity={0.78}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </sprite>
      <pointLight position={[lanternX, 3.0, 0]} color="#FFC870" intensity={2.2} distance={8.5} decay={2} />
    </group>
  );
}

/**
 * Gentle animated wisps of warm cozy smoke curling from a cottage chimney.
 */
function ChimneySmoke({ position }: { position: [number, number, number] }) {
  const groupRef = useRef<THREE.Group>(null);
  const puffCount = 6;

  useFrame((state) => {
    const g = groupRef.current;
    if (!g) return;
    const t = state.clock.elapsedTime;
    g.children.forEach((child, idx) => {
      const cycle = (t * 0.24 + idx / puffCount) % 1;
      child.position.set(
        Math.sin(t * 0.7 + idx) * 0.22 * cycle + cycle * 0.35,
        cycle * 2.1,
        Math.cos(t * 0.5 + idx) * 0.15 * cycle
      );
      const s = 0.12 + cycle * 0.34;
      child.scale.setScalar(s);
      const mat = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
      mat.opacity = Math.sin(cycle * Math.PI) * 0.26;
    });
  });

  return (
    <group ref={groupRef} position={position}>
      {Array.from({ length: puffCount }).map((_, idx) => (
        <mesh key={idx}>
          <sphereGeometry args={[1, 10, 10]} />
          <meshBasicMaterial color="#DCEBFF" transparent opacity={0.2} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Helper to create a storybook extruded gabled roof with thick, softly rounded snow eaves.
 */
function createGabledSnowRoofGeometry(width: number, height: number, depth: number) {
  const shape = new THREE.Shape();
  const hw = width / 2;
  shape.moveTo(-hw, 0);
  shape.quadraticCurveTo(-hw * 0.5, height * 0.52, 0, height);
  shape.quadraticCurveTo(hw * 0.5, height * 0.52, hw, 0);
  shape.lineTo(hw - 0.14, -0.1);
  shape.quadraticCurveTo(0, height * 0.75, -hw + 0.14, -0.1);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.1,
    bevelSegments: 4,
  });
  geo.center();
  return geo;
}

/**
 * Procedural weathered timber log-wall texture for rustic Nordic log cabins.
 */
function createLogCabinTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#2B221D';
    ctx.fillRect(0, 0, size, size);

    const logCount = 10;
    const logH = size / logCount;
    for (let i = 0; i < logCount; i++) {
      const y = i * logH;
      const grad = ctx.createLinearGradient(0, y, 0, y + logH);
      grad.addColorStop(0.0, '#1D1714');
      grad.addColorStop(0.22, '#59483D');
      grad.addColorStop(0.5, '#6B594D');
      grad.addColorStop(0.82, '#3D3028');
      grad.addColorStop(1.0, '#1A1411');
      ctx.fillStyle = grad;
      ctx.fillRect(0, y, size, logH);

      // Subtle frosted snow chinking between timber logs
      ctx.fillStyle = 'rgba(215, 232, 248, 0.28)';
      ctx.fillRect(0, y + logH - 2, size, 1.8);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural warm multi-paned cabin window texture with dark wooden mullions.
 */
function createCabinWindowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, size * 0.72);
    grad.addColorStop(0, '#FFF8D4');
    grad.addColorStop(0.55, '#FFCF70');
    grad.addColorStop(1, '#D9852E');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Wooden window frame & 6-pane mullions
    ctx.strokeStyle = '#2D2018';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, size - 8, size - 8);
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.moveTo(0, size / 3);
    ctx.lineTo(size, size / 3);
    ctx.moveTo(0, (size * 2) / 3);
    ctx.lineTo(size, (size * 2) / 3);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Rustic Snow-Covered Nordic Log Cabin matching the user's aurora painting:
 * timber log walls, covered front porch with pillars, railings & steps,
 * thick snow-blanketed gabled roof + central dormer peak, hanging icicles,
 * warm multi-paned windows, porch lantern, and stone chimney with rising smoke.
 */
function NordicLogCabin({
  position,
  rotationY = 0,
  scale = 1,
}: {
  position: [number, number, number];
  rotationY?: number;
  scale?: number;
}) {
  const logTex = useMemo(() => createLogCabinTexture(), []);
  const winTex = useMemo(() => createCabinWindowTexture(), []);
  const mainRoofGeo = useMemo(() => createGabledSnowRoofGeometry(4.2, 1.55, 3.6), []);
  const dormerRoofGeo = useMemo(() => createGabledSnowRoofGeometry(1.55, 0.82, 1.45), []);

  const icicleXs = useMemo(() => [-1.85, -1.45, -1.05, -0.65, -0.25, 0.25, 0.65, 1.05, 1.45, 1.85], []);

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      {/* Stone foundation */}
      <RoundedBox args={[3.5, 0.36, 3.3]} radius={0.06} smoothness={2} position={[0, 0.18, 0]} receiveShadow>
        <meshStandardMaterial color="#3A4252" roughness={0.88} />
      </RoundedBox>

      {/* Main Timber Log Cabin Body */}
      <RoundedBox args={[3.35, 1.95, 2.35]} radius={0.08} smoothness={3} position={[0, 1.32, -0.35]} castShadow receiveShadow>
        <meshStandardMaterial map={logTex} roughness={0.85} />
      </RoundedBox>

      {/* Interlocking protruding corner log ends */}
      {[-1.72, 1.72].map((cx, cIdx) =>
        [0.55, 0.92, 1.29, 1.66, 2.02].map((cy, yIdx) => (
          <mesh key={`${cIdx}-${yIdx}`} position={[cx, cy, 0.8]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.09, 0.09, 0.22, 8]} />
            <meshStandardMaterial color="#4D3D33" roughness={0.88} />
          </mesh>
        ))
      )}

      {/* Thick Snow-Blanketed Gabled Main Roof overhanging the front porch */}
      <mesh geometry={mainRoofGeo} position={[0, 2.9, 0.05]} castShadow>
        <meshStandardMaterial color="#ECF5FF" roughness={0.62} />
      </mesh>

      {/* Central Gable Dormer Peak above Porch */}
      <mesh geometry={dormerRoofGeo} position={[0, 2.92, 1.22]} rotation={[0, Math.PI / 2, 0]}>
        <meshStandardMaterial color="#F2F8FF" roughness={0.6} />
      </mesh>
      {/* Glowing Attic Window inside Dormer Peak */}
      <mesh position={[0, 2.75, 1.56]}>
        <planeGeometry args={[0.42, 0.42]} />
        <meshBasicMaterial map={winTex} toneMapped={false} />
      </mesh>

      {/* Hanging Icicles along front roof eaves */}
      {icicleXs.map((ix, idx) => (
        <mesh key={idx} position={[ix, 2.05, 1.82]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.032, 0.24 + (idx % 3) * 0.08, 6]} />
          <meshStandardMaterial color="#DDF0FF" roughness={0.18} metalness={0.2} transparent opacity={0.88} />
        </mesh>
      ))}

      {/* Covered Front Timber Porch Deck, Pillars, Railings & Steps */}
      <RoundedBox args={[3.45, 0.14, 1.1]} radius={0.04} smoothness={2} position={[0, 0.36, 1.32]} receiveShadow>
        <meshStandardMaterial color="#4A3A30" roughness={0.85} />
      </RoundedBox>
      {/* 4 Timber Porch Pillars */}
      {[-1.55, -0.58, 0.58, 1.55].map((px, idx) => (
        <mesh key={idx} position={[px, 1.28, 1.72]} castShadow>
          <cylinderGeometry args={[0.065, 0.075, 1.8, 10]} />
          <meshStandardMaterial color="#46362C" roughness={0.86} />
        </mesh>
      ))}
      {/* Left & Right Porch Railings + Hanging Christmas Stockings */}
      {[-1.06, 1.06].map((rx, idx) => (
        <group key={idx}>
          <mesh position={[rx, 0.85, 1.72]}>
            <boxGeometry args={[0.98, 0.07, 0.07]} />
            <meshStandardMaterial color="#59463A" roughness={0.82} />
          </mesh>
          <ChristmasStocking3D
            position={[rx - 0.18, 0.65, 1.78]}
            rotation={[0, 0, 0.06]}
            scale={0.72}
            mainColor="#C8182C"
            accentColor="#1B5E38"
          />
          <ChristmasStocking3D
            position={[rx + 0.18, 0.65, 1.78]}
            rotation={[0, 0, -0.06]}
            scale={0.72}
            mainColor="#1B5E38"
            accentColor="#C8182C"
          />
        </group>
      ))}
      {/* Front Wooden Steps leading down to the snow */}
      {[0, 1, 2].map((step) => (
        <RoundedBox
          key={step}
          args={[1.05, 0.1, 0.26]}
          radius={0.02}
          smoothness={2}
          position={[0, 0.3 - step * 0.11, 1.9 + step * 0.22]}
        >
          <meshStandardMaterial color="#58473C" roughness={0.84} />
        </RoundedBox>
      ))}

      {/* Front Door + Two Warm Multi-Paned Glowing Windows */}
      <mesh position={[0, 1.08, 0.84]}>
        <planeGeometry args={[0.62, 1.25]} />
        <meshStandardMaterial color="#382419" roughness={0.8} />
      </mesh>
      {[-0.95, 0.95].map((wx, idx) => (
        <mesh key={idx} position={[wx, 1.24, 0.84]}>
          <planeGeometry args={[0.74, 0.68]} />
          <meshBasicMaterial map={winTex} toneMapped={false} />
        </mesh>
      ))}
      {/* Warm Porch Lantern casting golden glow on steps & snow */}
      <mesh position={[0.42, 1.48, 0.9]}>
        <sphereGeometry args={[0.075, 10, 10]} />
        <meshBasicMaterial color="#FFF0B8" toneMapped={false} />
      </mesh>
      <pointLight position={[0, 1.45, 1.6]} color="#FFBE66" intensity={2.4} distance={7.5} decay={2} />

      {/* Rustic Stone Chimney + Gentle Rising Woodsmoke */}
      <RoundedBox args={[0.48, 1.35, 0.48]} radius={0.06} smoothness={2} position={[-1.18, 3.25, -0.45]}>
        <meshStandardMaterial color="#4B5260" roughness={0.9} />
      </RoundedBox>
      <ChimneySmoke position={[-1.18, 3.98, -0.45]} />
    </group>
  );
}

/**
 * Procedural Snow-Flocked Christmas Pine texture (384x512) matching Image 1:
 * plush starburst flocked-white branch rosettes with sage-green inner needle cores
 * and deep shadowy crevices between thick powdery snow boughs.
 */
function createAlpineSpruceTexture(): THREE.CanvasTexture {
  const w = 384;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2;

    // Helper to paint a single plush flocked-snow pine finger rosette
    const drawFlockedFinger = (
      x0: number,
      y0: number,
      angle: number,
      len: number,
      thick: number
    ) => {
      const x1 = x0 + Math.cos(angle) * len;
      const y1 = y0 + Math.sin(angle) * len;

      // Deep interior shadow under branch
      ctx.strokeStyle = '#1C2C24';
      ctx.lineWidth = thick + 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x0, y0 + 3);
      ctx.lineTo(x1, y1 + 3);
      ctx.stroke();

      // Sage-green inner pine needles
      ctx.strokeStyle = '#536D59';
      ctx.lineWidth = thick;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();

      // Powdery white flocked snow coating along top & outer tip of the branch finger
      const puffs = Math.max(4, Math.floor(len / 9));
      for (let p = 0; p <= puffs; p++) {
        const pt = p / puffs;
        const px = x0 + (x1 - x0) * pt;
        const py = y0 + (y1 - y0) * pt;
        const r = thick * (0.42 + pt * 0.25);
        ctx.fillStyle = pt > 0.45 ? 'rgba(244, 248, 252, 0.96)' : 'rgba(218, 229, 236, 0.88)';
        ctx.beginPath();
        ctx.arc(px, py - 1.5, r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    // Dark central interior silhouette
    ctx.fillStyle = '#18241E';
    ctx.beginPath();
    ctx.moveTo(cx, h * 0.06);
    ctx.lineTo(cx - w * 0.34, h * 0.93);
    ctx.lineTo(cx + w * 0.34, h * 0.93);
    ctx.closePath();
    ctx.fill();

    // 26 densely layered rows of outward-radiating flocked snow-pine rosettes
    const rows = 26;
    for (let row = 0; row < rows; row++) {
      const t = row / (rows - 1);
      const y = h * (0.91 - t * 0.84);
      const halfWidth = (1 - Math.pow(t, 0.84)) * (w * 0.43) + 14;
      const clusters = Math.max(3, Math.round(9 * (1 - t * 0.65)));

      for (let c = 0; c < clusters; c++) {
        const frac = clusters === 1 ? 0.5 : c / (clusters - 1);
        const bx = cx + (frac - 0.5) * 2 * halfWidth * 0.82;
        const by = y + (seededRandom(row * 31 + c * 7) - 0.5) * 14;
        const fingerLen = (24 + (1 - t) * 28) * (0.85 + seededRandom(row * 17 + c * 11) * 0.3);
        const fingerThick = 8.5 + (1 - t) * 5.5;

        const baseAngle = (frac - 0.5) * 1.15 - Math.PI / 2;
        for (let f = -2; f <= 2; f++) {
          const fAngle = baseAngle + f * 0.42 + (seededRandom(row * 13 + c * 5 + f) - 0.5) * 0.16;
          drawFlockedFinger(bx, by, fAngle, fingerLen * (1 - Math.abs(f) * 0.12), fingerThick);
        }
      }
    }

    drawFlockedFinger(cx, h * 0.12, -Math.PI / 2, 34, 9);
    drawFlockedFinger(cx - 8, h * 0.15, -Math.PI / 2 - 0.38, 28, 8.5);
    drawFlockedFinger(cx + 8, h * 0.15, -Math.PI / 2 + 0.38, 28, 8.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural dense lush green Fraser Fir tree texture (384x512) matching Image 2
 * for the glowing green lakeside trees.
 */
function createLushGreenFirTreeTexture(): THREE.CanvasTexture {
  const w = 384;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2;

    ctx.fillStyle = '#0F3318';
    ctx.beginPath();
    ctx.moveTo(cx, h * 0.04);
    ctx.quadraticCurveTo(cx - w * 0.32, h * 0.48, cx - w * 0.44, h * 0.96);
    ctx.lineTo(cx + w * 0.44, h * 0.96);
    ctx.quadraticCurveTo(cx + w * 0.32, h * 0.48, cx, h * 0.04);
    ctx.closePath();
    ctx.fill();

    const rows = 34;
    for (let row = 0; row < rows; row++) {
      const t = row / (rows - 1);
      const y = h * (0.94 - t * 0.89);
      const halfW = (1 - Math.pow(t, 0.85)) * (w * 0.44) + 10;
      const tufts = Math.max(4, Math.round(16 * (1 - t * 0.65)));

      for (let i = 0; i < tufts; i++) {
        const frac = tufts === 1 ? 0.5 : i / (tufts - 1);
        const tx = cx + (frac - 0.5) * 2 * halfW;
        const ty = y + (seededRandom(row * 29 + i * 13) - 0.5) * 10;
        const r = 10 + (1 - t) * 7;

        ctx.fillStyle = '#113A1A';
        ctx.beginPath();
        ctx.arc(tx, ty + 4, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = i % 2 === 0 ? '#2A7231' : '#205D28';
        ctx.beginPath();
        ctx.arc(tx, ty, r * 0.9, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = t > 0.65 ? '#7EC670' : '#58A84C';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(tx, ty - 2, r * 0.55, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Dense 84-tree Feathery Snow-Laden Alpine Spruce Forest climbing the snowy mountain
 * slopes around the lake (3-plane crossed InstancedMesh — zero blocky cones, 60 FPS!).
 */
function AlpineSnowForest() {
  const spruceTex = useMemo(() => createAlpineSpruceTexture(), []);
  const meshRef = useRef<THREE.InstancedMesh>(null);

  const trees = useMemo(() => {
    const list: Array<{ x: number; y: number; z: number; h: number; w: number; rotY: number }> = [];
    const total = 84;

    for (let i = 0; i < total; i++) {
      const r1 = seededRandom(i * 23 + 1);
      const r2 = seededRandom(i * 23 + 2);
      const r3 = seededRandom(i * 23 + 3);

      const angle = (i / total) * Math.PI * 2 + (r1 - 0.5) * 0.25;
      const radius = 9.4 + r2 * 14.5;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;

      // Keep clear panoramic sightline from front camera & around cabins
      if (z > 6.8 && Math.abs(x) < 5.2) continue;
      if (Math.hypot(x + 8.8, z + 7.6) < 3.6) continue;
      if (Math.hypot(x - 8.6, z + 7.8) < 3.6) continue;

      const groundY = getTerrainHeightAt(x, z);
      const h = 4.6 + r3 * 4.4;
      const w = h * (0.44 + r1 * 0.14);
      list.push({ x, y: groundY - 0.25, z, h, w, rotY: r1 * Math.PI });
    }
    return list;
  }, []);

  const totalPlanes = trees.length * 3;

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    let idx = 0;

    for (const t of trees) {
      for (let p = 0; p < 3; p++) {
        dummy.position.set(t.x, t.y + t.h / 2, t.z);
        dummy.rotation.set(0, t.rotY + (p * Math.PI) / 3, 0);
        dummy.scale.set(t.w, t.h, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(idx++, dummy.matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [trees]);

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, totalPlanes]}>
      <planeGeometry args={[1, 1]} />
      <meshStandardMaterial
        map={spruceTex}
        alphaTest={0.32}
        side={THREE.DoubleSide}
        roughness={0.85}
        metalness={0.03}
      />
    </instancedMesh>
  );
}

/**
 * Crystal Turquoise-Sapphire Alpine Mirror Lake surrounding the central Christmas Tree island
 * with real-time reflections of the tree, snowy forest, cabins & aurora sky.
 */
function AlpineMirrorLake() {
  const islandRocks = useMemo(() => {
    const rocks: Array<{ pos: [number, number, number]; scale: [number, number, number]; rot: number }> = [];
    const count = 26;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + seededRandom(i * 11) * 0.15;
      // Leave small gap where the wooden boardwalk meets the island
      if (a > 0.25 && a < 0.65) continue;
      const r = 3.25 + seededRandom(i * 13) * 0.35;
      rocks.push({
        pos: [Math.cos(a) * r, -0.14, Math.sin(a) * r],
        scale: [0.32 + seededRandom(i * 7) * 0.34, 0.22 + seededRandom(i * 5) * 0.2, 0.3 + seededRandom(i * 3) * 0.3],
        rot: seededRandom(i * 17) * Math.PI,
      });
    }
    return rocks;
  }, []);

  return (
    <group>
      {/* Reflective Crystal Turquoise-Sapphire Alpine Water Surface */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.18, 0]}>
        <circleGeometry args={[10.8, 64]} />
        <MeshReflectorMaterial
          blur={[240, 80]}
          resolution={512}
          mixBlur={0.9}
          mixStrength={1.65}
          roughness={0.22}
          depthScale={0.4}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.4}
          color="#16697F"
          metalness={0.45}
          mirror={0.78}
        />
      </mesh>

      {/* Smooth Wet River Boulders & Snow Caps rimming the Central Island */}
      {islandRocks.map((rock, idx) => (
        <group key={idx} position={rock.pos} rotation={[0, rock.rot, 0]}>
          <mesh scale={rock.scale} receiveShadow>
            <dodecahedronGeometry args={[1, 1]} />
            <meshStandardMaterial color="#27323F" roughness={0.65} metalness={0.18} />
          </mesh>
          <mesh position={[0, rock.scale[1] * 0.55, 0]} scale={[rock.scale[0] * 0.78, rock.scale[1] * 0.45, rock.scale[2] * 0.78]}>
            <sphereGeometry args={[1, 10, 8]} />
            <meshStandardMaterial color="#EAF5FF" roughness={0.8} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * Curved Wooden Lakeside Boardwalk Bridge with timber railings & warm mini lanterns
 * connecting the right-front snowy shore across the turquoise lake to the Christmas Tree island.
 */
function LakesideBoardwalk() {
  const { planks, posts } = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(3.05, 0.04, 1.45),
      new THREE.Vector3(4.95, 0.14, 2.35),
      new THREE.Vector3(6.85, 0.16, 3.65),
      new THREE.Vector3(8.75, 0.12, 5.25),
    ]);

    const plankList: Array<{ pos: THREE.Vector3; rotY: number }> = [];
    const postList: Array<{ left: THREE.Vector3; right: THREE.Vector3; hasLantern: boolean }> = [];

    const plankCount = 26;
    for (let i = 0; i <= plankCount; i++) {
      const t = i / plankCount;
      const pt = curve.getPoint(t);
      const tangent = curve.getTangent(t);
      const rotY = Math.atan2(tangent.x, tangent.z);
      plankList.push({ pos: pt, rotY });

      if (i % 5 === 0) {
        const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
        postList.push({
          left: pt.clone().addScaledVector(normal, 0.58),
          right: pt.clone().addScaledVector(normal, -0.58),
          hasLantern: i % 10 === 0,
        });
      }
    }

    return { planks: plankList, posts: postList };
  }, []);

  return (
    <group>
      {/* Snow-dusted wooden deck planks */}
      {planks.map((p, idx) => (
        <RoundedBox
          key={idx}
          args={[1.25, 0.08, 0.24]}
          radius={0.015}
          smoothness={2}
          position={p.pos}
          rotation={[0, p.rotY, 0]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color={idx % 3 === 0 ? '#6A4E3B' : '#583E2E'} roughness={0.85} />
        </RoundedBox>
      ))}

      {/* Timber railing posts & glowing warm bridge lanterns */}
      {posts.map((pair, idx) => (
        <group key={idx}>
          {[pair.left, pair.right].map((pos, sIdx) => (
            <group key={sIdx} position={pos}>
              <mesh position={[0, 0.32, 0]} castShadow>
                <cylinderGeometry args={[0.04, 0.048, 0.92, 8]} />
                <meshStandardMaterial color="#463123" roughness={0.85} />
              </mesh>
              {pair.hasLantern && (
                <mesh position={[0, 0.82, 0]}>
                  <sphereGeometry args={[0.06, 8, 8]} />
                  <meshBasicMaterial color="#FFE294" toneMapped={false} />
                </mesh>
              )}
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}

/**
 * Cute expressive Snowman with top hat, crimson scarf, coal eyes, rosy cheeks,
 * twig arms, glowing hand lantern & gentle happy sway.
 */
function CuteSnowman({ position }: { position: [number, number, number] }) {
  const snowmanRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (snowmanRef.current) {
      snowmanRef.current.rotation.z = Math.sin(state.clock.elapsedTime * 1.4) * 0.04;
    }
  });

  return (
    <group ref={snowmanRef} position={position} rotation={[0, -0.25, 0]}>
      <mesh position={[0, 0.42, 0]} castShadow>
        <sphereGeometry args={[0.45, 20, 20]} />
        <meshStandardMaterial color="#EEF6FF" roughness={0.75} />
      </mesh>
      <mesh position={[0, 1.02, 0]} castShadow>
        <sphereGeometry args={[0.32, 20, 20]} />
        <meshStandardMaterial color="#F2F8FF" roughness={0.75} />
      </mesh>
      <mesh position={[0, 1.48, 0]} castShadow>
        <sphereGeometry args={[0.22, 20, 20]} />
        <meshStandardMaterial color="#F7FBFF" roughness={0.75} />
      </mesh>
      {[0.92, 1.06, 1.18].map((by, idx) => (
        <mesh key={idx} position={[0, by, 0.31]}>
          <sphereGeometry args={[0.032, 8, 8]} />
          <meshStandardMaterial color="#141A26" />
        </mesh>
      ))}
      {[-0.075, 0.075].map((ex, idx) => (
        <mesh key={idx} position={[ex, 1.54, 0.195]}>
          <sphereGeometry args={[0.025, 8, 8]} />
          <meshStandardMaterial color="#121824" />
        </mesh>
      ))}
      {[-0.11, 0.11].map((cx, idx) => (
        <mesh key={idx} position={[cx, 1.46, 0.19]}>
          <sphereGeometry args={[0.03, 8, 8]} />
          <meshStandardMaterial color="#FF96A4" roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[0, 1.28, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.21, 0.055, 10, 18]} />
        <meshStandardMaterial color="#C92A42" roughness={0.7} />
      </mesh>
      <mesh position={[-0.36, 1.08, 0]} rotation={[0, 0, 0.65]}>
        <cylinderGeometry args={[0.018, 0.024, 0.42, 6]} />
        <meshStandardMaterial color="#4A2E1A" roughness={0.9} />
      </mesh>
      <mesh position={[0.36, 1.1, 0.05]} rotation={[0, 0, -0.58]}>
        <cylinderGeometry args={[0.018, 0.024, 0.44, 6]} />
        <meshStandardMaterial color="#4A2E1A" roughness={0.9} />
      </mesh>
      <mesh position={[0.52, 1.08, 0.12]}>
        <sphereGeometry args={[0.068, 12, 12]} />
        <meshBasicMaterial color="#FFE294" toneMapped={false} />
      </mesh>
      <mesh position={[0, 1.68, 0]}>
        <cylinderGeometry args={[0.24, 0.24, 0.04, 18]} />
        <meshStandardMaterial color="#121A2B" roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.84, 0]}>
        <cylinderGeometry args={[0.15, 0.16, 0.3, 18]} />
        <meshStandardMaterial color="#121A2B" roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.48, 0.24]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.04, 0.18, 10]} />
        <meshStandardMaterial color="#FF7A2F" roughness={0.5} />
      </mesh>
    </group>
  );
}

/**
 * Sweeping Vietnamese-Christmas-festival overhead fairy-light canopy + colorful
 * glowing hanging stars draped across the lake and boardwalk (reflecting in the water!).
 */
function FestiveLightCanopy() {
  const bulbsRef = useRef<THREE.InstancedMesh>(null);
  const starsGroupRef = useRef<THREE.Group>(null);
  const glowTex = useMemo(() => createStarGlowTexture(), []);

  // 8 dramatic catenary strands spanning between cabins, shores, boardwalk & tree crown
  const { bulbs, hangingStars } = useMemo(() => {
    const strands: Array<{ start: THREE.Vector3; end: THREE.Vector3; sag: number; count: number }> = [
      { start: new THREE.Vector3(-8.8, 4.6, -7.2), end: new THREE.Vector3(0, 6.45, 0), sag: 1.4, count: 28 },
      { start: new THREE.Vector3(8.6, 4.6, -7.4), end: new THREE.Vector3(0, 6.45, 0), sag: 1.4, count: 28 },
      { start: new THREE.Vector3(-8.8, 4.4, -7.2), end: new THREE.Vector3(8.6, 4.4, -7.4), sag: 1.8, count: 40 },
      { start: new THREE.Vector3(-8.6, 4.2, -5.8), end: new THREE.Vector3(-4.2, 4.5, 4.8), sag: 1.5, count: 30 },
      { start: new THREE.Vector3(8.4, 4.2, -5.8), end: new THREE.Vector3(8.2, 4.3, 5.2), sag: 1.5, count: 30 },
      { start: new THREE.Vector3(-4.2, 4.5, 4.8), end: new THREE.Vector3(8.2, 4.3, 5.2), sag: 1.5, count: 34 },
      { start: new THREE.Vector3(0, 6.45, 0), end: new THREE.Vector3(8.2, 4.3, 5.2), sag: 1.35, count: 26 },
      { start: new THREE.Vector3(0, 6.45, 0), end: new THREE.Vector3(-4.2, 4.5, 4.8), sag: 1.35, count: 26 },
    ];

    const bulbList: Array<{ pos: THREE.Vector3; color: THREE.Color; phase: number }> = [];
    const starList: Array<{ pos: THREE.Vector3; color: string; scale: number; phase: number }> = [];

    const warmGold = new THREE.Color('#FFD27A');
    const warmAmber = new THREE.Color('#FF9F45');
    const crispWhite = new THREE.Color('#FFF6DC');
    const starColors = ['#3BF5A2', '#5AA8FF', '#FF4D6D', '#C678FF', '#FFE07A'];

    strands.forEach((s, sIdx) => {
      for (let i = 0; i < s.count; i++) {
        const t = i / (s.count - 1);
        const p = new THREE.Vector3().lerpVectors(s.start, s.end, t);
        p.y -= Math.sin(t * Math.PI) * s.sag;

        const c = i % 5 === 0 ? crispWhite : i % 3 === 0 ? warmAmber : warmGold;
        bulbList.push({
          pos: p,
          color: c.clone(),
          phase: sIdx * 1.1 + i * 0.35,
        });

        // Hang vibrant glowing festival stars along the strands
        if (i > 3 && i < s.count - 3 && i % 9 === 0) {
          starList.push({
            pos: new THREE.Vector3(p.x, p.y - 0.34, p.z),
            color: starColors[(sIdx + i) % starColors.length],
            scale: 0.24 + ((sIdx + i) % 3) * 0.05,
            phase: sIdx * 0.8 + i * 0.5,
          });
        }
      }
    });

    return { bulbs: bulbList, hangingStars: starList };
  }, []);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const mesh = bulbsRef.current;
    if (mesh) {
      for (let i = 0; i < bulbs.length; i++) {
        const b = bulbs[i];
        const wave = 0.5 + 0.5 * Math.sin(t * 2.8 + b.phase);
        dummy.position.copy(b.pos);
        dummy.scale.setScalar(0.042 + wave * 0.02);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);

        tmpColor.copy(b.color).multiplyScalar(1.2 + wave * 1.3);
        mesh.setColorAt(i, tmpColor);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }

    if (starsGroupRef.current) {
      starsGroupRef.current.children.forEach((child, idx) => {
        const st = hangingStars[idx];
        if (!st) return;
        child.rotation.y = t * 0.85 + st.phase;
      });
    }
  });

  return (
    <group>
      {/* Sweeping Golden Canopy Fairy Lights */}
      <instancedMesh ref={bulbsRef} args={[undefined, undefined, bulbs.length]}>
        <sphereGeometry args={[1, 8, 8]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>

      {/* Colorful Glowing Hanging Festival Stars */}
      <group ref={starsGroupRef}>
        {hangingStars.map((st, idx) => (
          <group key={idx} position={st.pos}>
            <mesh>
              <octahedronGeometry args={[st.scale * 0.55, 0]} />
              <meshBasicMaterial color={st.color} toneMapped={false} />
            </mesh>
            <sprite scale={[st.scale * 5.2, st.scale * 5.2, 1]}>
              <spriteMaterial
                map={glowTex}
                color={st.color}
                transparent
                opacity={0.85}
                depthWrite={false}
                blending={THREE.AdditiveBlending}
                toneMapped={false}
              />
            </sprite>
          </group>
        ))}
      </group>
    </group>
  );
}

/**
 * Row of dazzling emerald-and-white LED-wrapped Christmas trees lining the lakeside
 * boardwalk & cabins (inspired by the glowing green festival trees in the reference photo).
 */
function GlowingLakesideTrees() {
  const ledsRef = useRef<THREE.InstancedMesh>(null);
  const firTex = useMemo(() => createLushGreenFirTreeTexture(), []);

  const treeSpecs = useMemo(
    () => [
      { pos: [6.4, 0.08, 4.9] as [number, number, number], h: 3.3, r: 1.2 },
      { pos: [8.4, 0.14, 3.6] as [number, number, number], h: 2.95, r: 1.1 },
      { pos: [9.8, 0.25, 1.8] as [number, number, number], h: 2.65, r: 1.02 },
      { pos: [-5.6, 0.22, 4.6] as [number, number, number], h: 3.15, r: 1.16 },
      { pos: [-7.4, 0.42, -4.6] as [number, number, number], h: 3.0, r: 1.12 },
      { pos: [7.2, 0.42, -4.8] as [number, number, number], h: 2.95, r: 1.1 },
    ],
    []
  );

  const ledData = useMemo(() => {
    const list: Array<{ pos: THREE.Vector3; color: THREE.Color; phase: number }> = [];
    const emerald = new THREE.Color('#2FF596');
    const brightMint = new THREE.Color('#7BFFBE');
    const snowWhite = new THREE.Color('#F2FFF8');

    treeSpecs.forEach((tree, tIdx) => {
      const bulbsPerTree = 96;
      for (let i = 0; i < bulbsPerTree; i++) {
        const t = i / (bulbsPerTree - 1);
        const y = tree.pos[1] + 0.22 + t * (tree.h - 0.25);
        const radius = (1 - t * 0.9) * tree.r + 0.05;
        const theta = t * Math.PI * 2 * 8.2 + tIdx * 1.4;

        const c = i % 4 === 0 ? snowWhite : i % 2 === 0 ? brightMint : emerald;
        list.push({
          pos: new THREE.Vector3(
            tree.pos[0] + Math.cos(theta) * radius,
            y,
            tree.pos[2] + Math.sin(theta) * radius
          ),
          color: c.clone(),
          phase: tIdx * 1.3 + i * 0.28,
        });
      }
    });
    return list;
  }, [treeSpecs]);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);

  useFrame((state) => {
    const mesh = ledsRef.current;
    if (!mesh) return;
    const t = state.clock.elapsedTime;
    for (let i = 0; i < ledData.length; i++) {
      const b = ledData[i];
      const twinkle = 0.55 + 0.45 * Math.sin(t * 3.2 + b.phase);
      dummy.position.copy(b.pos);
      dummy.scale.setScalar(0.038 + twinkle * 0.022);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      tmpColor.copy(b.color).multiplyScalar(1.1 + twinkle * 1.4);
      mesh.setColorAt(i, tmpColor);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <group>
      {/* Lush dense green Fraser Fir trees (matching Image 2) + glowing apex stars */}
      {treeSpecs.map((tree, idx) => (
        <group key={idx} position={tree.pos}>
          {[0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4].map((rotY, pIdx) => (
            <mesh key={pIdx} position={[0, tree.h * 0.52, 0]} rotation={[0, rotY, 0]}>
              <planeGeometry args={[tree.r * 2.25, tree.h * 1.06]} />
              <meshStandardMaterial
                map={firTex}
                alphaTest={0.32}
                side={THREE.DoubleSide}
                roughness={0.82}
              />
            </mesh>
          ))}
          <mesh position={[0, tree.h + 0.14, 0]}>
            <octahedronGeometry args={[0.15, 0]} />
            <meshBasicMaterial color="#E6FFF4" toneMapped={false} />
          </mesh>
        </group>
      ))}

      {/* 576 Sparkling Emerald & White LED Bulbs */}
      <instancedMesh ref={ledsRef} args={[undefined, undefined, ledData.length]}>
        <sphereGeometry args={[1, 8, 8]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

/**
 * Warm glowing wish-lanterns gently bobbing on the turquoise mirror lake.
 */
function FloatingLakeLanterns() {
  const groupRef = useRef<THREE.Group>(null);
  const lanterns = useMemo(
    () => [
      { pos: [-4.6, -0.14, 2.2] as [number, number, number], phase: 0.4 },
      { pos: [-5.8, -0.14, -1.5] as [number, number, number], phase: 1.8 },
      { pos: [-2.4, -0.14, 5.2] as [number, number, number], phase: 3.1 },
      { pos: [1.8, -0.14, 5.6] as [number, number, number], phase: 4.5 },
      { pos: [5.4, -0.14, -1.8] as [number, number, number], phase: 5.2 },
      { pos: [0.4, -0.14, -5.8] as [number, number, number], phase: 2.4 },
    ],
    []
  );

  useFrame((state) => {
    const g = groupRef.current;
    if (!g) return;
    const t = state.clock.elapsedTime;
    g.children.forEach((child, idx) => {
      const l = lanterns[idx];
      if (!l) return;
      child.position.y = l.pos[1] + Math.sin(t * 1.4 + l.phase) * 0.035;
      child.rotation.y = t * 0.2 + l.phase;
    });
  });

  return (
    <group ref={groupRef}>
      {lanterns.map((l, idx) => (
        <group key={idx} position={l.pos}>
          {/* Wooden lotus base */}
          <mesh position={[0, 0.02, 0]}>
            <cylinderGeometry args={[0.18, 0.14, 0.04, 12]} />
            <meshStandardMaterial color="#5A3A24" roughness={0.7} />
          </mesh>
          {/* Warm glowing paper lantern */}
          <mesh position={[0, 0.16, 0]}>
            <cylinderGeometry args={[0.12, 0.13, 0.24, 10]} />
            <meshBasicMaterial color="#FFE196" toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * Full Aurora Winter Village Backdrop: sweeping pink-violet northern lights,
 * festive overhead light canopy & hanging stars, glowing emerald LED trees,
 * cozy Nordic log cabins, crystal mirror lake, boardwalk & 84-tree alpine forest.
 */
function SnowVillageBackdrop() {
  const skyTexture = useMemo(() => createWinterSkyTexture(), []);

  return (
    <group>
      <mesh>
        <sphereGeometry args={[48, 32, 24]} />
        <meshBasicMaterial map={skyTexture} side={THREE.BackSide} fog={false} />
      </mesh>

      <NorthernLights />
      <FullMoon />
      <FlyingSantaSleigh />

      {/* Sweeping Festive Overhead Fairy-Light Canopy & Colorful Hanging Stars */}
      <FestiveLightCanopy />

      {/* Continuous sculpted alpine lake basin & snowy mountain slopes */}
      <SculptedSnowTerrain />

      {/* Crystal Turquoise Mirror Lake surrounding the central Christmas Tree island */}
      <AlpineMirrorLake />

      {/* Warm Glowing Floating Wish-Lanterns on the Lake */}
      <FloatingLakeLanterns />

      {/* Curved Wooden Lakeside Boardwalk Bridge connecting shore to island */}
      <LakesideBoardwalk />

      {/* Dazzling Emerald-Sparkle LED Christmas Trees lining the lakeside */}
      <GlowingLakesideTrees />

      <SnowSurfaceSparkles />

      {/* Two curved Victorian Christmas street lamps on the central island edge */}
      <VintageLampPost position={[-2.75, 0.04, 1.35]} />
      <VintageLampPost position={[2.65, 0.04, -1.55]} flipX />

      {/* Cozy Nordic Log Cabins perched along the snowy lakeside banks */}
      <NordicLogCabin position={[-8.8, 0.65, -7.6]} rotationY={0.52} scale={1.06} />
      <NordicLogCabin position={[8.6, 0.68, -7.8]} rotationY={-0.48} scale={0.96} />

      {/* Expressive Snowman on the Island Shore */}
      <CuteSnowman position={[-2.15, 0.04, -1.95]} />

      {/* Dense 84-Tree Feathery Snow-Laden Alpine Spruce Forest */}
      <AlpineSnowForest />
    </group>
  );
}

/**
 * Subtle floating warm-gold visitor orbs orbiting the tree perimeter.
 */
function OnlineVisitorOrbs({ count }: { count: number }) {
  const groupRef = useRef<THREE.Group>(null);
  const orbCount = Math.max(1, Math.min(18, count));

  const orbs = useMemo(
    () =>
      Array.from({ length: orbCount }).map((_, idx) => ({
        radius: 3.1 + (idx % 3) * 0.55,
        speed: 0.14 + (idx % 4) * 0.04,
        phase: (idx / orbCount) * Math.PI * 2,
        yBase: 1.4 + (idx % 5) * 0.85,
      })),
    [orbCount]
  );

  useFrame((state) => {
    const g = groupRef.current;
    if (!g) return;
    const t = state.clock.elapsedTime;
    g.children.forEach((child, idx) => {
      const o = orbs[idx];
      if (!o) return;
      const a = o.phase + t * o.speed;
      child.position.set(
        Math.cos(a) * o.radius,
        o.yBase + Math.sin(t * 1.1 + o.phase) * 0.25,
        Math.sin(a) * o.radius * 0.82
      );
    });
  });

  return (
    <group ref={groupRef}>
      {orbs.map((_, idx) => (
        <mesh key={idx}>
          <sphereGeometry args={[0.045, 8, 8]} />
          <meshBasicMaterial color="#FFE5A3" transparent opacity={0.78} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Radial golden stardust burst played when a user hangs a new ornament.
 */
function StardustBurst({ position }: { position: [number, number, number] }) {
  const pointsRef = useRef<THREE.Points>(null);
  const ageRef = useRef(0);
  const particleCount = 72;

  const { geometry, velocities } = useMemo(() => {
    const pos = new Float32Array(particleCount * 3);
    const vel = new Float32Array(particleCount * 3);

    for (let i = 0; i < particleCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 0.8 + Math.random() * 1.9;
      vel[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
      vel[i * 3 + 1] = Math.cos(phi) * speed + 0.4;
      vel[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return { geometry: geo, velocities: vel };
  }, []);

  useFrame((_, rawDelta) => {
    const pts = pointsRef.current;
    if (!pts) return;

    const delta = Math.min(rawDelta, 0.05);
    ageRef.current += delta;

    const duration = 2.1;
    const progress = Math.min(1, ageRef.current / duration);
    const posAttr = pts.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;

    for (let i = 0; i < particleCount; i++) {
      const i3 = i * 3;
      arr[i3] += velocities[i3] * delta * (1 - progress * 0.6);
      arr[i3 + 1] += (velocities[i3 + 1] - 1.3 * ageRef.current) * delta;
      arr[i3 + 2] += velocities[i3 + 2] * delta * (1 - progress * 0.6);
    }

    posAttr.needsUpdate = true;
    const mat = pts.material as THREE.PointsMaterial;
    mat.opacity = Math.max(0, 1 - progress * progress);
  });

  return (
    <points ref={pointsRef} position={position} geometry={geometry}>
      <pointsMaterial
        color="#FFE08A"
        size={0.14}
        transparent
        opacity={1}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </points>
  );
}

/**
 * Distinct 3D geometry for each of the 6 interactive user ornament types.
 */
function OrnamentVisual({
  type,
  colorHex,
  hovered,
}: {
  type: OrnamentType;
  colorHex: string;
  hovered: boolean;
}) {
  const emissiveBoost = hovered ? 1.55 : 0.48;

  switch (type) {
    case 'gold_bauble':
      return (
        <group>
          <mesh castShadow>
            <sphereGeometry args={[0.145, 20, 20]} />
            <meshStandardMaterial
              color={colorHex || '#F5C76B'}
              emissive="#E5A93B"
              emissiveIntensity={emissiveBoost}
              metalness={0.88}
              roughness={0.14}
            />
          </mesh>
          <mesh position={[0, 0.15, 0]}>
            <cylinderGeometry args={[0.032, 0.04, 0.05, 12]} />
            <meshStandardMaterial color="#FFE08A" metalness={0.9} roughness={0.2} />
          </mesh>
        </group>
      );

    case 'crimson_bauble':
      return (
        <group>
          <mesh castShadow>
            <sphereGeometry args={[0.148, 20, 20]} />
            <meshStandardMaterial
              color={colorHex || '#C92A42'}
              emissive="#9E1B32"
              emissiveIntensity={hovered ? 1.45 : 0.52}
              metalness={0.62}
              roughness={0.18}
            />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.145, 0.015, 10, 24]} />
            <meshStandardMaterial color="#F5C76B" metalness={0.9} roughness={0.2} />
          </mesh>
          <mesh position={[0, 0.155, 0]}>
            <cylinderGeometry args={[0.032, 0.04, 0.05, 12]} />
            <meshStandardMaterial color="#F5C76B" metalness={0.9} roughness={0.2} />
          </mesh>
        </group>
      );

    case 'crystal_snowflake':
      return (
        <group>
          {[0, Math.PI / 3, (2 * Math.PI) / 3].map((angle, idx) => (
            <mesh key={idx} rotation={[0, 0, angle]}>
              <capsuleGeometry args={[0.018, 0.25, 4, 8]} />
              <meshStandardMaterial
                color="#E8F4FF"
                emissive="#A6D4FF"
                emissiveIntensity={hovered ? 1.85 : 1.0}
                metalness={0.35}
                roughness={0.1}
                toneMapped={false}
              />
            </mesh>
          ))}
          <mesh>
            <octahedronGeometry args={[0.08, 0]} />
            <meshStandardMaterial
              color="#FFFFFF"
              emissive="#CFE8FF"
              emissiveIntensity={hovered ? 2.0 : 1.1}
              toneMapped={false}
            />
          </mesh>
        </group>
      );

    case 'silver_bell':
      return (
        <group>
          <mesh position={[0, 0.01, 0]}>
            <cylinderGeometry args={[0.052, 0.13, 0.2, 20]} />
            <meshStandardMaterial
              color={colorHex || '#D6DEE8'}
              emissive="#B8C8DC"
              emissiveIntensity={hovered ? 1.2 : 0.35}
              metalness={0.92}
              roughness={0.14}
            />
          </mesh>
          <mesh position={[0, -0.1, 0]}>
            <sphereGeometry args={[0.038, 12, 12]} />
            <meshStandardMaterial color="#F5C76B" metalness={0.9} roughness={0.2} />
          </mesh>
          <mesh position={[0, 0.12, 0]}>
            <torusGeometry args={[0.032, 0.01, 8, 14]} />
            <meshStandardMaterial color="#F5C76B" metalness={0.9} roughness={0.2} />
          </mesh>
        </group>
      );

    case 'mini_star':
      return (
        <group>
          <mesh>
            <octahedronGeometry args={[0.15, 0]} />
            <meshStandardMaterial
              color="#FFE08A"
              emissive="#F5C76B"
              emissiveIntensity={hovered ? 2.1 : 1.25}
              metalness={0.75}
              roughness={0.18}
              toneMapped={false}
            />
          </mesh>
          <mesh rotation={[0, Math.PI / 4, Math.PI / 4]}>
            <octahedronGeometry args={[0.12, 0]} />
            <meshStandardMaterial
              color="#FFF4CC"
              emissive="#F5C76B"
              emissiveIntensity={hovered ? 1.8 : 0.9}
              metalness={0.7}
              roughness={0.2}
              toneMapped={false}
            />
          </mesh>
        </group>
      );

    case 'candy_cane':
      return (
        <CandyCane3D
          position={[-0.06, -0.02, 0]}
          rotation={[0, 0, hovered ? 0.18 : 0.08]}
          scale={0.55}
          withBow
        />
      );

    case 'christmas_stocking':
      return (
        <ChristmasStocking3D
          position={[-0.03, -0.02, 0]}
          rotation={[0, 0, hovered ? -0.1 : 0.06]}
          scale={0.62}
          mainColor={colorHex || '#C8182C'}
          accentColor="#1B5E38"
        />
      );

    case 'ribbon_card':
    default:
      return (
        <group>
          <RoundedBox args={[0.2, 0.24, 0.03]} radius={0.015} smoothness={2}>
            <meshStandardMaterial
              color="#F9F1E2"
              emissive="#F5C76B"
              emissiveIntensity={hovered ? 0.7 : 0.22}
              roughness={0.45}
            />
          </RoundedBox>
          <mesh position={[0, -0.02, 0.022]}>
            <cylinderGeometry args={[0.044, 0.044, 0.015, 16]} />
            <meshStandardMaterial
              color="#C92A42"
              emissive="#9E1B32"
              emissiveIntensity={hovered ? 1.2 : 0.45}
              roughness={0.3}
            />
          </mesh>
          <mesh position={[0, 0.14, 0]}>
            <torusGeometry args={[0.038, 0.01, 8, 16]} />
            <meshStandardMaterial color="#F5C76B" metalness={0.85} roughness={0.22} />
          </mesh>
        </group>
      );
  }
}

function InteractiveOrnament({
  ornament,
  onSelect,
}: {
  ornament: OrnamentRecord;
  onSelect: (o: OrnamentRecord) => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);

  const outwardAngle = useMemo(
    () => Math.atan2(ornament.pos_x, ornament.pos_z),
    [ornament.pos_x, ornament.pos_z]
  );

  const pushedPosition = useMemo<[number, number, number]>(() => {
    const r = Math.hypot(ornament.pos_x, ornament.pos_z);
    if (r < 0.001) return [ornament.pos_x, ornament.pos_y, ornament.pos_z];
    const scale = (r + 0.14) / r;
    return [ornament.pos_x * scale, ornament.pos_y, ornament.pos_z * scale];
  }, [ornament.pos_x, ornament.pos_y, ornament.pos_z]);

  useEffect(() => {
    if (hovered) {
      document.body.style.cursor = 'pointer';
    }
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  useFrame((state, rawDelta) => {
    const g = groupRef.current;
    if (!g) return;

    const delta = Math.min(rawDelta, 0.05);
    const targetScale = hovered ? 1.4 : 1.0;
    const nextScale = THREE.MathUtils.lerp(g.scale.x, targetScale, 1 - Math.exp(-10 * delta));
    g.scale.setScalar(nextScale);

    const phase = ornament.pos_x * 2.1 + ornament.pos_y * 1.4;
    g.rotation.z = Math.sin(state.clock.elapsedTime * 1.35 + phase) * 0.055;
  });

  return (
    <group
      ref={groupRef}
      position={pushedPosition}
      rotation={[0, outwardAngle, 0]}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        setHovered(false);
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(ornament);
      }}
    >
      <OrnamentVisual
        type={ornament.ornament_type}
        colorHex={ornament.color_hex}
        hovered={hovered}
      />

      {/* Always-visible glowing sender name tag directly on the Christmas Tree */}
      <Html
        position={[0, hovered ? 0.34 : 0.26, 0]}
        center
        distanceFactor={10}
        style={{ pointerEvents: 'none' }}
      >
        <div
          className={`whitespace-nowrap rounded-full border transition-all duration-200 ${
            hovered
              ? 'glass-panel border-[#F5C76B]/70 px-3 py-1.5 text-center shadow-lg'
              : 'border-[#F5C76B]/45 bg-[#050914]/75 px-2.5 py-0.5 text-center shadow-[0_0_12px_rgba(245,199,107,0.35)] backdrop-blur-sm'
          }`}
        >
          <p className="text-[11px] font-semibold tracking-wide text-[#FFE49B]">
            ✦ {ornament.sender_name}
          </p>
          {hovered && (
            <p className="text-[9px] text-[#A8B6CC]">Nhấn để đọc thiệp</p>
          )}
        </div>
      </Html>
    </group>
  );
}

export function TreeScene({
  ornaments,
  onlineCount = 6,
  onSelectOrnament,
  onTreeBranchClick,
  celebrationBurst,
}: TreeSceneProps) {
  const handleFoliageDoubleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (!onTreeBranchClick) return;
    const pt = e.point;
    const projected = projectPointToTreeSurface([pt.x, pt.y, pt.z]);
    onTreeBranchClick(projected);
  };

  return (
    <group position={[0, -2.55, 0]}>
      {/* Moonlit Winter Night + Warm Tree Radiance Lighting */}
      <ambientLight intensity={0.48} color="#96C2F5" />
      <hemisphereLight args={['#6EB5FF', '#142C52', 0.72]} />
      <directionalLight position={[0.5, 12, -10]} intensity={1.15} color="#DCEBFF" />
      <directionalLight
        position={[4.5, 8.5, 7.5]}
        intensity={1.08}
        color="#FFE2B8"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />
      <pointLight position={[0, 3.2, 0.3]} intensity={3.8} color="#FFBE5C" distance={10} decay={2} />
      <pointLight position={[0, 1.2, 2.2]} intensity={1.9} color="#FFD28A" distance={8} decay={2} />

      {/* Organic Moonlit Snowy Village Backdrop */}
      <SnowVillageBackdrop />

      {/* Natural Tapered Tree Trunk */}
      <mesh position={[0, 0.55, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.26, 0.4, 1.15, 16]} />
        <meshStandardMaterial color="#382012" roughness={0.92} metalness={0.04} />
      </mesh>

      {/* Organic Feathery Drooping Pine Tree */}
      <OrganicFeatheryTree onDoubleClick={handleFoliageDoubleClick} />

      {/* Dense 320 Warm Incandescent Fairy Lights + Bokeh Starlight Halo */}
      <DenseWarmFairyLights />
      <TreeBokehGlow />

      {/* Flowing Satin-Gold Ribbon & Glossy Baubles */}
      <ClassicTreeDecor />

      {/* Festive Plush Christmas Stockings & Peppermint Candy Canes */}
      <FestiveStockingsAndCandyCanes />

      {/* Crimson-Red & Gold Topper Star */}
      <CrimsonGoldTopperStar />

      {/* Handcrafted Beveled Gifts, Hatboxes & Velvet Santa Sack */}
      <HandcraftedGiftPile />

      {/* Gentle Ambient Golden Fireflies */}
      <Sparkles
        count={75}
        scale={[6.8, 6.8, 6.8]}
        position={[0, 3.6, 0]}
        size={2.1}
        speed={0.32}
        opacity={0.55}
        color="#FFE29A"
      />

      {/* Live Online Visitor Spirit Orbs */}
      <OnlineVisitorOrbs count={onlineCount} />

      {/* Interactive Community Ornaments */}
      {ornaments.map((ornament) => (
        <InteractiveOrnament
          key={ornament.id}
          ornament={ornament}
          onSelect={onSelectOrnament}
        />
      ))}

      {/* Celebration Stardust Burst */}
      {celebrationBurst && (
        <StardustBurst
          key={celebrationBurst.key}
          position={celebrationBurst.position}
        />
      )}
    </group>
  );
}
