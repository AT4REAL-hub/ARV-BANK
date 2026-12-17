export type DeformPinnedEdge = 'left' | 'right' | 'top' | 'bottom' | null;

export interface ArivaDeformInput {
  /** Normal pressure INTO wall: -1..0 pressing LEFT edge, 0..+1 pressing RIGHT edge */
  pressX: number;
  /** Normal pressure INTO wall: -1..0 pressing TOP edge, 0..+1 pressing BOTTOM edge */
  pressY: number;
  /** Directed suction peel pull AWAY from pinned edge (-48..+48; positive = pulling RIGHT) */
  peelX: number;
  /** Directed suction peel pull AWAY from pinned edge (-48..+48; positive = pulling DOWN) */
  peelY: number;
  /** 0..1 progressive compression during stationary long-press squeeze */
  squeeze: number;
  /** Symmetric rubber compression/expansion along X axis (centered in place) */
  wobbleX: number;
  /** Vertical rubber bounce/squash along Y axis (centered in place) */
  wobbleY: number;
  /** Mass-based follow-through lag offset from rapid movement */
  lagX: number;
  lagY: number;
  /** Subtle high-tension micro-jitter when near suction peel release */
  jitterX: number;
  jitterY: number;
  /** Active screen edge Ariva is suction-stuck against */
  pinnedEdge: DeformPinnedEdge;
}

export interface ArivaDeformGeometry {
  bodyPath: string;
  bottomSheenPath: string;
  crownTransform: string;
  knotTransform: string;
  stringTransform: string;
  faceTransform: string;
  leftHand: { cx: number; cy: number };
  rightHand: { cx: number; cy: number };
}

