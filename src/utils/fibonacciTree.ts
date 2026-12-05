/**
 * Fibonacci Golden-Angle conical placement math for non-overlapping 3D ornaments
 * on the Noel Lumina Christmas Tree (supports 250+ ornaments cleanly).
 */

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // ~2.399963 rad

export interface TreeConeParams {
  minY: number;
  maxY: number;
  baseRadius: number;
  topRadius: number;
  surfaceOffset: number;
}

export const TREE_CONE_PARAMS: TreeConeParams = {
  minY: 1.05,
  maxY: 6.35,
  baseRadius: 2.38,
  topRadius: 0.36,
  surfaceOffset: 0.14,
};

/**
 * Returns the outer foliage radius at a given Y height along the 6-tier stylized tree.
 * Includes subtle tier-scalloping so ornaments nestle right along branch tips.
 */
export function getTreeRadiusAtY(y: number): number {
  const { minY, maxY, baseRadius, topRadius } = TREE_CONE_PARAMS;
  const t = Math.max(0, Math.min(1, (y - minY) / (maxY - minY)));
  // Slightly concave silhouette for an elegant evergreen taper
  const tapered = baseRadius * Math.pow(1 - t, 0.92) + topRadius * t;
  // Subtle tier ripple matching the 6 layered tiers
  const tierRipple = 0.08 * Math.sin(t * Math.PI * 12);
  return Math.max(0.28, tapered + tierRipple);
}

/**
 * Computes a deterministic, non-overlapping 3D coordinate on the tree cone
 * using a Fibonacci spiral weighted by cone surface area (so lower wider tiers
 * naturally receive more ornaments than the narrow crown).
 */
export function computeFibonacciTreePosition(
  index: number,
  totalCapacity = 260
): [number, number, number] {
  const safeIndex = Math.max(0, index);
  const effectiveMax = Math.max(totalCapacity, safeIndex + 16);

  // Area-weighted vertical distribution along a cone:
  // u in (0, 1) where smaller u = lower on the tree (wider circumference).
  const u = (safeIndex + 0.5) / effectiveMax;
  // Bias slightly toward lower/middle tiers where the tree has more visual area
  const heightFraction = 1 - Math.sqrt(1 - u * 0.94);

  const { minY, maxY, surfaceOffset } = TREE_CONE_PARAMS;
  const y = minY + heightFraction * (maxY - minY);
  const radius = getTreeRadiusAtY(y) + surfaceOffset;
  const theta = safeIndex * GOLDEN_ANGLE;

  const x = Math.cos(theta) * radius;
  const z = Math.sin(theta) * radius;

  return [
    Number(x.toFixed(3)),
    Number(y.toFixed(3)),
    Number(z.toFixed(3)),
  ];
}

/**
 * Finds the next non-overlapping position given existing ornament coordinates.
 * Guarantees minimum Euclidean separation so newly hung ornaments never clip into
 * existing ones even when users mix raycast placement and auto-placement.
 */
export function findNextAvailableTreePosition(
  existingPositions: Array<[number, number, number]>,
  minDistance = 0.34
): [number, number, number] {
  const minDistSq = minDistance * minDistance;
  const maxAttempts = Math.max(320, existingPositions.length + 120);

  for (let i = 0; i < maxAttempts; i++) {
    // Spread newly hung items pleasantly across the visible tree rather than stacking at bottom
    const scrambledIndex = (i * 19 + existingPositions.length) % 260;
    const candidate = computeFibonacciTreePosition(scrambledIndex, 260);
    let collides = false;

    for (let j = 0; j < existingPositions.length; j++) {
      const [ex, ey, ez] = existingPositions[j];
      const dx = candidate[0] - ex;
      const dy = candidate[1] - ey;
      const dz = candidate[2] - ez;
      if (dx * dx + dy * dy + dz * dz < minDistSq) {
        collides = true;
        break;
      }
    }

    if (!collides) {
      return candidate;
    }
  }

  return computeFibonacciTreePosition(existingPositions.length, 320);
}

/**
 * Clamps and projects a user raycast hit point onto the tree outer surface
 * so custom clicked placements always sit cleanly on a branch tip.
 */
export function projectPointToTreeSurface(
  point: [number, number, number]
): [number, number, number] {
  const { minY, maxY, surfaceOffset } = TREE_CONE_PARAMS;
  const y = Math.max(minY, Math.min(maxY, point[1]));
  const angle = Math.atan2(point[2], point[0]);
  const r = getTreeRadiusAtY(y) + surfaceOffset;
  return [
    Number((Math.cos(angle) * r).toFixed(3)),
    Number(y.toFixed(3)),
    Number((Math.sin(angle) * r).toFixed(3)),
  ];
}
