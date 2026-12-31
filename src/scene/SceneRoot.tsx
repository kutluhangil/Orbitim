import { Suspense, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { NoToneMapping } from 'three';
import { SolarSystem } from './SolarSystem';
import { Effects } from './Effects';
import { maxPixelRatio } from '../lib/device';
import { initKtx2Loader } from '../lib/textures/ktx2';
import { useViewSettings, type RenderQuality } from './viewSettings';
import { useCaptureFrame } from './captureFrame';
import { SceneErrorBoundary } from './SceneErrorBoundary';
import { useLanguage } from '../ui/i18n';

/**
 * Scene clear colour per theme. The light value is kept off pure white on
 * purpose: after the ACES tone map it lands as a clean, bright field the bodies
 * read against, and stays below the bloom threshold so the whole frame does not
 * flare.
 */
const BACKGROUND: Record<'dark' | 'light', string> = {
  dark: '#000000',
  light: '#e7ebf1'
};

type SceneStatus = 'booting' | 'ready' | 'recovering';

function usePageVisibility(): boolean {
  const [visible, setVisible] = useState(() => document.visibilityState !== 'hidden');
  useEffect(() => {
    const update = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return visible;
}

function targetDprFor(quality: RenderQuality): number {
  const native = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  if (quality === '4k') return Math.min(3, Math.max(native, 2.5));
  if (quality === '8k') return Math.min(4, Math.max(native, 3.25));
  return maxPixelRatio;
}

/** Lowers only canvas pixel density after sustained poor frame time; assets and astronomical state stay unchanged. */
function AdaptivePixelRatio({
  quality,
  onReduced
}: {
  quality: RenderQuality;
  onReduced: (dpr: number | null) => void;
}) {
  const setDpr = useThree((state) => state.setDpr);
  const ceiling = targetDprFor(quality);
  const current = useRef(ceiling);
  const samples = useRef<number[]>([]);
  const lastChange = useRef(0);

  useEffect(() => {
    current.current = ceiling;
    samples.current = [];
    setDpr(ceiling);
    onReduced(null);
  }, [ceiling, onReduced, setDpr]);

  useFrame((_, delta) => {
    if (document.visibilityState === 'hidden') return;
    samples.current.push(delta);
    if (samples.current.length < 120) return;

    const average = samples.current.reduce((sum, sample) => sum + sample, 0) / samples.current.length;
    samples.current = [];
    const now = performance.now();
    if (now - lastChange.current < 8_000) return;

    // Sustained <42fps (or <24fps when user explicitly locked 4K/8K) triggers a gentle DPR step down.
    const floorFps = quality === 'auto' ? 42 : 24;
    if (average > 1 / floorFps && current.current > 1) {
      current.current = Math.max(1, Number((current.current - 0.25).toFixed(2)));
      setDpr(current.current);
      lastChange.current = now;
      onReduced(current.current);
      return;
    }

    if (average < 1 / 57 && current.current < ceiling) {
      current.current = Math.min(ceiling, Number((current.current + 0.25).toFixed(2)));
      setDpr(current.current);
      lastChange.current = now;
    }
  });

  return null;
}

/**
 * Renders 2 supersampled frames at 4K (3840 px) or 8K (7680 px) width when
 * requested by the UI, captures the post-processed WebGL canvas synchronously
 * before the swap, downloads a lossless PNG, and restores live DPR immediately.
 */
function CaptureBridge({ quality }: { quality: RenderQuality }) {
  const { gl, size, setDpr } = useThree();
  const pending = useCaptureFrame((s) => s.pending);
  const finishCapture = useCaptureFrame((s) => s.finishCapture);
  const stateRef = useRef<{ step: number; restoreDpr: number; preset: '4k' | '8k' } | null>(null);

  useEffect(() => {
    if (!pending) return;
    const targetLongEdge = pending === '8k' ? 7680 : 3840;
    const rawMaxBuffer = Number(gl.getContext().getParameter(gl.getContext().MAX_RENDERBUFFER_SIZE) || 8192);
    const maxEdge = Math.max(size.width, size.height);
    const maxAllowedDpr = Math.max(1, (rawMaxBuffer - 64) / Math.max(1, maxEdge));
    const desiredDpr = Math.min(maxAllowedDpr, Math.max(1, targetLongEdge / Math.max(1, size.width)));

    stateRef.current = { step: 0, restoreDpr: targetDprFor(quality), preset: pending };
    setDpr(desiredDpr);
  }, [gl, pending, quality, setDpr, size.height, size.width]);

  useFrame(() => {
    const job = stateRef.current;
    if (!job) return;
    job.step += 1;
    // Wait two rendered frames after setDpr so EffectComposer & sphere LOD buffers resize cleanly.
    if (job.step < 3) return;
    stateRef.current = null;

    const { preset, restoreDpr } = job;
    gl.domElement.toBlob((blob) => {
      setDpr(restoreDpr);
      if (!blob) {
        finishCapture('WebGL capture produced an empty image.');
        return;
      }
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = `orbitim-${preset}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      finishCapture(null);
    }, 'image/png');
  }, 100);

  return null;
}

function ContextMonitor({ onLost, onRestored }: { onLost: () => void; onRestored: () => void }) {
  const gl = useThree((state) => state.gl);

  useEffect(() => {
    const canvas = gl.domElement;
    const lost = (event: Event) => {
      event.preventDefault();
      onLost();
    };
    canvas.addEventListener('webglcontextlost', lost, false);
    canvas.addEventListener('webglcontextrestored', onRestored, false);
    return () => {
      canvas.removeEventListener('webglcontextlost', lost, false);
      canvas.removeEventListener('webglcontextrestored', onRestored, false);
    };
  }, [gl, onLost, onRestored]);

  return null;
}

function SceneStatusNotice({ status, reducedDpr }: { status: SceneStatus; reducedDpr: number | null }) {
  const language = useLanguage((state) => state.language);
  if (status === 'ready' && reducedDpr === null) return null;
  const text = status === 'booting'
    ? (language === 'tr' ? 'Gözlemevi işleyicisi başlatılıyor…' : 'Initializing observatory renderer…')
    : status === 'recovering'
      ? (language === 'tr' ? 'WebGL sahnesi kurtarılıyor…' : 'Restoring WebGL scene…')
      : language === 'tr'
        ? `Akıcılık için piksel yoğunluğu ${reducedDpr}× olarak ayarlandı.`
        : `Rendering adjusted to ${reducedDpr}× pixel density to stay responsive.`;
  return (
    <p
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed left-1/2 top-[4.4rem] z-40 -translate-x-1/2 whitespace-nowrap rounded-full border border-sky-300/20 bg-black/70 px-3.5 py-1.5 font-mono text-[9px] uppercase tracking-[0.13em] text-sky-100/80 shadow-lg shadow-black/30 backdrop-blur-xl xl:top-[4.4rem]"
    >
      {text}
    </p>
  );
}

/** Pre-compiles scene shader programs asynchronously once mounted to eliminate first-flight stalls. */
function ShaderWarmup({ active }: { active: boolean }) {
  const { gl, scene, camera, invalidate } = useThree();
  const compiled = useRef(false);

  useEffect(() => {
    if (!active) {
      // Draw a single warm-up frame under the landing curtain so entry is instant,
      // without running two full-screen 60fps WebGL2 contexts simultaneously.
      invalidate();
      return;
    }
    if (compiled.current) return;
    compiled.current = true;
    const maybeAsync = (gl as unknown as { compileAsync?: (s: typeof scene, c: typeof camera) => Promise<void> }).compileAsync;
    if (typeof maybeAsync === 'function') {
      void maybeAsync.call(gl, scene, camera).catch(() => {
        // Shaders will compile normally on demand if parallel compile is unsupported.
      });
    }
  }, [active, camera, gl, invalidate, scene]);

  return null;
}

/**
 * WebGL host. Nothing above this component knows about three.js; nothing below
 * it touches the DOM.
 */
export function SceneRoot({ active = true }: { active?: boolean }) {
  const theme = useViewSettings((s) => s.theme);
  const renderQuality = useViewSettings((s) => s.renderQuality);
  const visible = usePageVisibility();
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<SceneStatus>('booting');
  const [reducedDpr, setReducedDpr] = useState<number | null>(null);
  const targetMaxDpr = targetDprFor(renderQuality);

  const retry = () => {
    setStatus('booting');
    setReducedDpr(null);
    setAttempt((value) => value + 1);
  };

  return (
    <SceneErrorBoundary key={attempt} onRetry={retry}>
      <Canvas
        key={attempt}
        camera={{ position: [0, 340, 720], fov: 45, near: 0.01, far: 80000 }}
        gl={{ antialias: false, powerPreference: 'high-performance' }}
        dpr={[1, targetMaxDpr]}
        frameloop={!visible ? 'never' : active ? 'always' : 'demand'}
        onCreated={({ gl }) => {
          // Tone mapping (AgX) runs inside EffectComposer (<ToneMapping />) so
          // the renderer itself stays linear until the final post-process pass.
          gl.toneMapping = NoToneMapping;
          gl.toneMappingExposure = 1.0;
          initKtx2Loader(gl);
          setStatus('ready');
        }}
      >
        <ContextMonitor onLost={() => setStatus('recovering')} onRestored={() => setStatus('ready')} />
        <AdaptivePixelRatio quality={renderQuality} onReduced={setReducedDpr} />
        <CaptureBridge quality={renderQuality} />
        <ShaderWarmup active={active} />
        <color attach="background" args={[BACKGROUND[theme]]} />
        <Suspense fallback={null}>
          <SolarSystem />
          <Effects />
        </Suspense>
      </Canvas>
      <SceneStatusNotice status={status} reducedDpr={reducedDpr} />
    </SceneErrorBoundary>
  );
}
