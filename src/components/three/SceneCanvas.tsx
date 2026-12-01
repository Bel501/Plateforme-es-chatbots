import { lazy, Suspense, useEffect, useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import type { ThemeMode } from '../../hooks/useTheme';

const Experience3D = lazy(() => import('./Experience3D'));

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function LightweightOrbFallback({ theme }: { theme: ThemeMode }) {
  const isDark = theme === 'dark';
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <div
        className={`absolute -right-20 top-24 h-80 w-80 rounded-full blur-3xl ${
          isDark
            ? 'bg-gradient-to-tr from-violet-600/35 via-blue-500/25 to-cyan-400/35'
            : 'bg-gradient-to-tr from-violet-400/25 via-blue-300/20 to-cyan-300/25'
        }`}
      />
      <div
        className={`absolute -left-24 bottom-20 h-72 w-72 rounded-full blur-3xl ${
          isDark
            ? 'bg-gradient-to-tr from-cyan-500/20 to-violet-600/25'
            : 'bg-gradient-to-tr from-cyan-300/20 to-indigo-300/20'
        }`}
      />
    </div>
  );
}

interface SceneCanvasProps {
  scrollProgressRef: React.MutableRefObject<number>;
  theme: ThemeMode;
  onReady?: () => void;
}

export default function SceneCanvas({
  scrollProgressRef,
  theme,
  onReady,
}: SceneCanvasProps) {
  const isMobile = useMediaQuery('(max-width: 767px)');
  const reducedMotion = useReducedMotion();
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);

  useEffect(() => {
    if (isMobile || reducedMotion) {
      const id = window.setTimeout(() => onReady?.(), 220);
      return () => window.clearTimeout(id);
    }
  }, [isMobile, reducedMotion, onReady]);

  if (isMobile || reducedMotion) {
    return <LightweightOrbFallback theme={theme} />;
  }

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10">
      <Canvas
        dpr={isSoftwareGl ? 1 : [1, 1.75]}
        camera={{ position: [0, 0, 6.2], fov: 45 }}
        gl={{
          antialias: !isSoftwareGl,
          alpha: true,
          powerPreference: 'high-performance',
        }}
        onCreated={() => onReady?.()}
      >
        <Suspense fallback={null}>
          <Experience3D scrollProgressRef={scrollProgressRef} theme={theme} />
        </Suspense>
      </Canvas>
      <div
        className={
          theme === 'dark'
            ? 'absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_28%,#05050A_92%)]'
            : 'absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_32%,#F6F8FC_94%)]'
        }
      />
    </div>
  );
}
