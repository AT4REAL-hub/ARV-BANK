import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Heart, Sparkles } from 'lucide-react';
import { useAppPreferences } from '../contexts/AppPreferencesContext';
import { jellyVoice } from '../audio/jellyVoice';
import {
  ARIVA_STATE_BEHAVIORS,
  CONTEXT_GUIDES,
  EDGE_PIN_REACTIONS,
  FROZEN_NOTICE_LINE,
  IGNORE_AND_ATTENTION_LINES,
  MULTI_TAP_ESCALATION,
  RANDOM_CHATTER_LINES,
  SHAKE_DIZZY_REACTIONS,
  SNAPBACK_REACTIONS,
  SQUEEZE_REACTIONS,
  STRETCH_TENSION_REACTIONS,
  TIME_AND_SESSION_LINES,
  TOUCH_REACTIONS,
  UI_EVENT_REACTIONS,
  WALL_BOUNCE_REACTIONS,
  WELCOME_LINES,
  pickFreshLine,
  type ArivaSessionMemory,
  type ArivaState,
  type AssistantContextView,
  type AssistantLine,
  type JellyExpression,
  type PinnedEdge,
} from '../data/jelly-assistant';
import { computeArivaSvgGeometry, type ArivaDeformInput } from '../utils/arivaDeformation';

export interface ArivaUiSignal {
  type: 'kingdom-switch' | 'quick-search-open' | 'laws-open' | 'notice-success' | 'notice-warning';
  nonce: number;
}

interface JellyAssistantProps {
  currentView: 'landing' | 'visitor-guilds' | 'visitor-bank' | 'guild-store' | 'admin';
  activeGuildId?: string | null;
  selectedKingdom?: string;
  uiSignal?: ArivaUiSignal | null;
  isAuthenticated: boolean;
  adminRole: 'global' | 'kingdom' | 'subadmin' | null;
  isFrozen: boolean;
  isGlobalAdmin: boolean;
  hasOpenModal: boolean;
}

function getBounds(vw: number, vh: number, size: number) {
  const isMobile = vw < 768;
  const minX = 0;
  const maxX = Math.max(minX, vw - size);
  const minY = 4;
  const bottomReserve = isMobile ? 64 : 4;
  const maxY = Math.max(minY, vh - size - bottomReserve);
  return { minX, maxX, minY, maxY };
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function computeWallPressure(rawOver: number): number {
  const abs = Math.abs(rawOver);
  if (abs <= 0.5) return 0;
  // Smooth asymptotic compliance 0..+-1 into the wall without ever inverting or overflowing
  return Math.sign(rawOver) * (1 - Math.exp(-abs / 46));
}

function detectEdge(
  x: number,
  y: number,
  bounds: { minX: number; maxX: number; minY: number; maxY: number },
  threshold = 18,
): PinnedEdge | null {
  const dLeft = x - bounds.minX;
  const dRight = bounds.maxX - x;
  const dTop = y - bounds.minY;
  const dBottom = bounds.maxY - y;
  const minDist = Math.min(dLeft, dRight, dTop, dBottom);
  if (minDist > threshold) return null;
  if (minDist === dLeft) return 'left';
  if (minDist === dRight) return 'right';
  if (minDist === dTop) return 'top';
  return 'bottom';
}

function createInitialMemory(): ArivaSessionMemory {
  const now = Date.now();
  return {
    sessionStartedAt: now,
    tapCount: 0,
    rapidTapStreak: 0,
    squeezeCount: 0,
    shakeCount: 0,
    throwCount: 0,
    stretchCount: 0,
    wallHitCount: 0,
    lastInteractionType: 'none',
    lastInteractionAt: now,
    lastState: 'idle',
    recentLineIds: [],
    witnessedEvents: [],
    navigationCount: 0,
    hasRemarkedLateNight: false,
    hasRemarkedLongSession: false,
  };
}

function findFreeWanderSpot(
  currentX: number,
  currentY: number,
  bounds: { minX: number; maxX: number; minY: number; maxY: number },
  mascotSize: number,
): { x: number; y: number } {
  const obstacles: Array<{ left: number; right: number; top: number; bottom: number }> = [];
  if (typeof document !== 'undefined') {
    const els = document.querySelectorAll('main button, main input, main a, header');
    const maxSample = Math.min(els.length, 24);
    for (let i = 0; i < maxSample; i++) {
      const r = els[i].getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        obstacles.push({
          left: r.left - 8,
          right: r.right + 8,
          top: r.top - 8,
          bottom: r.bottom + 8,
        });
      }
    }
  }

  for (let attempt = 0; attempt < 8; attempt++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 55 + Math.random() * 140;
    const cx = clamp(currentX + Math.cos(angle) * dist, bounds.minX + 20, bounds.maxX - 20);
    const cy = clamp(currentY + Math.sin(angle) * dist, bounds.minY + 20, bounds.maxY - 20);
    const overlaps = obstacles.some(
      (ob) =>
        cx < ob.right &&
        cx + mascotSize > ob.left &&
        cy < ob.bottom &&
        cy + mascotSize > ob.top,
    );
    if (!overlaps) return { x: cx, y: cy };
  }

  // Fallback safe corner offset well clear of edge capture zones
  return {
    x: clamp(currentX + (currentX > bounds.maxX * 0.5 ? -60 : 60), bounds.minX + 20, bounds.maxX - 20),
    y: clamp(currentY + (currentY > bounds.maxY * 0.5 ? -50 : 50), bounds.minY + 20, bounds.maxY - 20),
  };
}