function clampVal(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function computeArivaSvgGeometry(d: ArivaDeformInput): ArivaDeformGeometry {
  const pLeft = clampVal(-d.pressX, 0, 1);
  const pRight = clampVal(d.pressX, 0, 1);
  const pTop = clampVal(-d.pressY, 0, 1);
  const pBottom = clampVal(d.pressY, 0, 1);

  const peelRight = Math.max(0, d.peelX);
  const peelLeft = Math.max(0, -d.peelX);
  const peelDown = Math.max(0, d.peelY);
  const peelUp = Math.max(0, -d.peelY);

  // Stationary squeeze flattens top-to-bottom and widens cheeks cutely
  const sqX = d.squeeze * 11.5;
  const sqY = d.squeeze * 8.5;

  // Base cardinal anchor coordinates inside 100x116 viewBox
  let leftX = 13 - sqX + d.wobbleX + d.jitterX;
  let rightX = 87 + sqX - d.wobbleX + d.jitterX;
  let topY = 14 + sqY + d.wobbleY + d.jitterY;
  let bottomY = 83 - sqY * 0.65 - d.wobbleY * 0.65 + d.jitterY;

  let leftCurveFactor = 1;
  let rightCurveFactor = 1;
  let topCurveFactor = 1;
  let bottomCurveFactor = 1;

  // Primary suction-adhesion wall contact + wall normal compression + directed peel stretch
  if (d.pinnedEdge === 'left') {
    leftX = 2.5 - pLeft * 1.0 + Math.min(3.8, peelRight * 0.08) + d.jitterX;
    rightX = 78 - pLeft * 20.5 + peelRight * 0.44 - d.wobbleX + d.jitterX;
    topY = 10.5 - pLeft * 5.2 + Math.min(7, peelRight * 0.14) + d.wobbleY + d.jitterY;
    bottomY = 86.5 + pLeft * 5.2 - Math.min(7, peelRight * 0.14) - d.wobbleY * 0.65 + d.jitterY;
    leftCurveFactor = Math.max(0.11, 0.24 - pLeft * 0.12 + Math.min(0.24, peelRight * 0.005));
  } else if (d.pinnedEdge === 'right') {
    rightX = 97.5 + pRight * 1.0 - Math.min(3.8, peelLeft * 0.08) + d.jitterX;
    leftX = 22 + pRight * 20.5 - peelLeft * 0.44 + d.wobbleX + d.jitterX;
    topY = 10.5 - pRight * 5.2 + Math.min(7, peelLeft * 0.14) + d.wobbleY + d.jitterY;
    bottomY = 86.5 + pRight * 5.2 - Math.min(7, peelLeft * 0.14) - d.wobbleY * 0.65 + d.jitterY;
    rightCurveFactor = Math.max(0.11, 0.24 - pRight * 0.12 + Math.min(0.24, peelLeft * 0.005));
  } else if (d.pinnedEdge === 'top') {
    topY = 3.0 - pTop * 1.0 + Math.min(3.8, peelDown * 0.08) + d.jitterY;
    bottomY = 74 - pTop * 18.5 + peelDown * 0.44 - d.wobbleY * 0.65 + d.jitterY;
    leftX = 7 - pTop * 4.5 + Math.min(7, peelDown * 0.14) + d.wobbleX + d.jitterX;
    rightX = 93 + pTop * 4.5 - Math.min(7, peelDown * 0.14) - d.wobbleX + d.jitterX;
    topCurveFactor = Math.max(0.11, 0.25 - pTop * 0.12 + Math.min(0.24, peelDown * 0.005));
  } else if (d.pinnedEdge === 'bottom') {
    bottomY = 90.5 + pBottom * 1.0 - Math.min(3.8, peelUp * 0.08) + d.jitterY;
    topY = 22 + pBottom * 18.5 - peelUp * 0.44 + d.wobbleY + d.jitterY;
    leftX = 7 - pBottom * 4.5 + Math.min(7, peelUp * 0.14) + d.wobbleX + d.jitterX;
    rightX = 93 + pBottom * 4.5 - Math.min(7, peelUp * 0.14) - d.wobbleX + d.jitterX;
    bottomCurveFactor = Math.max(0.11, 0.24 - pBottom * 0.12 + Math.min(0.24, peelUp * 0.005));
  }

  // Secondary simultaneous corner pressure (if pressed into two edges at a corner!)
  if (d.pinnedEdge !== 'left' && pLeft > 0) {
    leftX = Math.max(1.5, leftX - 4 * pLeft);
    rightX -= pLeft * 14;
    leftCurveFactor = Math.min(leftCurveFactor, 0.35);
  }
  if (d.pinnedEdge !== 'right' && pRight > 0) {
    rightX = Math.min(98.5, rightX + 4 * pRight);
    leftX += pRight * 14;
    rightCurveFactor = Math.min(rightCurveFactor, 0.35);
  }
  if (d.pinnedEdge !== 'top' && pTop > 0) {
    topY = Math.max(2.0, topY - 4 * pTop);
    bottomY -= pTop * 13;
    topCurveFactor = Math.min(topCurveFactor, 0.35);
  }
  if (d.pinnedEdge !== 'bottom' && pBottom > 0) {
    bottomY = Math.min(91.5, bottomY + 4 * pBottom);
    topY += pBottom * 13;
    bottomCurveFactor = Math.min(bottomCurveFactor, 0.35);
  }

  // Safe geometric volume floor (prevents inversion or collapse under extreme force)
  if (rightX - leftX < 42) {
    if (d.pinnedEdge === 'left') {
      rightX = leftX + 42;
    } else if (d.pinnedEdge === 'right') {
      leftX = rightX - 42;
    } else {
      const mid = (leftX + rightX) / 2;
      leftX = mid - 21;
      rightX = mid + 21;
    }
  }
  if (bottomY - topY < 40) {
    if (d.pinnedEdge === 'top') {
      bottomY = topY + 40;
    } else if (d.pinnedEdge === 'bottom') {
      topY = bottomY - 40;
    } else {
      const mid = (topY + bottomY) / 2;
      topY = mid - 20;
      bottomY = mid + 20;
    }
  }

  const midX = (leftX + rightX) / 2 + d.lagX * 0.22;
  const midY = (topY + bottomY) / 2 + d.lagY * 0.22;
  const rx = (rightX - leftX) / 2;
  const ry = (bottomY - topY) / 2;

  const kxTop = rx * 0.6 * topCurveFactor;
  const kxBottom = rx * 0.54 * bottomCurveFactor;
  const kyRightTop = ry * 0.52 * rightCurveFactor;
  const kyRightBottom = ry * 0.58 * rightCurveFactor;
  const kyLeftTop = ry * 0.52 * leftCurveFactor;
  const kyLeftBottom = ry * 0.58 * leftCurveFactor;

  const waistY = topY + (bottomY - topY) * 0.54;

  const bodyPath = [
    `M ${midX.toFixed(1)} ${topY.toFixed(1)}`,
    `C ${(midX + kxTop).toFixed(1)} ${topY.toFixed(1)} ${rightX.toFixed(1)} ${(waistY - kyRightTop).toFixed(1)} ${rightX.toFixed(1)} ${waistY.toFixed(1)}`,
    `C ${rightX.toFixed(1)} ${(waistY + kyRightBottom).toFixed(1)} ${(midX + kxBottom).toFixed(1)} ${bottomY.toFixed(1)} ${midX.toFixed(1)} ${bottomY.toFixed(1)}`,
    `C ${(midX - kxBottom).toFixed(1)} ${bottomY.toFixed(1)} ${leftX.toFixed(1)} ${(waistY + kyLeftBottom).toFixed(1)} ${leftX.toFixed(1)} ${waistY.toFixed(1)}`,
    `C ${leftX.toFixed(1)} ${(waistY - kyLeftTop).toFixed(1)} ${(midX - kxTop).toFixed(1)} ${topY.toFixed(1)} ${midX.toFixed(1)} ${topY.toFixed(1)} Z`,
  ].join(' ');

  const sheenLeft = midX - rx * 0.58;
  const sheenRight = midX + rx * 0.58;
  const sheenBaseY = bottomY - ry * 0.34;
  const bottomSheenPath = `M ${sheenLeft.toFixed(1)} ${sheenBaseY.toFixed(1)} Q ${midX.toFixed(1)} ${(bottomY - 2).toFixed(1)} ${sheenRight.toFixed(1)} ${sheenBaseY.toFixed(1)}`;

  const pinTilt =
    d.pinnedEdge === 'left'
      ? -7 + peelRight * 0.14 - pLeft * 4
      : d.pinnedEdge === 'right'
      ? 7 - peelLeft * 0.14 + pRight * 4
      : 0;

  const crownX = midX + 1 + d.lagX * 0.42 + d.peelX * 0.1;
  const crownY = topY - 3 + d.lagY * 0.3;
  const crownTilt = -7 + d.lagX * 0.65 + pinTilt * 0.6;
  const crownTransform = `translate(${crownX.toFixed(1)}, ${crownY.toFixed(1)}) rotate(${crownTilt.toFixed(1)})`;

  const knotDx = midX - 50 + d.lagX * 0.35;
  const knotDy = bottomY - 83 + d.lagY * 0.35;
  const knotTransform = `translate(${knotDx.toFixed(1)}, ${knotDy.toFixed(1)})`;

  const stringDx = knotDx + d.lagX * 0.55;
  const stringDy = knotDy + d.lagY * 0.45;
  const stringPinBend = d.pinnedEdge === 'bottom' ? 28 : pinTilt * 0.9;
  const stringTilt = Math.max(-32, Math.min(32, d.lagX * 1.3 - d.peelX * 0.22 + stringPinBend));
  const stringTransform = `translate(${stringDx.toFixed(1)}, ${stringDy.toFixed(1)}) rotate(${stringTilt.toFixed(1)} 50 90)`;

  // Face leans INTO wall when compressed and TOWARD pull when peeling
  const faceDx = midX - 50 - d.lagX * 0.18 + d.pressX * 3.5 + d.peelX * 0.1;
  const faceDy = midY - 48.5 - d.lagY * 0.18 + d.pressY * 3.5 + d.peelY * 0.1;
  const faceTilt = pinTilt * 0.45;
  const faceTransform = `translate(${faceDx.toFixed(1)}, ${faceDy.toFixed(1)}) rotate(${faceTilt.toFixed(1)} 50 50)`;

  return {
    bodyPath,
    bottomSheenPath,
    crownTransform,
    knotTransform,
    stringTransform,
    faceTransform,
    leftHand: {
      cx: d.pinnedEdge === 'left' ? leftX + 4.5 : leftX - 2.5 + d.lagX * 0.42,
      cy: waistY + 4 + d.lagY * 0.35,
    },
    rightHand: {
      cx: d.pinnedEdge === 'right' ? rightX - 4.5 : rightX + 2.5 + d.lagX * 0.42,
      cy: waistY + 4 + d.lagY * 0.35,
    },
  };
}