export function JellyAssistant({
  currentView,
  activeGuildId = null,
  selectedKingdom,
  uiSignal = null,
  isAuthenticated,
  adminRole,
  isFrozen,
  isGlobalAdmin,
  hasOpenModal,
}: JellyAssistantProps) {
  const { language, dir, theme } = useAppPreferences();
  const isAr = language === 'ar';

  const [isPageVisible, setIsPageVisible] = useState<boolean>(() =>
    typeof document !== 'undefined' ? !document.hidden : true,
  );
  const [domDialogOpen, setDomDialogOpen] = useState<boolean>(false);

  const [viewport, setViewport] = useState(() => ({
    vw: typeof window !== 'undefined' ? window.innerWidth : 1280,
    vh: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  const mascotSize = viewport.vw < 640 ? 64 : 78;
  const isObstructedByModal = hasOpenModal || domDialogOpen;

  // Full 20-state machine + idle facial choreography + speech + lip-sync states
  const [arivaState, setArivaState] = useState<ArivaState>('idle');
  const [idleMoodFace, setIdleMoodFace] = useState<JellyExpression | null>(null);
  const [currentLine, setCurrentLine] = useState<AssistantLine | null>(null);
  const [isBubbleOpen, setIsBubbleOpen] = useState<boolean>(false);
  const [mouthOpenBeat, setMouthOpenBeat] = useState<boolean>(false);
  const [hopKey, setHopKey] = useState<number>(0);
  const [impactPulse, setImpactPulse] = useState<{ axis: 'x' | 'y'; nonce: number } | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [pinnedEdge, setPinnedEdge] = useState<PinnedEdge | null>(null);
  const [bubblePlacement, setBubblePlacement] = useState<{
    offsetX: number;
    width: number;
    vertical: 'top' | 'bottom';
  }>({
    offsetX: 0,
    width: 280,
    vertical: 'bottom',
  });

  const activeBehavior = ARIVA_STATE_BEHAVIORS[arivaState];
  const expression: JellyExpression =
    arivaState === 'idle' && idleMoodFace !== null ? idleMoodFace : activeBehavior.expression;

  // Pure in-memory session data (ZERO localStorage / sessionStorage / DB calls)
  const sessionMemRef = useRef<ArivaSessionMemory>(createInitialMemory());
  const arivaStateRef = useRef<ArivaState>('idle');
  arivaStateRef.current = arivaState;

  // DOM transform & 60fps deformation SVG refs (zero React re-renders during drag/stretch/bounce)
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bodyPathRef = useRef<SVGPathElement | null>(null);
  const bottomSheenRef = useRef<SVGPathElement | null>(null);
  const crownGroupRef = useRef<SVGGElement | null>(null);
  const knotGroupRef = useRef<SVGGElement | null>(null);
  const stringGroupRef = useRef<SVGGElement | null>(null);
  const faceGroupRef = useRef<SVGGElement | null>(null);
  const pupilsRef = useRef<SVGGElement | null>(null);
  const leftHandCircleRef = useRef<SVGCircleElement | null>(null);
  const leftHandSpecRef = useRef<SVGCircleElement | null>(null);
  const rightHandCircleRef = useRef<SVGCircleElement | null>(null);
  const rightHandSpecRef = useRef<SVGCircleElement | null>(null);

  const svgWrapRef = useRef<HTMLDivElement | null>(null);
  const impactAnimRef = useRef<HTMLDivElement | null>(null);
  const lastPinShiftRef = useRef<string>('0,0');
  const posRef = useRef<{ x: number; y: number }>({ x: 20, y: 20 });
  const velRef = useRef<{ vx: number; vy: number }>({ vx: 0, vy: 0 });
  const deformRef = useRef<ArivaDeformInput>({
    pressX: 0,
    pressY: 0,
    peelX: 0,
    peelY: 0,
    squeeze: 0,
    wobbleX: 0,
    wobbleY: 0,
    lagX: 0,
    lagY: 0,
    jitterX: 0,
    jitterY: 0,
    pinnedEdge: null,
  });
  const springVelRef = useRef<{
    pressX: number;
    pressY: number;
    peelX: number;
    peelY: number;
    wobbleX: number;
    wobbleY: number;
    squeeze: number;
  }>({
    pressX: 0,
    pressY: 0,
    peelX: 0,
    peelY: 0,
    wobbleX: 0,
    wobbleY: 0,
    squeeze: 0,
  });

  const rafPhysicsRef = useRef<number | null>(null);
  const rafDeformSpringRef = useRef<number | null>(null);
  const rafSqueezeHoldRef = useRef<number | null>(null);
  const lookRafRef = useRef<number | null>(null);

  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    pressedAt: number;
    startX: number;
    startY: number;
    offsetX: number;
    offsetY: number;
    movedDistance: number;
    lastX: number;
    lastY: number;
    lastTime: number;
    vx: number;
    vy: number;
    isSqueezing: boolean;
    stretchedAnnounced: boolean;
    squeezedAnnounced: boolean;
    dizzyAnnounced: boolean;
  }>({
    active: false,
    pointerId: null,
    pressedAt: 0,
    startX: 0,
    startY: 0,
    offsetX: 0,
    offsetY: 0,
    movedDistance: 0,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
    vx: 0,
    vy: 0,
    isSqueezing: false,
    stretchedAnnounced: false,
    squeezedAnnounced: false,
    dizzyAnnounced: false,
  });

  const tapHistoryRef = useRef<number[]>([]);
  const shakeFlipsRef = useRef<{ ts: number; vx: number; vy: number }[]>([]);
  const beatTimersRef = useRef<number[]>([]);
  const stateResetTimerRef = useRef<number | null>(null);
  const impactPulseTimerRef = useRef<number | null>(null);
  const followUpTimerRef = useRef<number | null>(null);
  const autoHideBubbleTimerRef = useRef<number | null>(null);
  const wallCooldownRef = useRef<number>(0);
  const edgeReactionCooldownRef = useRef<number>(0);
  const cursorReactCooldownRef = useRef<number>(0);
  const wanderTargetRef = useRef<{ x: number; y: number } | null>(null);
  const edgeHoldRef = useRef<{
    edge: PinnedEdge | null;
    enteredAt: number;
    reactedEdge: PinnedEdge | null;
    captureBias: number;
  }>({
    edge: null,
    enteredAt: 0,
    reactedEdge: null,
    captureBias: 0,
  });
  const pendingSoundMoodRef = useRef<ReturnType<typeof jellyVoice.playMood> | null>(null);
  const queuedSoundMoodRef = useRef<keyof typeof ARIVA_STATE_BEHAVIORS | null>(null);
  const deferredUiSignalRef = useRef<ArivaUiSignal | null>(null);

  const resolvedContext = useMemo<AssistantContextView>(() => {
    if (currentView === 'admin') {
      if (isFrozen && isGlobalAdmin) return 'admin-freeze-recovery';
      if (isAuthenticated) {
        if (adminRole === 'global') return 'admin-global';
        if (adminRole === 'kingdom') return 'admin-kingdom';
        if (adminRole === 'subadmin') return 'admin-subadmin';
      }
      return 'landing';
    }
    return currentView;
  }, [currentView, isAuthenticated, adminRole, isFrozen, isGlobalAdmin]);

  const applyDeformationToDom = useCallback(() => {
    if (containerRef.current) {
      const { x, y } = posRef.current;
      containerRef.current.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
    }

    const d = deformRef.current;
    if (svgWrapRef.current) {
      const onLeft = d.pinnedEdge === 'left' || d.pressX < -0.05;
      const onRight = d.pinnedEdge === 'right' || d.pressX > 0.05;
      const onTop = d.pinnedEdge === 'top' || d.pressY < -0.05;
      const onBottom = d.pinnedEdge === 'bottom' || d.pressY > 0.05;
      const sx = onLeft ? -7 : onRight ? 7 : 0;
      const sy = onTop ? -6 : onBottom ? (typeof window !== 'undefined' && window.innerWidth < 768 ? 10 : 18) : 0;
      const key = `${sx},${sy}`;
      if (key !== lastPinShiftRef.current) {
        lastPinShiftRef.current = key;
        svgWrapRef.current.style.transform = `translate3d(${sx}px, ${sy}px, 0)`;
      }
    }

    const geom = computeArivaSvgGeometry(d);
    if (bodyPathRef.current) bodyPathRef.current.setAttribute('d', geom.bodyPath);
    if (bottomSheenRef.current) bottomSheenRef.current.setAttribute('d', geom.bottomSheenPath);
    if (crownGroupRef.current) crownGroupRef.current.setAttribute('transform', geom.crownTransform);
    if (knotGroupRef.current) knotGroupRef.current.setAttribute('transform', geom.knotTransform);
    if (stringGroupRef.current) stringGroupRef.current.setAttribute('transform', geom.stringTransform);
    if (faceGroupRef.current) faceGroupRef.current.setAttribute('transform', geom.faceTransform);

    const lh = geom.leftHand;
    const rh = geom.rightHand;
    const edge = d.pinnedEdge ?? pinnedEdge;
    const isExcitedHands =
      arivaStateRef.current === 'playful' ||
      arivaStateRef.current === 'surprised' ||
      arivaStateRef.current === 'thrown' ||
      arivaStateRef.current === 'stretched';

    const lhYOff = edge === 'right' || isExcitedHands ? -10 : edge === 'top' ? -24 : edge === 'bottom' ? 14 : 0;
    const rhYOff = edge === 'left' || isExcitedHands ? -10 : edge === 'top' ? -24 : edge === 'bottom' ? 14 : 0;

    if (leftHandCircleRef.current && leftHandSpecRef.current) {
      leftHandCircleRef.current.setAttribute('cx', lh.cx.toFixed(1));
      leftHandCircleRef.current.setAttribute('cy', (lh.cy + lhYOff).toFixed(1));
      leftHandSpecRef.current.setAttribute('cx', (lh.cx - 2).toFixed(1));
      leftHandSpecRef.current.setAttribute('cy', (lh.cy + lhYOff - 2).toFixed(1));
    }
    if (rightHandCircleRef.current && rightHandSpecRef.current) {
      rightHandCircleRef.current.setAttribute('cx', rh.cx.toFixed(1));
      rightHandCircleRef.current.setAttribute('cy', (rh.cy + rhYOff).toFixed(1));
      rightHandSpecRef.current.setAttribute('cx', (rh.cx - 2).toFixed(1));
      rightHandSpecRef.current.setAttribute('cy', (rh.cy + rhYOff - 2).toFixed(1));
    }
  }, [pinnedEdge]);

  useEffect(() => {
    deformRef.current.pinnedEdge = pinnedEdge;
    applyDeformationToDom();
  }, [pinnedEdge, applyDeformationToDom]);

  const clearBeatTimers = useCallback(() => {
    for (const id of beatTimersRef.current) window.clearTimeout(id);
    beatTimersRef.current = [];
    setMouthOpenBeat(false);
  }, []);

  const triggerSoundWithLipSync = useCallback(
    (stateForVoice: ArivaState, intensity = 1) => {
      clearBeatTimers();
      if (isObstructedByModal || !isPageVisible) return;

      const mood = ARIVA_STATE_BEHAVIORS[stateForVoice].soundMood;
      if (!jellyVoice.isAudioReady()) {
        const readyNow = jellyVoice.unlockFromUserGesture();
        if (!readyNow) {
          queuedSoundMoodRef.current = stateForVoice;
        }
      }

      const beats = jellyVoice.playMood(mood, intensity);
      pendingSoundMoodRef.current = beats;
      if (beats.length === 0) {
        const fallbackDur = mood === 'touch' || mood === 'bounce' ? 140 : 480;
        for (let t = 0; t < fallbackDur; t += 120) {
          beatTimersRef.current.push(
            window.setTimeout(() => setMouthOpenBeat(true), t),
            window.setTimeout(() => setMouthOpenBeat(false), t + 75),
          );
        }
        return;
      }

      for (const beat of beats) {
        beatTimersRef.current.push(
          window.setTimeout(() => setMouthOpenBeat(true), beat.delayMs),
          window.setTimeout(() => setMouthOpenBeat(false), beat.delayMs + Math.max(55, beat.durationMs)),
        );
      }
    },
    [clearBeatTimers, isObstructedByModal, isPageVisible],
  );

  useEffect(() => {
    return jellyVoice.onUnlockChange((unlocked) => {
      if (unlocked && queuedSoundMoodRef.current && !isObstructedByModal) {
        const st = queuedSoundMoodRef.current;
        queuedSoundMoodRef.current = null;
        triggerSoundWithLipSync(st);
      }
    });
  }, [isObstructedByModal, triggerSoundWithLipSync]);

  const syncBubblePlacementFromPos = useCallback(() => {
    const { vw, vh } = viewport;
    const { x, y } = posRef.current;
    const bubbleWidth = Math.min(vw - 20, vw < 640 ? 256 : 300);
    const idealLeftRel = mascotSize / 2 - bubbleWidth / 2;
    const minLeftRel = 10 - x;
    const maxLeftRel = vw - bubbleWidth - 10 - x;
    const clampedLeftRel = clamp(idealLeftRel, minLeftRel, maxLeftRel);
    const centerY = y + mascotSize / 2;
    const nextV: 'top' | 'bottom' = centerY > vh * 0.45 ? 'bottom' : 'top';
    setBubblePlacement((prev) =>
      Math.abs(prev.offsetX - clampedLeftRel) < 1 &&
      prev.width === bubbleWidth &&
      prev.vertical === nextV
        ? prev
        : { offsetX: clampedLeftRel, width: bubbleWidth, vertical: nextV },
    );
  }, [viewport, mascotSize]);

  const transitionState = useCallback(
    (nextState: ArivaState, durationMs?: number, force = false) => {
      const current = arivaStateRef.current;
      const curPrio = ARIVA_STATE_BEHAVIORS[current].priority;
      const nextPrio = ARIVA_STATE_BEHAVIORS[nextState].priority;

      if (!force && nextState !== 'idle' && curPrio > nextPrio && current !== 'idle') {
        return false;
      }

      if (stateResetTimerRef.current !== null) {
        window.clearTimeout(stateResetTimerRef.current);
        stateResetTimerRef.current = null;
      }

      if (nextState !== 'idle') {
        setIdleMoodFace(null);
      }

      sessionMemRef.current.lastState = nextState;
      arivaStateRef.current = nextState;
      setArivaState(nextState);

      const holdMs = durationMs ?? ARIVA_STATE_BEHAVIORS[nextState].defaultDurationMs;
      if (holdMs > 0 && nextState !== 'idle') {
        stateResetTimerRef.current = window.setTimeout(() => {
          stateResetTimerRef.current = null;
          if (arivaStateRef.current === 'dizzy' || arivaStateRef.current === 'rebounding') {
            arivaStateRef.current = 'recovering';
            setArivaState('recovering');
            stateResetTimerRef.current = window.setTimeout(() => {
              stateResetTimerRef.current = null;
              arivaStateRef.current = 'idle';
              setArivaState('idle');
            }, 1300);
            return;
          }
          arivaStateRef.current = 'idle';
          setArivaState('idle');
        }, holdMs);
      }
      return true;
    },
    [],
  );

  const presentLine = useCallback(
    (line: AssistantLine, autoFadeMs = 9500, force = false, soundIntensity = 1) => {
      if (isObstructedByModal || !isPageVisible) return;
      const ok = transitionState(line.state, undefined, force);
      if (!ok && !force) return;

      if (autoHideBubbleTimerRef.current !== null) {
        window.clearTimeout(autoHideBubbleTimerRef.current);
        autoHideBubbleTimerRef.current = null;
      }
      if (followUpTimerRef.current !== null) {
        window.clearTimeout(followUpTimerRef.current);
        followUpTimerRef.current = null;
      }

      setCurrentLine(line);
      setIsBubbleOpen(true);
      syncBubblePlacementFromPos();
      triggerSoundWithLipSync(line.state, soundIntensity);

      if (line.followUp) {
        const nextLine = line.followUp;
        followUpTimerRef.current = window.setTimeout(() => {
          followUpTimerRef.current = null;
          if (!dragStateRef.current.active && !isObstructedByModal) {
            presentLine(nextLine, 7500, true);
          }
        }, 2900);
      }

      if (autoFadeMs > 0) {
        autoHideBubbleTimerRef.current = window.setTimeout(() => {
          setIsBubbleOpen(false);
          autoHideBubbleTimerRef.current = null;
        }, autoFadeMs);
      }
    },
    [isObstructedByModal, isPageVisible, transitionState, syncBubblePlacementFromPos, triggerSoundWithLipSync],
  );

  // Stop loops cleanly
  const stopPhysicsLoop = useCallback(() => {
    if (rafPhysicsRef.current !== null) {
      window.cancelAnimationFrame(rafPhysicsRef.current);
      rafPhysicsRef.current = null;
    }
  }, []);

  const stopDeformSpringLoop = useCallback(() => {
    if (rafDeformSpringRef.current !== null) {
      window.cancelAnimationFrame(rafDeformSpringRef.current);
      rafDeformSpringRef.current = null;
    }
  }, []);

  const stopSqueezeHoldWatcher = useCallback(() => {
    if (rafSqueezeHoldRef.current !== null) {
      window.cancelAnimationFrame(rafSqueezeHoldRef.current);
      rafSqueezeHoldRef.current = null;
    }
  }, []);

  // Harmonic rubber spring (free air) OR smooth overdamped settle (when suction-stuck to edge)
  const startDeformSpringLoop = useCallback(
    (overdamped = false) => {
      stopDeformSpringLoop();
      const stiffness = 0.24;
      const damping = 0.79;

      const tick = () => {
        const d = deformRef.current;
        const v = springVelRef.current;

        if (overdamped) {
          v.pressX = 0;
          v.pressY = 0;
          v.peelX = 0;
          v.peelY = 0;
          v.wobbleX = 0;
          v.wobbleY = 0;
          v.squeeze = 0;
          d.pressX *= 0.72;
          d.pressY *= 0.72;
          d.peelX *= 0.65;
          d.peelY *= 0.65;
          d.wobbleX *= 0.68;
          d.wobbleY *= 0.68;
          d.squeeze *= 0.74;
          d.lagX *= 0.68;
          d.lagY *= 0.68;
          d.jitterX = 0;
          d.jitterY = 0;
        } else {
          v.pressX = 0;
          v.pressY = 0;
          d.pressX *= 0.72;
          d.pressY *= 0.72;

          v.peelX = (v.peelX + -d.peelX * stiffness) * damping;
          v.peelY = (v.peelY + -d.peelY * stiffness) * damping;
          d.peelX += v.peelX;
          d.peelY += v.peelY;

          v.wobbleX = (v.wobbleX + -d.wobbleX * 0.26) * 0.81;
          v.wobbleY = (v.wobbleY + -d.wobbleY * 0.26) * 0.81;
          d.wobbleX += v.wobbleX;
          d.wobbleY += v.wobbleY;

          v.squeeze = (v.squeeze + -d.squeeze * 0.3) * 0.74;
          d.squeeze = Math.max(-0.25, d.squeeze + v.squeeze);

          d.lagX *= 0.82;
          d.lagY *= 0.82;
          d.jitterX = 0;
          d.jitterY = 0;
        }

        applyDeformationToDom();

        const activeEnergy =
          Math.abs(d.pressX) * 18 +
          Math.abs(d.pressY) * 18 +
          Math.abs(d.peelX) +
          Math.abs(d.peelY) +
          Math.abs(v.peelX) +
          Math.abs(v.peelY) +
          Math.abs(d.wobbleX) +
          Math.abs(v.wobbleX) +
          Math.abs(d.wobbleY) +
          Math.abs(v.wobbleY) +
          Math.abs(d.squeeze) * 18 +
          Math.abs(v.squeeze) * 18 +
          Math.abs(d.lagX) +
          Math.abs(d.lagY);

        if (activeEnergy > 0.25) {
          rafDeformSpringRef.current = window.requestAnimationFrame(tick);
        } else {
          deformRef.current = {
            pressX: 0,
            pressY: 0,
            peelX: 0,
            peelY: 0,
            squeeze: 0,
            wobbleX: 0,
            wobbleY: 0,
            lagX: 0,
            lagY: 0,
            jitterX: 0,
            jitterY: 0,
            pinnedEdge: deformRef.current.pinnedEdge,
          };
          springVelRef.current = {
            pressX: 0,
            pressY: 0,
            peelX: 0,
            peelY: 0,
            wobbleX: 0,
            wobbleY: 0,
            squeeze: 0,
          };
          applyDeformationToDom();
          rafDeformSpringRef.current = null;
        }
      };

      rafDeformSpringRef.current = window.requestAnimationFrame(tick);
    },
    [stopDeformSpringLoop, applyDeformationToDom],
  );

  const triggerImpactVibration = useCallback((axis: 'x' | 'y', durationMs = 680) => {
    if (impactPulseTimerRef.current !== null) {
      window.clearTimeout(impactPulseTimerRef.current);
      impactPulseTimerRef.current = null;
    }
    if (impactAnimRef.current) {
      impactAnimRef.current.style.animation = 'none';
      void impactAnimRef.current.offsetWidth;
      impactAnimRef.current.style.animation = '';
    }
    setImpactPulse((prev) => ({ axis, nonce: (prev?.nonce ?? 0) + 1 }));
    impactPulseTimerRef.current = window.setTimeout(() => {
      impactPulseTimerRef.current = null;
      setImpactPulse(null);
    }, durationMs);
  }, []);

  const triggerWallImpact = useCallback(
    (axis: 'x' | 'y', impactSpeed: number, hitEdge: PinnedEdge | null = null) => {
      sessionMemRef.current.wallHitCount += 1;
      const impactNorm = clamp(impactSpeed / 16, 0.28, 1);
      const impactWobble = clamp(8 + impactSpeed * 0.45, 8, 16);

      // Strictly zero inertial/horizontal sliding drift on impact
      deformRef.current.lagX = 0;
      deformRef.current.lagY = 0;
      deformRef.current.jitterX = 0;
      deformRef.current.jitterY = 0;
      deformRef.current.peelX = 0;
      deformRef.current.peelY = 0;
      deformRef.current.squeeze = 0;

      if (axis === 'x') {
        const dirSign = hitEdge === 'left' ? -1 : 1;
        deformRef.current.pressX = dirSign * impactNorm;
        deformRef.current.pressY = 0;
        deformRef.current.wobbleX = impactWobble * 0.72;
        deformRef.current.wobbleY = 0;
      } else {
        const dirSign = hitEdge === 'top' ? -1 : 1;
        deformRef.current.pressY = dirSign * impactNorm;
        deformRef.current.pressX = 0;
        deformRef.current.wobbleY = impactWobble;
        deformRef.current.wobbleX = 0;
      }

      springVelRef.current.wobbleX = 0;
      springVelRef.current.wobbleY = 0;
      applyDeformationToDom();
      // Overdamped settle so pinned body cushions impact with zero unwanted rebound bounce
      startDeformSpringLoop(true);
      triggerImpactVibration(axis, 680);

      const now = Date.now();
      if (impactSpeed > 2.4 && now - wallCooldownRef.current > 950) {
        wallCooldownRef.current = now;
        jellyVoice.playMood('bounce', clamp(impactSpeed / 13, 0.75, 1.8));
        if (impactSpeed > 6.8) {
          const line = pickFreshLine(WALL_BOUNCE_REACTIONS, sessionMemRef.current.recentLineIds);
          presentLine(line, 8500, true);
        } else {
          transitionState('impact', 750, true);
        }
      }
    },
    [applyDeformationToDom, startDeformSpringLoop, triggerImpactVibration, presentLine, transitionState],
  );

  // Thrown inertia + gravity -> clean zero-bounce snap-to-edge + autonomous float wander
  const startPhysicsGlide = useCallback(
    (mode: 'throw' | 'wander') => {
      stopPhysicsLoop();
      const step = () => {
        const bounds = getBounds(window.innerWidth, window.innerHeight, mascotSize);
        let { x, y } = posRef.current;
        let { vx, vy } = velRef.current;

        if (mode === 'wander' && wanderTargetRef.current) {
          const dx = wanderTargetRef.current.x - x;
          const dy = wanderTargetRef.current.y - y;
          const dist = Math.hypot(dx, dy);
          if (dist < 4) {
            wanderTargetRef.current = null;
            velRef.current = { vx: 0, vy: 0 };
            deformRef.current.lagX = 0;
            deformRef.current.lagY = 0;
            applyDeformationToDom();
            startDeformSpringLoop(true);
            rafPhysicsRef.current = null;
            syncBubblePlacementFromPos();
            return;
          }
          vx = vx * 0.88 + clamp(dx * 0.045, -3.2, 3.2) * 0.12;
          vy = vy * 0.88 + clamp(dy * 0.045, -3.2, 3.2) * 0.12;
          x += vx;
          y += vy;
          deformRef.current.lagX = clamp(-vx * 1.4, -10, 10);
          deformRef.current.lagY = clamp(-vy * 1.4, -10, 10);
          posRef.current = { x, y };
          velRef.current = { vx, vy };
          applyDeformationToDom();
          rafPhysicsRef.current = window.requestAnimationFrame(step);
          return;
        }

        // Thrown physics in open air: gravity + aerodynamic drag
        vy = clamp(vy + 0.34, -34, 28);
        x += vx;
        y += vy;
        vx *= 0.985;
        vy *= 0.985;

        const hitLeft = x <= bounds.minX;
        const hitRight = x >= bounds.maxX;
        const hitTop = y <= bounds.minY;
        const hitBottom = y >= bounds.maxY;

        if (hitLeft || hitRight || hitTop || hitBottom) {
          const impactX = hitLeft || hitRight ? Math.abs(vx) : 0;
          const impactY = hitTop || hitBottom ? Math.abs(vy) : 0;
          const pinnedXEdge: PinnedEdge | null = hitLeft ? 'left' : hitRight ? 'right' : null;
          const pinnedYEdge: PinnedEdge | null = hitTop ? 'top' : hitBottom ? 'bottom' : null;

          // Clamp strictly flush to edges and eliminate ALL rebound & horizontal sliding drift
          x = clamp(x, bounds.minX, bounds.maxX);
          y = clamp(y, bounds.minY, bounds.maxY);
          velRef.current = { vx: 0, vy: 0 };
          posRef.current = { x, y };

          const hitEdge: PinnedEdge =
            pinnedXEdge && pinnedYEdge
              ? impactX > impactY
                ? pinnedXEdge
                : pinnedYEdge
              : pinnedXEdge ?? pinnedYEdge ?? 'bottom';
          const axis: 'x' | 'y' = hitEdge === 'left' || hitEdge === 'right' ? 'x' : 'y';
          const impactSpeed = axis === 'x' ? impactX : impactY;

          deformRef.current.pinnedEdge = hitEdge;
          setPinnedEdge(hitEdge);
          edgeHoldRef.current = {
            edge: hitEdge,
            enteredAt: performance.now(),
            reactedEdge: hitEdge,
            captureBias: 0,
          };

          triggerWallImpact(axis, Math.max(2.6, impactSpeed), hitEdge);
          rafPhysicsRef.current = null;
          syncBubblePlacementFromPos();
          return;
        }

        deformRef.current.lagX = clamp(-vx * 0.65, -14, 14);
        deformRef.current.lagY = clamp(-vy * 0.65, -14, 14);
        posRef.current = { x, y };
        velRef.current = { vx, vy };
        applyDeformationToDom();

        if (Math.hypot(vx, vy) > 0.28) {
          rafPhysicsRef.current = window.requestAnimationFrame(step);
        } else {
          velRef.current = { vx: 0, vy: 0 };
          deformRef.current.lagX = 0;
          deformRef.current.lagY = 0;
          const settledEdge = detectEdge(x, y, bounds, 24);
          if (settledEdge) {
            if (settledEdge === 'left') x = bounds.minX;
            if (settledEdge === 'right') x = bounds.maxX;
            if (settledEdge === 'top') y = bounds.minY;
            if (settledEdge === 'bottom') y = bounds.maxY;
            posRef.current = { x, y };
          }
          deformRef.current.pinnedEdge = settledEdge;
          setPinnedEdge(settledEdge);
          applyDeformationToDom();
          startDeformSpringLoop(true);
          rafPhysicsRef.current = null;
          syncBubblePlacementFromPos();
          if (arivaStateRef.current === 'thrown' || arivaStateRef.current === 'impact') {
            transitionState(settledEdge ? 'shy' : 'recovering', 1200, true);
          }
        }
      };

      rafPhysicsRef.current = window.requestAnimationFrame(step);
    },
    [
      stopPhysicsLoop,
      mascotSize,
      applyDeformationToDom,
      startDeformSpringLoop,
      triggerWallImpact,
      syncBubblePlacementFromPos,
      transitionState,
    ],
  );

  // Starting position (in-memory only, clear of edges)
  useEffect(() => {
    const bounds = getBounds(viewport.vw, viewport.vh, mascotSize);
    posRef.current = {
      x: dir === 'rtl' ? bounds.minX + 18 : bounds.maxX - 18,
      y: bounds.maxY - 18,
    };
    applyDeformationToDom();
    syncBubblePlacementFromPos();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dir]);

  useEffect(() => {
    const onResize = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setViewport({ vw, vh });
      const size = vw < 640 ? 64 : 78;
      const bounds = getBounds(vw, vh, size);
      posRef.current = {
        x: clamp(posRef.current.x, bounds.minX, bounds.maxX),
        y: clamp(posRef.current.y, bounds.minY, bounds.maxY),
      };
      applyDeformationToDom();
      syncBubblePlacementFromPos();
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, [applyDeformationToDom, syncBubblePlacementFromPos]);

  useEffect(() => {
    const onVisibility = () => setIsPageVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    const checkModals = () => {
      setDomDialogOpen(Boolean(document.querySelector('[role="dialog"]')));
    };
    checkModals();
    const observer = new MutationObserver(checkModals);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    return () => {
      stopPhysicsLoop();
      stopDeformSpringLoop();
      stopSqueezeHoldWatcher();
      clearBeatTimers();
      if (stateResetTimerRef.current !== null) window.clearTimeout(stateResetTimerRef.current);
      if (impactPulseTimerRef.current !== null) window.clearTimeout(impactPulseTimerRef.current);
      if (followUpTimerRef.current !== null) window.clearTimeout(followUpTimerRef.current);
      if (autoHideBubbleTimerRef.current !== null) window.clearTimeout(autoHideBubbleTimerRef.current);
    };
  }, [stopPhysicsLoop, stopDeformSpringLoop, stopSqueezeHoldWatcher, clearBeatTimers]);

  // Welcome once per page load + contextual navigation commentary (uses in-memory session state only!)
  const hasMountedRef = useRef(false);
  const lastContextRef = useRef<string>('');
  useEffect(() => {
    if (isObstructedByModal || !isPageVisible) return;

    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      lastContextRef.current = `${resolvedContext}:${activeGuildId ?? ''}`;
      const tId = window.setTimeout(() => {
        const welcome = pickFreshLine(WELCOME_LINES, sessionMemRef.current.recentLineIds);
        presentLine(welcome, 10500, true);
      }, 1050);
      return () => window.clearTimeout(tId);
    }

    const sig = `${resolvedContext}:${activeGuildId ?? ''}`;
    if (sig !== lastContextRef.current) {
      lastContextRef.current = sig;
      sessionMemRef.current.navigationCount += 1;
      sessionMemRef.current.witnessedEvents.push(`nav:${resolvedContext}`);
      if (sessionMemRef.current.witnessedEvents.length > 20) {
        sessionMemRef.current.witnessedEvents.shift();
      }

      const navTimer = window.setTimeout(() => {
        if (dragStateRef.current.active) return;
        setHopKey((k) => k + 1);
        if (sessionMemRef.current.navigationCount >= 5 && Math.random() < 0.35) {
          const rLine = pickFreshLine(UI_EVENT_REACTIONS['repeat-nav'], sessionMemRef.current.recentLineIds);
          presentLine(rLine, 8500);
          return;
        }
        const ctxPool =
          isFrozen && !isGlobalAdmin && resolvedContext !== 'guild-store' && Math.random() < 0.42
            ? [FROZEN_NOTICE_LINE]
            : CONTEXT_GUIDES[resolvedContext] || CONTEXT_GUIDES.landing;
        presentLine(pickFreshLine(ctxPool, sessionMemRef.current.recentLineIds), 9500);
      }, 850);
      return () => window.clearTimeout(navTimer);
    }
  }, [resolvedContext, activeGuildId, isFrozen, isGlobalAdmin, isObstructedByModal, isPageVisible, presentLine]);

  // Kingdom change awareness (read-only UI prop)
  const prevKingdomRef = useRef<string | undefined>(selectedKingdom);
  useEffect(() => {
    if (!selectedKingdom || prevKingdomRef.current === selectedKingdom) {
      prevKingdomRef.current = selectedKingdom;
      return;
    }
    prevKingdomRef.current = selectedKingdom;
    sessionMemRef.current.witnessedEvents.push(`kingdom:${selectedKingdom}`);
    if (!isObstructedByModal && isPageVisible && !dragStateRef.current.active) {
      const line = pickFreshLine(UI_EVENT_REACTIONS['kingdom-switch'], sessionMemRef.current.recentLineIds);
      presentLine(line, 8500);
    }
  }, [selectedKingdom, isObstructedByModal, isPageVisible, presentLine]);

  // Observe general non-sensitive UI signals (e.g. search/laws/notice) cleanly after modals close
  const lastHandledSignalNonceRef = useRef<number>(0);
  useEffect(() => {
    if (!uiSignal || uiSignal.nonce === lastHandledSignalNonceRef.current) return;
    lastHandledSignalNonceRef.current = uiSignal.nonce;
    sessionMemRef.current.witnessedEvents.push(uiSignal.type);

    if (isObstructedByModal) {
      deferredUiSignalRef.current = uiSignal;
      return;
    }
    if (!isPageVisible || dragStateRef.current.active) return;

    const line = pickFreshLine(UI_EVENT_REACTIONS[uiSignal.type], sessionMemRef.current.recentLineIds);
    presentLine(line, 8500);
  }, [uiSignal, isObstructedByModal, isPageVisible, presentLine]);

  useEffect(() => {
    if (!isObstructedByModal && deferredUiSignalRef.current && isPageVisible) {
      const pending = deferredUiSignalRef.current;
      deferredUiSignalRef.current = null;
      const timer = window.setTimeout(() => {
        if (dragStateRef.current.active) return;
        const line = pickFreshLine(UI_EVENT_REACTIONS[pending.type], sessionMemRef.current.recentLineIds);
        presentLine(line, 8500);
      }, 650);
      return () => window.clearTimeout(timer);
    }
  }, [isObstructedByModal, isPageVisible, presentLine]);

  // Autonomous organic life: irregular speech, roaming around UI elements, clock & idle-state escalation
  useEffect(() => {
    if (isObstructedByModal || !isPageVisible || isDragging) return;

    let timerId: number | null = null;
    const scheduleAutonomousBehavior = () => {
      // Irregular human-like intervals: 7.5s to 17.5s
      const waitMs = 7500 + Math.random() * 10000;
      timerId = window.setTimeout(() => {
        if (dragStateRef.current.active || rafPhysicsRef.current !== null) {
          scheduleAutonomousBehavior();
          return;
        }

        const mem = sessionMemRef.current;
        const now = Date.now();
        const idleTime = now - mem.lastInteractionAt;
        const sessionAgeMs = now - mem.sessionStartedAt;
        const hour = new Date().getHours();

        // 40% chance: physical micro-behavior (wander, look around, quick hop) even without speaking
        if (Math.random() < 0.44 && arivaStateRef.current === 'idle') {
          const roll = Math.random();
          if (roll < 0.45 && pinnedEdge === null) {
            // Autonomous wander avoiding buttons/inputs
            const bounds = getBounds(window.innerWidth, window.innerHeight, mascotSize);
            wanderTargetRef.current = findFreeWanderSpot(
              posRef.current.x,
              posRef.current.y,
              bounds,
              mascotSize,
            );
            transitionState(Math.random() < 0.5 ? 'curious' : 'playful', 2400);
            startPhysicsGlide('wander');
          } else if (roll < 0.78) {
            // Look around curiously or pretend to ignore
            if (pupilsRef.current) {
              const lx = (Math.random() - 0.5) * 6.5;
              const ly = (Math.random() - 0.5) * 4.2;
              pupilsRef.current.style.transform = `translate3d(${lx.toFixed(1)}px, ${ly.toFixed(1)}px, 0)`;
            }
            transitionState(Math.random() < 0.5 ? 'curious' : 'pretend_busy', 2500);
          } else if (pinnedEdge === null) {
            // Small unexpected hop only when floating freely
            setHopKey((k) => k + 1);
            deformRef.current.wobbleY = -8;
            applyDeformationToDom();
            startDeformSpringLoop();
            jellyVoice.playMood('touch', 0.9);
          } else {
            transitionState('shy', 2100);
          }
          scheduleAutonomousBehavior();
          return;
        }

        // Device clock & session length awareness
        if (!mem.hasRemarkedLateNight && (hour >= 23 || hour < 5) && sessionAgeMs > 18000) {
          mem.hasRemarkedLateNight = true;
          presentLine(pickFreshLine(TIME_AND_SESSION_LINES.late_night, mem.recentLineIds), 9500);
          scheduleAutonomousBehavior();
          return;
        }

        if (!mem.hasRemarkedLongSession && sessionAgeMs > 165000) {
          mem.hasRemarkedLongSession = true;
          presentLine(pickFreshLine(TIME_AND_SESSION_LINES.long_session, mem.recentLineIds), 9500);
          scheduleAutonomousBehavior();
          return;
        }

        // Escalating neglect/idle states vs spontaneous commentary
        if (idleTime > 65000 && Math.random() < 0.55) {
          const pool =
            Math.random() < 0.38
              ? IGNORE_AND_ATTENTION_LINES.sleepy
              : Math.random() < 0.5
              ? IGNORE_AND_ATTENTION_LINES.feeling_ignored
              : IGNORE_AND_ATTENTION_LINES.pretend_busy;
          presentLine(pickFreshLine(pool, mem.recentLineIds), 9000);
        } else if (idleTime > 26000 && Math.random() < 0.52) {
          presentLine(
            pickFreshLine(IGNORE_AND_ATTENTION_LINES.seeking_attention, mem.recentLineIds),
            9000,
          );
        } else {
          const ctxPool = CONTEXT_GUIDES[resolvedContext] || CONTEXT_GUIDES.landing;
          const pool = Math.random() < 0.68 ? RANDOM_CHATTER_LINES : ctxPool;
          presentLine(pickFreshLine(pool, mem.recentLineIds), 9500);
        }

        scheduleAutonomousBehavior();
      }, waitMs);
    };

    scheduleAutonomousBehavior();
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [
    isObstructedByModal,
    isPageVisible,
    isDragging,
    pinnedEdge,
    mascotSize,
    resolvedContext,
    transitionState,
    startPhysicsGlide,
    applyDeformationToDom,
    startDeformSpringLoop,
    presentLine,
  ]);

  // Silent idle facial choreography: playful winks, smirks, starry awe, daydreams, yawns & pouts
  useEffect(() => {
    if (isObstructedByModal || !isPageVisible || isDragging) {
      setIdleMoodFace(null);
      return;
    }

    let loopTimer: number | null = null;
    let resetFaceTimer: number | null = null;

    const scheduleIdleFace = () => {
      const waitMs = 2400 + Math.random() * 2600;
      loopTimer = window.setTimeout(() => {
        if (dragStateRef.current.active || arivaStateRef.current !== 'idle') {
          scheduleIdleFace();
          return;
        }

        const idleTime = Date.now() - sessionMemRef.current.lastInteractionAt;
        const pool: JellyExpression[] =
          idleTime > 48000
            ? ['yawn', 'daydream', 'sleepy', 'pout', 'yawn']
            : idleTime > 22000
            ? ['pout', 'smirk', 'curious', 'wink', 'daydream']
            : ['wink', 'smirk', 'starry', 'daydream', 'curious', 'happy'];

        const chosen = pool[Math.floor(Math.random() * pool.length)];
        setIdleMoodFace(chosen === 'happy' ? null : chosen);

        if (pupilsRef.current) {
          if (chosen === 'daydream') {
            pupilsRef.current.style.transform = 'translate3d(2.2px, -2.6px, 0)';
          } else if (chosen === 'smirk') {
            pupilsRef.current.style.transform = 'translate3d(2.8px, 0.4px, 0)';
          } else if (chosen === 'curious') {
            const gx = (Math.random() - 0.5) * 5.6;
            const gy = (Math.random() - 0.5) * 3.2;
            pupilsRef.current.style.transform = `translate3d(${gx.toFixed(1)}px, ${gy.toFixed(1)}px, 0)`;
          } else {
            pupilsRef.current.style.transform = 'translate3d(0px, 0px, 0)';
          }
        }

        const holdMs = chosen === 'yawn' ? 2400 : 1550 + Math.random() * 1100;
        if (resetFaceTimer !== null) window.clearTimeout(resetFaceTimer);
        resetFaceTimer = window.setTimeout(() => {
          resetFaceTimer = null;
          setIdleMoodFace(null);
          if (pupilsRef.current && !dragStateRef.current.active) {
            pupilsRef.current.style.transform = 'translate3d(0px, 0px, 0)';
          }
        }, holdMs);

        scheduleIdleFace();
      }, waitMs);
    };

    scheduleIdleFace();
    return () => {
      if (loopTimer !== null) window.clearTimeout(loopTimer);
      if (resetFaceTimer !== null) window.clearTimeout(resetFaceTimer);
    };
  }, [isObstructedByModal, isPageVisible, isDragging]);

  // Desktop cursor tracking + subtle proximity reaction (shy / curious / pretend-busy dodge)
  useEffect(() => {
    if (isObstructedByModal || !isPageVisible || isDragging) return;
    let pendingX = 0;
    let pendingY = 0;

    const updatePupils = () => {
      lookRafRef.current = null;
      if (!pupilsRef.current) return;
      const { x, y } = posRef.current;
      const cx = x + mascotSize / 2;
      const cy = y + mascotSize / 2;
      const dx = pendingX - cx;
      const dy = pendingY - cy;
      const dist = Math.hypot(dx, dy) || 1;
      const factor = Math.min(1, dist / 180) * 3.2;

      // In pretend_busy state, Ariva stubbornly looks away from the cursor!
      const dirSign = arivaStateRef.current === 'pretend_busy' ? -0.8 : 1;
      pupilsRef.current.style.transform = `translate3d(${((dx / dist) * factor * dirSign).toFixed(2)}px, ${((dy / dist) * factor * dirSign).toFixed(2)}px, 0)`;

      // Subtle proximity curiosity / shy reaction when pointer approaches close
      const now = Date.now();
      if (
        dist < 105 &&
        arivaStateRef.current === 'idle' &&
        now - cursorReactCooldownRef.current > 11000
      ) {
        cursorReactCooldownRef.current = now;
        const r = Math.random();
        if (r < 0.4) {
          transitionState('curious', 2100);
          jellyVoice.playMood('curious', 0.8);
        } else if (r < 0.72) {
          transitionState('shy', 2100);
        } else {
          transitionState('pretend_busy', 2300);
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      pendingX = e.clientX;
      pendingY = e.clientY;
      if (lookRafRef.current === null) {
        lookRafRef.current = window.requestAnimationFrame(updatePupils);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      if (lookRafRef.current !== null) {
        window.cancelAnimationFrame(lookRafRef.current);
        lookRafRef.current = null;
      }
    };
  }, [isObstructedByModal, isPageVisible, isDragging, mascotSize, transitionState]);

  const triggerCuteEdgePin = useCallback(
    (edge: PinnedEdge) => {
      deformRef.current.pinnedEdge = edge;
      setPinnedEdge(edge);
      const now = Date.now();
      if (now - edgeReactionCooldownRef.current < 2100) {
        transitionState('shy', 2400, true);
        return;
      }
      edgeReactionCooldownRef.current = now;
      const line = pickFreshLine(EDGE_PIN_REACTIONS[edge], sessionMemRef.current.recentLineIds);
      presentLine(line, 9000, true);
    },
    [presentLine, transitionState],
  );

  // Tactile tap handler: single tap + escalating varied multi-tap + unexpected pause-counter
  const handleCharacterTap = useCallback(() => {
    const mem = sessionMemRef.current;
    const now = Date.now();
    const wasLongIdle = now - mem.lastInteractionAt > 52000;
    mem.lastInteractionAt = now;
    mem.lastInteractionType = 'tap';
    mem.tapCount += 1;

    jellyVoice.unlockFromUserGesture();

    const recent = tapHistoryRef.current.filter((ts) => now - ts < 2400);
    recent.push(now);
    tapHistoryRef.current = recent;
    mem.rapidTapStreak = recent.length;

    // In-place axis-aligned rubber squash & vibration (zero horizontal drift, zero bounce off edge)
    const activePin = deformRef.current.pinnedEdge;
    const tapAxis: 'x' | 'y' = activePin === 'left' || activePin === 'right' ? 'x' : 'y';
    const tapForce = 9 + Math.min(8, recent.length * 1.4);

    deformRef.current.lagX = 0;
    deformRef.current.lagY = 0;
    deformRef.current.jitterX = 0;
    deformRef.current.jitterY = 0;

    if (tapAxis === 'x') {
      deformRef.current.wobbleX = tapForce * 0.72;
      deformRef.current.wobbleY = 0;
      springVelRef.current.wobbleX = 0;
      springVelRef.current.wobbleY = 0;
    } else {
      deformRef.current.wobbleY = tapForce;
      deformRef.current.wobbleX = 0;
      springVelRef.current.wobbleY = activePin ? 0 : 2.8 + Math.min(3.5, recent.length * 0.55);
      springVelRef.current.wobbleX = 0;
    }

    applyDeformationToDom();
    startDeformSpringLoop(activePin !== null);
    triggerImpactVibration(tapAxis, 620);
    if (activePin === null) {
      setHopKey((k) => k + 1);
    }

    if (wasLongIdle) {
      const retLine = pickFreshLine(IGNORE_AND_ATTENTION_LINES.return_after_idle, mem.recentLineIds);
      presentLine(retLine, 9000, true);
      return;
    }

    if (recent.length >= 8) {
      tapHistoryRef.current = [];
      // Surprise dramatic pause, then sudden counter-tantrum!
      transitionState('surprised', 700, true);
      window.setTimeout(() => {
        if (dragStateRef.current.active) return;
        setHopKey((k) => k + 1);
        const line = pickFreshLine(MULTI_TAP_ESCALATION.tier3_freeze_counter, mem.recentLineIds);
        presentLine(line, 9500, true, 1.35);
      }, 420);
      return;
    }

    if (recent.length >= 5) {
      const line = pickFreshLine(MULTI_TAP_ESCALATION.tier2, mem.recentLineIds);
      presentLine(line, 9000, true, 1 + (recent.length % 3) * 0.14);
      return;
    }

    if (recent.length >= 3) {
      const line = pickFreshLine(MULTI_TAP_ESCALATION.tier1, mem.recentLineIds);
      presentLine(line, 8800, true, 0.95 + (recent.length % 4) * 0.12);
      return;
    }

    // Single taps vary voice pitch, state, and occasional line cleanly
    const pitchShift = 0.85 + Math.random() * 0.55;
    if (Math.random() < 0.58) {
      const line = pickFreshLine(TOUCH_REACTIONS, mem.recentLineIds);
      presentLine(line, 8500, true, pitchShift);
    } else {
      const states: ArivaState[] = ['curious', 'playful', 'surprised', 'shy', 'happy'];
      const picked = states[Math.floor(Math.random() * states.length)];
      transitionState(picked, 1900, true);
      jellyVoice.playMood('touch', pitchShift);
    }
  }, [applyDeformationToDom, startDeformSpringLoop, triggerImpactVibration, presentLine, transitionState]);

  const startSqueezeHoldWatcher = useCallback(() => {
    stopSqueezeHoldWatcher();
    const watch = () => {
      const drag = dragStateRef.current;
      if (!drag.active || drag.movedDistance >= 8) {
        stopSqueezeHoldWatcher();
        return;
      }

      const elapsed = performance.now() - drag.pressedAt;
      const multiFinger = activePointersRef.current.size >= 2;
      if (elapsed > 230 || multiFinger) {
        if (!drag.isSqueezing) {
          drag.isSqueezing = true;
          sessionMemRef.current.squeezeCount += 1;
          sessionMemRef.current.lastInteractionType = 'squeeze';
          transitionState('squished', 0, true);
        }
        const ramp = clamp((elapsed - 230) / 1050, 0.15, 1);
        deformRef.current.squeeze = multiFinger ? Math.max(0.75, ramp) : ramp;
        deformRef.current.jitterX = 0;
        deformRef.current.jitterY = ramp > 0.72 ? (Math.random() - 0.5) * 1.8 : 0;
        applyDeformationToDom();
        jellyVoice.playMood('squeeze', ramp);

        if (!drag.squeezedAnnounced && ramp > 0.55) {
          drag.squeezedAnnounced = true;
          const line = pickFreshLine(SQUEEZE_REACTIONS, sessionMemRef.current.recentLineIds);
          presentLine(line, 8500, true, 1.1);
        }
      }
      rafSqueezeHoldRef.current = window.requestAnimationFrame(watch);
    };
    rafSqueezeHoldRef.current = window.requestAnimationFrame(watch);
  }, [stopSqueezeHoldWatcher, transitionState, applyDeformationToDom, presentLine]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    sessionMemRef.current.lastInteractionAt = Date.now();
    jellyVoice.unlockFromUserGesture();
    stopPhysicsLoop();
    stopDeformSpringLoop();
    wanderTargetRef.current = null;

    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Second finger on mobile = instant cute squeeze!
    if (activePointersRef.current.size >= 2 && dragStateRef.current.active) {
      dragStateRef.current.isSqueezing = true;
      transitionState('squished', 0, true);
      startSqueezeHoldWatcher();
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    const now = performance.now();
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      pressedAt: now,
      startX: e.clientX,
      startY: e.clientY,
      offsetX: e.clientX - posRef.current.x,
      offsetY: e.clientY - posRef.current.y,
      movedDistance: 0,
      lastX: e.clientX,
      lastY: e.clientY,
      lastTime: now,
      vx: 0,
      vy: 0,
      isSqueezing: false,
      stretchedAnnounced: false,
      squeezedAnnounced: false,
      dizzyAnnounced: false,
    };
    shakeFlipsRef.current = [];

    if (deformRef.current.pinnedEdge) {
      edgeHoldRef.current = {
        edge: deformRef.current.pinnedEdge,
        enteredAt: now,
        reactedEdge: deformRef.current.pinnedEdge,
        captureBias: 0,
      };
    }

    setIsDragging(true);
    transitionState('surprised', 0, true);
    deformRef.current.wobbleY = deformRef.current.pinnedEdge ? 0 : -5;
    applyDeformationToDom();
    jellyVoice.playMood('touch');
    startSqueezeHoldWatcher();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    const drag = dragStateRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;

    const dxTotal = e.clientX - drag.startX;
    const dyTotal = e.clientY - drag.startY;
    drag.movedDistance = Math.max(drag.movedDistance, Math.hypot(dxTotal, dyTotal));

    if (drag.movedDistance < 8) {
      return;
    }

    stopSqueezeHoldWatcher();
    deformRef.current.squeeze *= 0.6;
    drag.isSqueezing = false;

    const bounds = getBounds(window.innerWidth, window.innerHeight, mascotSize);
    const rawX = e.clientX - drag.offsetX;
    const rawY = e.clientY - drag.offsetY;

    let nextX = clamp(rawX, bounds.minX, bounds.maxX);
    let nextY = clamp(rawY, bounds.minY, bounds.maxY);

    const now = performance.now();
    const dt = Math.max(8, now - drag.lastTime);
    const instVx = ((e.clientX - drag.lastX) / dt) * 16;
    const instVy = ((e.clientY - drag.lastY) / dt) * 16;

    // Detect shaking via rapid direction reversals
    const dot = drag.vx * instVx + drag.vy * instVy;
    const instSpeed = Math.hypot(instVx, instVy);
    if (drag.movedDistance > 16 && dot < -28 && instSpeed > 7) {
      shakeFlipsRef.current = shakeFlipsRef.current.filter((item) => now - item.ts < 680);
      shakeFlipsRef.current.push({ ts: now, vx: instVx, vy: instVy });
      if (shakeFlipsRef.current.length >= 3 && !drag.dizzyAnnounced) {
        drag.dizzyAnnounced = true;
        sessionMemRef.current.shakeCount += 1;
        sessionMemRef.current.lastInteractionType = 'shake';
        const dLine = pickFreshLine(SHAKE_DIZZY_REACTIONS, sessionMemRef.current.recentLineIds);
        presentLine(dLine, 8500, true);
      }
    }

    drag.vx = drag.vx * 0.42 + clamp(instVx, -36, 36) * 0.58;
    drag.vy = drag.vy * 0.42 + clamp(instVy, -36, 36) * 0.58;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    drag.lastTime = now;

    // Strong Magnetic Snap-to-Edge + True Wall Normal Compression Physics
    const ADHESION_CAPTURE = 24;
    const ADHESION_PEEL = 48;

    let activeEdge: PinnedEdge | null = deformRef.current.pinnedEdge;
    if (!activeEdge) {
      activeEdge = detectEdge(rawX, rawY, bounds, ADHESION_CAPTURE);
      if (activeEdge) {
        const initPullAway =
          activeEdge === 'left'
            ? Math.max(0, rawX - bounds.minX)
            : activeEdge === 'right'
            ? Math.max(0, bounds.maxX - rawX)
            : activeEdge === 'top'
            ? Math.max(0, rawY - bounds.minY)
            : Math.max(0, bounds.maxY - rawY);
        edgeHoldRef.current = {
          edge: activeEdge,
          enteredAt: now,
          reactedEdge: edgeHoldRef.current.reactedEdge,
          captureBias: initPullAway,
        };
      }
    }

    if (activeEdge) {
      let peeledOff = false;
      let pressX = 0;
      let pressY = 0;
      let peelX = 0;
      let peelY = 0;

      if (activeEdge === 'left') {
        if (rawX <= bounds.minX) {
          edgeHoldRef.current.captureBias = 0;
          nextX = bounds.minX;
          pressX = computeWallPressure(rawX - bounds.minX);
        } else {
          const rawAway = rawX - bounds.minX;
          edgeHoldRef.current.captureBias = Math.min(edgeHoldRef.current.captureBias, rawAway);
          const pullAway = Math.max(0, rawAway - edgeHoldRef.current.captureBias);
          if (pullAway <= ADHESION_PEEL) {
            nextX = bounds.minX;
            peelX = pullAway;
          } else {
            peeledOff = true;
          }
        }
        if (!peeledOff) {
          if (rawY < bounds.minY) pressY = computeWallPressure(rawY - bounds.minY);
          else if (rawY > bounds.maxY) pressY = computeWallPressure(rawY - bounds.maxY);
        }
      } else if (activeEdge === 'right') {
        if (rawX >= bounds.maxX) {
          edgeHoldRef.current.captureBias = 0;
          nextX = bounds.maxX;
          pressX = computeWallPressure(rawX - bounds.maxX);
        } else {
          const rawAway = bounds.maxX - rawX;
          edgeHoldRef.current.captureBias = Math.min(edgeHoldRef.current.captureBias, rawAway);
          const pullAway = Math.max(0, rawAway - edgeHoldRef.current.captureBias);
          if (pullAway <= ADHESION_PEEL) {
            nextX = bounds.maxX;
            peelX = -pullAway;
          } else {
            peeledOff = true;
          }
        }
        if (!peeledOff) {
          if (rawY < bounds.minY) pressY = computeWallPressure(rawY - bounds.minY);
          else if (rawY > bounds.maxY) pressY = computeWallPressure(rawY - bounds.maxY);
        }
      } else if (activeEdge === 'top') {
        if (rawY <= bounds.minY) {
          edgeHoldRef.current.captureBias = 0;
          nextY = bounds.minY;
          pressY = computeWallPressure(rawY - bounds.minY);
        } else {
          const rawAway = rawY - bounds.minY;
          edgeHoldRef.current.captureBias = Math.min(edgeHoldRef.current.captureBias, rawAway);
          const pullAway = Math.max(0, rawAway - edgeHoldRef.current.captureBias);
          if (pullAway <= ADHESION_PEEL) {
            nextY = bounds.minY;
            peelY = pullAway;
          } else {
            peeledOff = true;
          }
        }
        if (!peeledOff) {
          if (rawX < bounds.minX) pressX = computeWallPressure(rawX - bounds.minX);
          else if (rawX > bounds.maxX) pressX = computeWallPressure(rawX - bounds.maxX);
        }
      } else if (activeEdge === 'bottom') {
        if (rawY >= bounds.maxY) {
          edgeHoldRef.current.captureBias = 0;
          nextY = bounds.maxY;
          pressY = computeWallPressure(rawY - bounds.maxY);
        } else {
          const rawAway = bounds.maxY - rawY;
          edgeHoldRef.current.captureBias = Math.min(edgeHoldRef.current.captureBias, rawAway);
          const pullAway = Math.max(0, rawAway - edgeHoldRef.current.captureBias);
          if (pullAway <= ADHESION_PEEL) {
            nextY = bounds.maxY;
            peelY = -pullAway;
          } else {
            peeledOff = true;
          }
        }
        if (!peeledOff) {
          if (rawX < bounds.minX) pressX = computeWallPressure(rawX - bounds.minX);
          else if (rawX > bounds.maxX) pressX = computeWallPressure(rawX - bounds.maxX);
        }
      }

      if (!peeledOff) {
        // Transfer primary edge cleanly if pushed significantly further into adjacent corner edge
        const pushX = rawX < bounds.minX ? bounds.minX - rawX : rawX > bounds.maxX ? rawX - bounds.maxX : 0;
        const pushY = rawY < bounds.minY ? bounds.minY - rawY : rawY > bounds.maxY ? rawY - bounds.maxY : 0;
        if (pushY > pushX + 24 && (activeEdge === 'left' || activeEdge === 'right')) {
          activeEdge = rawY < bounds.minY ? 'top' : 'bottom';
          edgeHoldRef.current.captureBias = 0;
        } else if (pushX > pushY + 24 && (activeEdge === 'top' || activeEdge === 'bottom')) {
          activeEdge = rawX < bounds.minX ? 'left' : 'right';
          edgeHoldRef.current.captureBias = 0;
        }

        const peelMag = Math.hypot(peelX, peelY);
        const pressMag = Math.hypot(pressX, pressY);

        deformRef.current.pinnedEdge = activeEdge;
        deformRef.current.pressX = pressX;
        deformRef.current.pressY = pressY;
        deformRef.current.peelX = peelX;
        deformRef.current.peelY = peelY;
        deformRef.current.squeeze = 0;
        deformRef.current.wobbleX = 0;
        deformRef.current.wobbleY = 0;
        deformRef.current.lagX =
          activeEdge === 'left' || activeEdge === 'right' ? 0 : clamp(-drag.vx * 0.42, -9, 9);
        deformRef.current.lagY =
          activeEdge === 'top' || activeEdge === 'bottom' ? 0 : clamp(-drag.vy * 0.42, -9, 9);
        deformRef.current.jitterX =
          peelMag > 34 && (activeEdge === 'left' || activeEdge === 'right')
            ? (Math.random() - 0.5) * 1.4
            : 0;
        deformRef.current.jitterY =
          peelMag > 34 && (activeEdge === 'top' || activeEdge === 'bottom')
            ? (Math.random() - 0.5) * 1.4
            : 0;

        if (peelMag > 30) {
          transitionState('stretched', 0, true);
          jellyVoice.playMood('stretch', peelMag / ADHESION_PEEL);
          if (!drag.stretchedAnnounced) {
            drag.stretchedAnnounced = true;
            sessionMemRef.current.stretchCount += 1;
            sessionMemRef.current.lastInteractionType = 'stretch';
            const sLine = pickFreshLine(STRETCH_TENSION_REACTIONS, sessionMemRef.current.recentLineIds);
            presentLine(sLine, 8500, true, peelMag / ADHESION_PEEL);
          }
        } else if (pressMag > 0.65) {
          transitionState('squished', 0, true);
        } else if (arivaStateRef.current === 'stretched' || arivaStateRef.current === 'squished') {
          transitionState('shy', 2200, true);
        }

        setPinnedEdge((prev) => (prev === activeEdge ? prev : activeEdge));

        if (edgeHoldRef.current.edge !== activeEdge) {
          edgeHoldRef.current = {
            edge: activeEdge,
            enteredAt: now,
            reactedEdge: edgeHoldRef.current.reactedEdge,
            captureBias: edgeHoldRef.current.captureBias,
          };
        } else if (
          edgeHoldRef.current.reactedEdge !== activeEdge &&
          now - edgeHoldRef.current.enteredAt > 95
        ) {
          edgeHoldRef.current.reactedEdge = activeEdge;
          triggerCuteEdgePin(activeEdge);
        }
      } else {
        // Intentional strong pull past ADHESION_PEEL -> smooth suction pop into free air
        activeEdge = null;
        deformRef.current.pinnedEdge = null;
        deformRef.current.pressX = 0;
        deformRef.current.pressY = 0;
        deformRef.current.peelX = 0;
        deformRef.current.peelY = 0;
        deformRef.current.jitterX = 0;
        deformRef.current.jitterY = 0;
        deformRef.current.wobbleX = 0;
        deformRef.current.wobbleY = 0;
        drag.vx *= 0.25;
        drag.vy *= 0.25;
        drag.stretchedAnnounced = false;
        setPinnedEdge(null);
        edgeHoldRef.current = { edge: null, enteredAt: 0, reactedEdge: null, captureBias: 0 };
        if (Math.random() < 0.45) {
          const snapLine = pickFreshLine(SNAPBACK_REACTIONS, sessionMemRef.current.recentLineIds);
          presentLine(snapLine, 8000, true);
        } else {
          transitionState('surprised', 1100, true);
          jellyVoice.playMood('snapback', 0.85);
        }
        posRef.current = { x: nextX, y: nextY };
        applyDeformationToDom();
        return;
      }
    }

    if (!activeEdge) {
      deformRef.current.pinnedEdge = null;
      deformRef.current.pressX = 0;
      deformRef.current.pressY = 0;
      deformRef.current.peelX = 0;
      deformRef.current.peelY = 0;
      deformRef.current.squeeze = 0;
      deformRef.current.jitterX = 0;
      deformRef.current.jitterY = 0;
      deformRef.current.lagX = clamp(-drag.vx * 0.68, -14, 14);
      deformRef.current.lagY = clamp(-drag.vy * 0.68, -14, 14);
      deformRef.current.wobbleX = clamp(Math.abs(drag.vx) * 0.45 - Math.abs(drag.vy) * 0.25, -8, 10);
      deformRef.current.wobbleY = clamp(Math.abs(drag.vy) * 0.45 - Math.abs(drag.vx) * 0.25, -8, 10);
      setPinnedEdge((prev) => (prev === null ? prev : null));
      edgeHoldRef.current = { edge: null, enteredAt: 0, reactedEdge: null, captureBias: 0 };

      const speed = Math.hypot(drag.vx, drag.vy);
      if (drag.movedDistance > 16 && speed > 2.8) {
        sessionMemRef.current.lastInteractionType = 'drag';
        jellyVoice.playMood('drag', clamp(speed / 12, 0.85, 1.45));
      }
    }

    posRef.current = { x: nextX, y: nextY };
    applyDeformationToDom();
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);

    const drag = dragStateRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;

    drag.active = false;
    drag.pointerId = null;
    stopSqueezeHoldWatcher();
    setIsDragging(false);
    sessionMemRef.current.lastInteractionAt = Date.now();

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    // Release from stationary long-press squeeze
    if (drag.isSqueezing || deformRef.current.squeeze > 0.22) {
      springVelRef.current.squeeze = -0.14;
      deformRef.current.wobbleY = -12;
      transitionState('rebounding', 1300, true);
      jellyVoice.playMood('snapback');
      startDeformSpringLoop();
      return;
    }

    // Tap (short press without drag) -> stay strictly anchored in place
    if (drag.movedDistance < 8) {
      deformRef.current = {
        pressX: 0,
        pressY: 0,
        peelX: 0,
        peelY: 0,
        squeeze: 0,
        wobbleX: 0,
        wobbleY: 0,
        lagX: 0,
        lagY: 0,
        jitterX: 0,
        jitterY: 0,
        pinnedEdge: deformRef.current.pinnedEdge,
      };
      applyDeformationToDom();
      handleCharacterTap();
      return;
    }

    // Release while dizzy from shaking -> lingering wobble recovery
    if (drag.dizzyAnnounced) {
      deformRef.current.wobbleX = 10;
      startDeformSpringLoop(false);
      transitionState('dizzy', 2400, true);
      return;
    }

    // Release while adhered to an edge OR within magnetic snap zone -> flush lock & zero bounce!
    const bounds = getBounds(window.innerWidth, window.innerHeight, mascotSize);
    const releaseSpeed = Math.hypot(drag.vx, drag.vy);
    const activelyPinned = deformRef.current.pinnedEdge;
    const nearbyEdge = detectEdge(posRef.current.x, posRef.current.y, bounds, 26);
    const releaseEdge = activelyPinned ?? (releaseSpeed < 16 ? nearbyEdge : null);

    if (releaseEdge) {
      posRef.current = {
        x:
          releaseEdge === 'left'
            ? bounds.minX
            : releaseEdge === 'right'
            ? bounds.maxX
            : clamp(posRef.current.x, bounds.minX, bounds.maxX),
        y:
          releaseEdge === 'top'
            ? bounds.minY
            : releaseEdge === 'bottom'
            ? bounds.maxY
            : clamp(posRef.current.y, bounds.minY, bounds.maxY),
      };
      velRef.current = { vx: 0, vy: 0 };
      deformRef.current.wobbleX = 0;
      deformRef.current.wobbleY = 0;
      deformRef.current.lagX = 0;
      deformRef.current.lagY = 0;
      deformRef.current.jitterX = 0;
      deformRef.current.jitterY = 0;
      deformRef.current.pinnedEdge = releaseEdge;
      applyDeformationToDom();
      startDeformSpringLoop(true);
      syncBubblePlacementFromPos();

      const snapAxis: 'x' | 'y' = releaseEdge === 'left' || releaseEdge === 'right' ? 'x' : 'y';
      if (releaseSpeed > 3.2) {
        triggerImpactVibration(snapAxis, 520);
      }

      if (edgeHoldRef.current.reactedEdge !== releaseEdge) {
        edgeHoldRef.current.reactedEdge = releaseEdge;
        triggerCuteEdgePin(releaseEdge);
      } else {
        setPinnedEdge(releaseEdge);
        transitionState('shy', 2300, true);
      }
      return;
    }

    // Physics throw in open air!
    deformRef.current.pinnedEdge = null;
    setPinnedEdge(null);
    edgeHoldRef.current = { edge: null, enteredAt: 0, reactedEdge: null, captureBias: 0 };
    sessionMemRef.current.throwCount += 1;
    sessionMemRef.current.lastInteractionType = 'throw';
    velRef.current = {
      vx: clamp(drag.vx, -32, 32),
      vy: clamp(drag.vy, -32, 32),
    };
    transitionState('thrown', 0, true);
    jellyVoice.playMood('throw');
    startDeformSpringLoop();
    startPhysicsGlide('throw');
  };

  const isLight = theme === 'light';
  const bodyColors = isLight
    ? {
        core: '#BAE6FD',
        mid: '#0EA5E9',
        edge: '#0B4A7E',
        rim: 'rgba(15, 76, 129, 0.42)',
        cheek: 'rgba(244, 114, 182, 0.48)',
      }
    : {
        core: '#E0F2FE',
        mid: '#38BDF8',
        edge: '#0369A1',
        rim: 'rgba(186, 230, 253, 0.62)',
        cheek: 'rgba(244, 114, 182, 0.52)',
      };

  const motionOrigin =
    pinnedEdge === 'left'
      ? 'left center'
      : pinnedEdge === 'right'
      ? 'right center'
      : pinnedEdge === 'top'
      ? 'center top'
      : pinnedEdge === 'bottom'
      ? 'center bottom'
      : 'center center';

  const motionClass =
    isDragging || arivaState === 'stretched' || arivaState === 'squished' || arivaState === 'thrown'
      ? ''
      : impactPulse !== null
      ? impactPulse.axis === 'x'
        ? 'ariva-impact-vibrate-x'
        : 'ariva-impact-vibrate-y'
      : arivaState === 'dizzy'
      ? 'ariva-dizzy-sway'
      : arivaState === 'cartoon_angry'
      ? 'ariva-angry-tremble'
      : arivaState === 'impact'
      ? pinnedEdge === 'left' || pinnedEdge === 'right'
        ? 'ariva-impact-vibrate-x'
        : 'ariva-impact-vibrate-y'
      : pinnedEdge !== null
      ? 'ariva-edge-rest'
      : arivaState === 'shy'
      ? 'ariva-shy-wiggle'
      : 'jelly-breath';

  const leftHandAnim =
    pinnedEdge === 'right' || arivaState === 'seeking_attention' ? 'balloon-hand-wave' : 'balloon-hand-left';
  const rightHandAnim =
    pinnedEdge === 'left' || arivaState === 'seeking_attention' ? 'balloon-hand-wave' : 'balloon-hand-right';

  const bubbleVerticalClass =
    bubblePlacement.vertical === 'bottom' ? 'bottom-full mb-2.5' : 'top-full mt-2.5';

  return (
    <div
      ref={containerRef}
      style={{
        left: 0,
        top: 0,
        width: `${mascotSize}px`,
        height: `${mascotSize}px`,
      }}
      className={`fixed z-30 select-none transition-opacity duration-200 pointer-events-none ${
        isObstructedByModal || !isPageVisible ? 'opacity-0 jelly-paused' : 'opacity-100'
      }`}
    >
      {/* Floating Speech Bubble (Auto-positioned inside viewport, ZERO control buttons) */}
      {isBubbleOpen && currentLine && !isObstructedByModal && (
        <aside
          role="status"
          aria-live="polite"
          dir={dir}
          style={{
            left: `${Math.round(bubblePlacement.offsetX)}px`,
            width: `${Math.round(bubblePlacement.width)}px`,
          }}
          className={`jelly-bubble-in pointer-events-none absolute ${bubbleVerticalClass} rounded-2xl border-2 border-[var(--border-gold-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-md p-3.5 shadow-xl`}
        >
          <p className="text-[11px] font-black tracking-wide text-[var(--gold-text)] mb-1">
            {isAr ? 'أريفا · ARIVA' : 'ARIVA · Royal Balloon'}
          </p>
          <p className="text-xs sm:text-[13px] leading-relaxed text-[var(--text-primary)] font-bold">
            {isAr ? currentLine.ar : currentLine.en}
          </p>
        </aside>
      )}

      {/* Draggable & Physically Deformable Balloon Hitbox (Zero Hide/Mute Controls) */}
      <div
        role="button"
        tabIndex={0}
        aria-label={
          isAr
            ? 'أريفا — المس أو اضغط مطولاً أو اسحب أو هز للتفاعل'
            : 'ARIVA — tap, squeeze, drag, stretch, shake, or throw to play'
        }
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleCharacterTap();
          }
        }}
        style={{ touchAction: 'none' }}
        className={`group relative w-full h-full flex items-center justify-center rounded-full focus-visible:outline-none ${
          isObstructedByModal || !isPageVisible ? 'pointer-events-none' : 'pointer-events-auto'
        } ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      >
        {/* Ground Shadow Layer */}
        <div
          aria-hidden="true"
          className={`jelly-shadow-pulse absolute -bottom-1.5 w-10/12 h-2.5 rounded-full bg-black/40 blur-[4px] pointer-events-none transition-transform duration-150 ${
            isDragging || arivaState === 'thrown' || pinnedEdge !== null ? 'scale-75 opacity-20' : ''
          }`}
        />

        {/* Hop + State Motion + Edge-Flush Wrappers */}
        <div
          key={hopKey}
          className={`w-full h-full flex items-center justify-center ${
            hopKey > 0 ? 'jelly-hop' : ''
          }`}
        >
          <div
            ref={svgWrapRef}
            className="w-full h-full transition-transform duration-150 ease-out"
          >
            <div
              ref={impactAnimRef}
              style={{ transformOrigin: motionOrigin }}
              className={`w-full h-full ${motionClass}`}
            >
              <svg
                viewBox="0 0 100 116"
                className="w-full h-full drop-shadow-[0_12px_20px_rgba(14,165,233,0.38)] overflow-visible"
                aria-hidden="true"
              >
              <defs>
                <radialGradient id="jellyBodyGrad" cx="35%" cy="28%" r="70%">
                  <stop offset="0%" stopColor={bodyColors.core} stopOpacity="0.99" />
                  <stop offset="52%" stopColor={bodyColors.mid} stopOpacity="0.96" />
                  <stop offset="100%" stopColor={bodyColors.edge} stopOpacity="1" />
                </radialGradient>

                <radialGradient id="balloonHandGrad" cx="32%" cy="28%" r="72%">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
                  <stop offset="48%" stopColor={bodyColors.core} stopOpacity="0.98" />
                  <stop offset="100%" stopColor={bodyColors.mid} stopOpacity="1" />
                </radialGradient>

                <linearGradient id="jellyCrownGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#FEF08A" />
                  <stop offset="52%" stopColor="#E9C46A" />
                  <stop offset="100%" stopColor="#B45309" />
                </linearGradient>
              </defs>

              {/* Swaying Balloon String (Lags organically with mass inertia) */}
              <g ref={stringGroupRef} className="pointer-events-none">
                <g className="balloon-string-sway">
                  <path
                    d="M 50 90 C 46 96 54 102 48 109 C 46 112 49 114 51 115"
                    fill="none"
                    stroke="#E9C46A"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                  <circle cx="51" cy="115" r="2.2" fill="#FEF08A" stroke="#B45309" strokeWidth="0.8" />
                </g>
              </g>

              {/* Tied Rubber Balloon Knot */}
              <g ref={knotGroupRef}>
                <path
                  d="M 45 82 L 55 82 L 58 89 C 53 91 47 91 42 89 Z"
                  fill={bodyColors.edge}
                  stroke={bodyColors.rim}
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
                <ellipse
                  cx="50"
                  cy="83.5"
                  rx="6.2"
                  ry="2.2"
                  fill={bodyColors.mid}
                  stroke={bodyColors.rim}
                  strokeWidth="1"
                />
              </g>

              {/* Cheeky Tilted Royal Mini Crown */}
              <g ref={crownGroupRef} transform="translate(51, 11) rotate(-7)">
                <path
                  d="M -11 6 L -14 -5 L -5 1 L 0 -8 L 5 1 L 14 -5 L 11 6 Z"
                  fill="url(#jellyCrownGrad)"
                  stroke="#FEF9C3"
                  strokeWidth="0.9"
                  strokeLinejoin="round"
                />
                <circle cx="0" cy="-1.5" r="1.8" fill="#38BDF8" />
              </g>

              {/* Real Cubic Bezier Deformable Balloon Body Silhouette */}
              <path
                ref={bodyPathRef}
                d="M 50 14 C 75 14 89 30 87 52 C 85 71 67 83 50 83 C 33 83 15 71 13 52 C 11 30 25 14 50 14 Z"
                fill="url(#jellyBodyGrad)"
                stroke={bodyColors.rim}
                strokeWidth="1.8"
              />

              <path
                ref={bottomSheenRef}
                d="M 28 70 Q 50 81 72 70"
                fill="none"
                stroke="#BAE6FD"
                strokeOpacity="0.48"
                strokeWidth="2.4"
                strokeLinecap="round"
              />

              {/* Face Group (Eyes, Specular, Blush, Mouth) follows body distortion */}
              <g ref={faceGroupRef}>
                {/* Glossy Latex Specular */}
                <path
                  d="M 24 36 C 26 24 38 19 46 21 C 41 25 32 32 29 42 C 25 43 23 40 24 36 Z"
                  fill="#FFFFFF"
                  fillOpacity="0.68"
                />
                <circle cx="24" cy="48" r="2.6" fill="#FFFFFF" fillOpacity="0.75" />

                {/* Rosy Blush */}
                <ellipse
                  cx="29"
                  cy="56"
                  rx={
                    expression === 'shy' || expression === 'loving' || expression === 'pout' || pinnedEdge
                      ? 6.6
                      : 5.2
                  }
                  ry={
                    expression === 'shy' || expression === 'loving' || expression === 'pout' || pinnedEdge
                      ? 3.9
                      : 3
                  }
                  fill={bodyColors.cheek}
                  className={expression === 'pout' ? 'ariva-cheek-puff' : ''}
                />
                <ellipse
                  cx="71"
                  cy="56"
                  rx={
                    expression === 'shy' || expression === 'loving' || expression === 'pout' || pinnedEdge
                      ? 6.6
                      : 5.2
                  }
                  ry={
                    expression === 'shy' || expression === 'loving' || expression === 'pout' || pinnedEdge
                      ? 3.9
                      : 3
                  }
                  fill={bodyColors.cheek}
                  className={expression === 'pout' ? 'ariva-cheek-puff' : ''}
                />
                {expression === 'pout' && (
                  <>
                    <path d="M 22 53 Q 20 56 23 59" fill="none" stroke="#06101B" strokeWidth="1.5" strokeLinecap="round" opacity="0.45" />
                    <path d="M 78 53 Q 80 56 77 59" fill="none" stroke="#06101B" strokeWidth="1.5" strokeLinecap="round" opacity="0.45" />
                  </>
                )}

                {/* Expressive Cartoon Eyes + Brows */}
                <g
                  ref={pupilsRef}
                  className={
                    expression === 'sleepy' || expression === 'dizzy' || expression === 'yawn'
                      ? ''
                      : 'jelly-eye-blink'
                  }
                >
                  {expression === 'dizzy' ? (
                    <>
                      <path
                        d="M 32 46 C 35 41 42 44 39 50 C 37 54 31 51 34 47"
                        fill="none"
                        stroke="#06101B"
                        strokeWidth="2.6"
                        strokeLinecap="round"
                      />
                      <path
                        d="M 60 46 C 63 41 70 44 67 50 C 65 54 59 51 62 47"
                        fill="none"
                        stroke="#06101B"
                        strokeWidth="2.6"
                        strokeLinecap="round"
                      />
                    </>
                  ) : expression === 'stretched' || expression === 'squished' ? (
                    <>
                      {/* Tightly strained > < comic eyes + comic sweat bead */}
                      <path
                        d="M 30 43 L 40 48 L 30 53"
                        fill="none"
                        stroke="#06101B"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M 70 43 L 60 48 L 70 53"
                        fill="none"
                        stroke="#06101B"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M 77 35 Q 80 39.5 77 42 Q 74 39.5 77 35 Z"
                        fill="#E0F2FE"
                        stroke="#0369A1"
                        strokeWidth="0.9"
                      />
                    </>
                  ) : expression === 'angry' ? (
                    <>
                      <path d="M 27 38 L 42 45" stroke="#06101B" strokeWidth="3.1" strokeLinecap="round" />
                      <path d="M 73 38 L 58 45" stroke="#06101B" strokeWidth="3.1" strokeLinecap="round" />
                      <ellipse cx="36" cy="49" rx="4.6" ry="3.8" fill="#06101B" />
                      <ellipse cx="64" cy="49" rx="4.6" ry="3.8" fill="#06101B" />
                      <circle cx="35" cy="47.8" r="1.4" fill="#FCA5A5" />
                      <circle cx="63" cy="47.8" r="1.4" fill="#FCA5A5" />
                    </>
                  ) : expression === 'wink' ? (
                    <>
                      <path d="M 29 37 Q 35 34 41 37" fill="none" stroke="#06101B" strokeWidth="2.1" strokeLinecap="round" />
                      <ellipse cx="36" cy="47" rx="4.9" ry="5.8" fill="#06101B" />
                      <circle cx="34.4" cy="44.5" r="2" fill="#FFFFFF" />
                      <circle cx="37.8" cy="49" r="1" fill="#FFFFFF" fillOpacity="0.75" />
                      <path
                        d="M 57 48 Q 64 40.5 71 48"
                        fill="none"
                        stroke="#06101B"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                      />
                      <circle cx="69" cy="41.5" r="1.4" fill="#FEF08A" />
                    </>
                  ) : expression === 'smirk' ? (
                    <>
                      {/* Cocked cool brows + half-lidded confident eyes */}
                      <path d="M 29 38 Q 36 35.5 42 39.5" fill="none" stroke="#06101B" strokeWidth="2.3" strokeLinecap="round" />
                      <path d="M 58 41.5 L 71 39.5" fill="none" stroke="#06101B" strokeWidth="2.3" strokeLinecap="round" />
                      <line x1="29" y1="44.5" x2="43" y2="44.5" stroke="#06101B" strokeWidth="2.6" strokeLinecap="round" />
                      <line x1="57" y1="44.5" x2="71" y2="44.5" stroke="#06101B" strokeWidth="2.6" strokeLinecap="round" />
                      <ellipse cx="37" cy="48.5" rx="3.9" ry="3.4" fill="#06101B" />
                      <ellipse cx="65" cy="48.5" rx="3.9" ry="3.4" fill="#06101B" />
                      <circle cx="35.8" cy="47.2" r="1.3" fill="#FFFFFF" />
                      <circle cx="63.8" cy="47.2" r="1.3" fill="#FFFFFF" />
                    </>
                  ) : expression === 'starry' ? (
                    <>
                      {/* Wide starry-eyed awe with animated 4-point star sparkles */}
                      <path d="M 29 37 Q 36 33 42 37" fill="none" stroke="#06101B" strokeWidth="2.2" strokeLinecap="round" />
                      <path d="M 58 37 Q 64 33 71 37" fill="none" stroke="#06101B" strokeWidth="2.2" strokeLinecap="round" />
                      <ellipse cx="36" cy="47" rx="5.5" ry="6.2" fill="#06101B" />
                      <ellipse cx="64" cy="47" rx="5.5" ry="6.2" fill="#06101B" />
                      <path
                        d="M 36 42.2 L 37.3 45.7 L 40.8 47 L 37.3 48.3 L 36 51.8 L 34.7 48.3 L 31.2 47 L 34.7 45.7 Z"
                        fill="#FEF08A"
                        className="ariva-star-twinkle"
                      />
                      <path
                        d="M 64 42.2 L 65.3 45.7 L 68.8 47 L 65.3 48.3 L 64 51.8 L 62.7 48.3 L 59.2 47 L 62.7 45.7 Z"
                        fill="#FEF08A"
                        className="ariva-star-twinkle"
                      />
                    </>
                  ) : expression === 'daydream' ? (
                    <>
                      {/* Soft wistful dreamy brows & upturned crescent eyes */}
                      <path d="M 29 38 Q 36 36 42 38" fill="none" stroke="#06101B" strokeWidth="2" strokeLinecap="round" opacity="0.8" />
                      <path d="M 58 38 Q 64 36 71 38" fill="none" stroke="#06101B" strokeWidth="2" strokeLinecap="round" opacity="0.8" />
                      <ellipse cx="36" cy="46.5" rx="4.6" ry="5.2" fill="#06101B" />
                      <ellipse cx="64" cy="46.5" rx="4.6" ry="5.2" fill="#06101B" />
                      <circle cx="37.4" cy="44" r="2" fill="#FFFFFF" />
                      <circle cx="65.4" cy="44" r="2" fill="#FFFFFF" />
                      <circle cx="34.5" cy="48.5" r="1.1" fill="#BAE6FD" />
                      <circle cx="62.5" cy="48.5" r="1.1" fill="#BAE6FD" />
                    </>
                  ) : expression === 'yawn' ? (
                    <>
                      {/* Squeezed shut sleepy yawn eyes */}
                      <path d="M 29 46.5 Q 36 51.5 43 46.5" fill="none" stroke="#06101B" strokeWidth="2.8" strokeLinecap="round" />
                      <path d="M 57 46.5 Q 64 51.5 71 46.5" fill="none" stroke="#06101B" strokeWidth="2.8" strokeLinecap="round" />
                      <path d="M 30 40.5 Q 36 42.5 42 40" fill="none" stroke="#06101B" strokeWidth="1.9" strokeLinecap="round" opacity="0.7" />
                      <path d="M 58 40 Q 64 42.5 70 40.5" fill="none" stroke="#06101B" strokeWidth="1.9" strokeLinecap="round" opacity="0.7" />
                    </>
                  ) : expression === 'pout' ? (
                    <>
                      {/* Slanted pouting brows + big glossy sulky eyes */}
                      <path d="M 28 39 L 41 43.5" fill="none" stroke="#06101B" strokeWidth="2.4" strokeLinecap="round" />
                      <path d="M 72 39 L 59 43.5" fill="none" stroke="#06101B" strokeWidth="2.4" strokeLinecap="round" />
                      <ellipse cx="36" cy="48.5" rx="4.7" ry="5.1" fill="#06101B" />
                      <ellipse cx="64" cy="48.5" rx="4.7" ry="5.1" fill="#06101B" />
                      <circle cx="34.5" cy="46.2" r="1.9" fill="#FFFFFF" />
                      <circle cx="62.5" cy="46.2" r="1.9" fill="#FFFFFF" />
                    </>
                  ) : expression === 'loving' || expression === 'shy' ? (
                    <>
                      <path
                        d="M 29 49 Q 36 41 43 49"
                        fill="none"
                        stroke="#06101B"
                        strokeWidth="3.1"
                        strokeLinecap="round"
                      />
                      <path
                        d="M 57 49 Q 64 41 71 49"
                        fill="none"
                        stroke="#06101B"
                        strokeWidth="3.1"
                        strokeLinecap="round"
                      />
                      <circle cx="32.5" cy="43" r="1.4" fill="#F472B6" />
                      <circle cx="67.5" cy="43" r="1.4" fill="#F472B6" />
                    </>
                  ) : expression === 'busy' ? (
                    <>
                      <line x1="29" y1="45" x2="43" y2="45" stroke="#06101B" strokeWidth="2.8" strokeLinecap="round" />
                      <line x1="57" y1="45" x2="71" y2="45" stroke="#06101B" strokeWidth="2.8" strokeLinecap="round" />
                      <circle cx="38" cy="48.5" r="3" fill="#06101B" />
                      <circle cx="66" cy="48.5" r="3" fill="#06101B" />
                    </>
                  ) : expression === 'confused' ? (
                    <>
                      <path d="M 30 37 Q 36 34 42 38" fill="none" stroke="#06101B" strokeWidth="2.2" strokeLinecap="round" />
                      <path d="M 58 39 L 70 37" fill="none" stroke="#06101B" strokeWidth="2.2" strokeLinecap="round" />
                      <path
                        d="M 32 45 C 35 41 41 43 39 48 C 37 52 32 50 34 46"
                        fill="none"
                        stroke="#06101B"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                      <ellipse cx="64" cy="47" rx="5.2" ry="6" fill="#06101B" />
                      <circle cx="62.5" cy="44.5" r="2" fill="#FFFFFF" />
                    </>
                  ) : expression === 'annoyed' ? (
                    <>
                      <path d="M 29 40 L 41 45" stroke="#06101B" strokeWidth="2.7" strokeLinecap="round" />
                      <path d="M 71 40 L 59 45" stroke="#06101B" strokeWidth="2.7" strokeLinecap="round" />
                      <ellipse cx="36" cy="49" rx="4.4" ry="3.5" fill="#06101B" />
                      <ellipse cx="64" cy="49" rx="4.4" ry="3.5" fill="#06101B" />
                      <circle cx="34.8" cy="47.8" r="1.3" fill="#FFFFFF" />
                      <circle cx="62.8" cy="47.8" r="1.3" fill="#FFFFFF" />
                    </>
                  ) : expression === 'sleepy' ? (
                    <>
                      <path d="M 30 48 Q 36 52 42 48" fill="none" stroke="#06101B" strokeWidth="2.6" strokeLinecap="round" />
                      <path d="M 58 48 Q 64 52 70 48" fill="none" stroke="#06101B" strokeWidth="2.6" strokeLinecap="round" />
                    </>
                  ) : expression === 'laughing' || expression === 'excited' ? (
                    <>
                      <path d="M 30 49 Q 36 40 42 49" fill="none" stroke="#06101B" strokeWidth="3.2" strokeLinecap="round" />
                      <path d="M 58 49 Q 64 40 70 49" fill="none" stroke="#06101B" strokeWidth="3.2" strokeLinecap="round" />
                    </>
                  ) : expression === 'surprised' ? (
                    <>
                      <path d="M 29 36 Q 36 32 42 36" fill="none" stroke="#06101B" strokeWidth="2.2" strokeLinecap="round" />
                      <path d="M 58 36 Q 64 32 71 36" fill="none" stroke="#06101B" strokeWidth="2.2" strokeLinecap="round" />
                      <ellipse cx="36" cy="46" rx="5.6" ry="6.6" fill="#06101B" />
                      <circle cx="34.2" cy="43.5" r="2.2" fill="#FFFFFF" />
                      <circle cx="38" cy="48.5" r="1" fill="#FFFFFF" fillOpacity="0.8" />
                      <ellipse cx="64" cy="46" rx="5.6" ry="6.6" fill="#06101B" />
                      <circle cx="62.2" cy="43.5" r="2.2" fill="#FFFFFF" />
                      <circle cx="66" cy="48.5" r="1" fill="#FFFFFF" fillOpacity="0.8" />
                    </>
                  ) : (
                    <>
                      {expression === 'curious' && (
                        <path d="M 29 37.5 Q 36 34 42 37.5" fill="none" stroke="#06101B" strokeWidth="2.1" strokeLinecap="round" />
                      )}
                      <ellipse
                        cx="36"
                        cy="47"
                        rx={expression === 'curious' ? 5.2 : 4.7}
                        ry={expression === 'curious' ? 6.2 : 5.6}
                        fill="#06101B"
                      />
                      <circle cx="34.4" cy="44.6" r="1.9" fill="#FFFFFF" />
                      <circle cx="37.8" cy="49" r="0.95" fill="#FFFFFF" fillOpacity="0.7" />
                      <ellipse
                        cx="64"
                        cy="47"
                        rx={expression === 'curious' ? 4.4 : 4.7}
                        ry={expression === 'curious' ? 4.9 : 5.6}
                        fill="#06101B"
                      />
                      <circle cx="62.4" cy="44.6" r="1.9" fill="#FFFFFF" />
                      <circle cx="65.8" cy="49" r="0.95" fill="#FFFFFF" fillOpacity="0.7" />
                    </>
                  )}
                </g>

                {/* Mouth + Live Lip-Sync Beat Layer */}
                {mouthOpenBeat ? (
                  <ellipse
                    cx="50"
                    cy="61"
                    rx={expression === 'annoyed' || expression === 'angry' ? 4.1 : 5}
                    ry={expression === 'laughing' || expression === 'excited' || expression === 'stretched' ? 5.6 : 4.4}
                    fill="#06101B"
                  />
                ) : expression === 'yawn' ? (
                  <ellipse cx="50" cy="61.5" rx="4.6" ry="5.8" fill="#06101B" className="ariva-yawn-pulse" />
                ) : expression === 'wink' ? (
                  <path d="M 43 59 Q 51 66 59 56" fill="none" stroke="#06101B" strokeWidth="2.7" strokeLinecap="round" />
                ) : expression === 'smirk' ? (
                  <path d="M 44 60 Q 52 62 58 56.5" fill="none" stroke="#06101B" strokeWidth="2.6" strokeLinecap="round" />
                ) : expression === 'starry' ? (
                  <>
                    <path
                      d="M 41.5 57.5 Q 50 68.5 58.5 57.5 Z"
                      fill="#06101B"
                      stroke="#06101B"
                      strokeWidth="1.4"
                      strokeLinejoin="round"
                    />
                    <ellipse cx="50" cy="62.5" rx="3.4" ry="1.8" fill="#FB7185" />
                  </>
                ) : expression === 'daydream' ? (
                  <path
                    d="M 43 59 Q 46.5 62.5 50 59.5 Q 53.5 62.5 57 59"
                    fill="none"
                    stroke="#06101B"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                ) : expression === 'pout' ? (
                  <path d="M 45 62 Q 50 58 55 62" fill="none" stroke="#06101B" strokeWidth="2.5" strokeLinecap="round" />
                ) : expression === 'stretched' ? (
                  <ellipse cx="50" cy="61" rx="4.2" ry="5.6" fill="#06101B" />
                ) : expression === 'squished' || expression === 'dizzy' ? (
                  <path
                    d="M 41 60 Q 45.5 57 50 61 Q 54.5 64 59 59"
                    fill="none"
                    stroke="#06101B"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                ) : expression === 'angry' || expression === 'annoyed' ? (
                  <path
                    d="M 41 61.5 L 45.5 58.2 L 50 61.5 L 54.5 58.2 L 59 61.5"
                    fill="none"
                    stroke="#06101B"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ) : expression === 'loving' || expression === 'shy' ? (
                  <path
                    d="M 42 58.5 Q 46 63.5 50 59.5 Q 54 63.5 58 58.5"
                    fill="none"
                    stroke="#06101B"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ) : expression === 'busy' ? (
                  <line x1="44" y1="60.5" x2="56" y2="59.5" stroke="#06101B" strokeWidth="2.4" strokeLinecap="round" />
                ) : expression === 'confused' ? (
                  <path
                    d="M 44 60.5 Q 48 57.5 51 60.5 Q 54 63.5 57 59.5"
                    fill="none"
                    stroke="#06101B"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                ) : expression === 'surprised' ? (
                  <ellipse cx="50" cy="60.5" rx="3.5" ry="4.3" fill="#06101B" />
                ) : expression === 'sleepy' ? (
                  <circle cx="50" cy="60.5" r="2.2" fill="#06101B" />
                ) : expression === 'curious' ? (
                  <path d="M 45 60 Q 50 62.5 55 58.5" fill="none" stroke="#06101B" strokeWidth="2.5" strokeLinecap="round" />
                ) : expression === 'laughing' || expression === 'excited' ? (
                  <path
                    d="M 41.5 57.5 Q 50 68.5 58.5 57.5 Z"
                    fill="#06101B"
                    stroke="#06101B"
                    strokeWidth="1.4"
                    strokeLinejoin="round"
                  />
                ) : (
                  <path d="M 43 58.5 Q 50 65.5 57 58.5" fill="none" stroke="#06101B" strokeWidth="2.6" strokeLinecap="round" />
                )}
              </g>

              {/* Cute Round Circle Hands (Follow deformation & animate playfully) */}
              <g className={leftHandAnim}>
                <circle
                  ref={leftHandCircleRef}
                  cx="10.5"
                  cy="55"
                  r="6.4"
                  fill="url(#balloonHandGrad)"
                  stroke={bodyColors.rim}
                  strokeWidth="1.5"
                />
                <circle
                  ref={leftHandSpecRef}
                  cx="8.5"
                  cy="53"
                  r="1.9"
                  fill="#FFFFFF"
                  fillOpacity="0.88"
                />
              </g>

              <g className={rightHandAnim}>
                <circle
                  ref={rightHandCircleRef}
                  cx="89.5"
                  cy="55"
                  r="6.4"
                  fill="url(#balloonHandGrad)"
                  stroke={bodyColors.rim}
                  strokeWidth="1.5"
                />
                <circle
                  ref={rightHandSpecRef}
                  cx="87.5"
                  cy="53"
                  r="1.9"
                  fill="#FFFFFF"
                  fillOpacity="0.88"
                />
              </g>
            </svg>
            </div>
          </div>
        </div>

        {/* Visual Expressive Badges */}
        {(expression === 'loving' || expression === 'shy' || expression === 'wink' || pinnedEdge !== null) && (
          <Heart
            aria-hidden="true"
            className="edge-heart-float w-4 h-4 text-pink-400 fill-pink-400 absolute -top-2.5 right-0.5 pointer-events-none drop-shadow-[0_2px_6px_rgba(244,114,182,0.65)]"
          />
        )}
        {expression === 'angry' && (
          <Flame
            aria-hidden="true"
            className="w-4 h-4 text-rose-400 fill-rose-400 absolute -top-2.5 left-0.5 pointer-events-none animate-bounce"
          />
        )}
        {(expression === 'excited' || expression === 'laughing' || expression === 'starry') && (
          <Sparkles
            aria-hidden="true"
            className="w-4 h-4 text-[var(--gold-text)] absolute -top-2 left-1 pointer-events-none animate-bounce"
          />
        )}
        {expression === 'daydream' && (
          <span
            aria-hidden="true"
            className="edge-heart-float absolute -top-2.5 left-1 text-xs font-black text-[var(--gold-text)] pointer-events-none"
          >
            ♪
          </span>
        )}
        {(expression === 'confused' || expression === 'dizzy') && (
          <span
            aria-hidden="true"
            className="absolute -top-2 right-1 text-xs font-black text-[var(--gold-text)] pointer-events-none animate-bounce"
          >
            {expression === 'dizzy' ? '🌀' : '؟'}
          </span>
        )}
        {(expression === 'sleepy' || expression === 'yawn') && (
          <span
            aria-hidden="true"
            className="absolute -top-2 right-1 text-[10px] font-bold text-[var(--text-accent)] pointer-events-none animate-pulse"
          >
            Zz
          </span>
        )}
      </div>
    </div>
  );
}
