import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Float, Line } from '@react-three/drei';
import * as THREE from 'three';
import type { ThemeMode } from '../../hooks/useTheme';

const orbVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;
  varying vec3 vNormal;
  varying vec3 vPosition;
  varying float vNoise;

  float snoise(vec3 p) {
    return sin(p.x * 2.1 + uTime * 1.35) *
           cos(p.y * 2.3 - uTime * 1.05) *
           sin(p.z * 2.2 + uTime * 0.9);
  }

  void main() {
    vNormal = normalize(normalMatrix * normal);
    float noise = snoise(position * 1.65);
    float secondary = snoise(position * 3.5 + vec3(uTime * 0.35)) * 0.35;
    vNoise = noise + secondary;

    float displacement = (noise * 0.14 + secondary * 0.08) * (1.0 + uPulse * 0.7);
    vec3 newPosition = position + normal * displacement;
    vPosition = (modelViewMatrix * vec4(newPosition, 1.0)).xyz;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(newPosition, 1.0);
  }
`;

const orbFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uPulse;
  uniform float uLightMode;
  varying vec3 vNormal;
  varying vec3 vPosition;
  varying float vNoise;

  void main() {
    vec3 viewDir = normalize(-vPosition);
    float fresnel = pow(1.0 - max(dot(viewDir, vNormal), 0.0), 2.35);

    vec3 darkViolet = vec3(0.42, 0.16, 0.92);
    vec3 darkBlue = vec3(0.20, 0.48, 0.98);
    vec3 darkCyan = vec3(0.08, 0.84, 0.94);

    vec3 lightIndigo = vec3(0.24, 0.19, 0.78);
    vec3 lightCobalt = vec3(0.14, 0.36, 0.88);
    vec3 lightTeal = vec3(0.02, 0.56, 0.78);

    vec3 c1 = mix(darkViolet, lightIndigo, uLightMode);
    vec3 c2 = mix(darkBlue, lightCobalt, uLightMode);
    vec3 c3 = mix(darkCyan, lightTeal, uLightMode);

    vec3 baseColor = mix(c1, c2, smoothstep(-0.6, 0.6, vNoise));
    vec3 finalColor = mix(baseColor, c3, fresnel * 0.92 + uPulse * 0.22);

    float coreGlow = smoothstep(0.18, 1.0, fresnel) * mix(1.38, 0.95, uLightMode) + mix(0.28, 0.45, uLightMode);
    float alpha = uOpacity * mix(0.76 + fresnel * 0.24, 0.62 + fresnel * 0.32, uLightMode);
    gl_FragColor = vec4(finalColor * coreGlow, alpha);
  }
`;

interface CardTextureOptions {
  tag: string;
  title: string;
  subtitle: string;
  accentColor: string;
  bgColor?: string;
}

function createCardTexture(
  { tag, title, subtitle, accentColor, bgColor = '#0c1124' }: CardTextureOptions,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 240;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = bgColor;
    ctx.beginPath();
    ctx.roundRect(10, 10, 620, 220, 32);
    ctx.fill();

    ctx.lineWidth = 3;
    ctx.strokeStyle = accentColor;
    ctx.stroke();

    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.arc(62, 68, 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 22px Manrope, system-ui, sans-serif';
    ctx.fillText(tag, 90, 75);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 34px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(title, 50, 134);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 25px Manrope, system-ui, sans-serif';
    ctx.fillText(subtitle, 50, 182);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, maxAnisotropy);
  texture.needsUpdate = true;
  return texture;
}

const _pulsePos = new THREE.Vector3();

interface Experience3DProps {
  scrollProgressRef: React.MutableRefObject<number>;
  theme: ThemeMode;
}

export default function Experience3D({ scrollProgressRef, theme }: Experience3DProps) {
  const rootGroup = useRef<THREE.Group>(null);
  const orbGroup = useRef<THREE.Group>(null);
  const innerCoreRef = useRef<THREE.Mesh>(null);
  const ringARef = useRef<THREE.Mesh>(null);
  const ringBRef = useRef<THREE.Mesh>(null);
  const haloMesh = useRef<THREE.Mesh>(null);
  const haloMaterialRef = useRef<THREE.MeshBasicMaterial>(null);
  const networkGroup = useRef<THREE.Group>(null);
  const chatGroup = useRef<THREE.Group>(null);
  const particlesRef = useRef<THREE.Points>(null);
  const pulseRefs = useRef<Array<THREE.Mesh | null>>([]);

  const { camera, pointer, gl } = useThree();
  const isLight = theme === 'light';

  const orbUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uOpacity: { value: 1 },
      uLightMode: { value: isLight ? 1 : 0 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useEffect(() => {
    orbUniforms.uLightMode.value = isLight ? 1 : 0;
  }, [isLight, orbUniforms]);

  const networkData = useMemo(() => {
    const nodes: [number, number, number][] = [
      [0, 0, 0],
      [-2.15, 1.05, -0.4],
      [2.05, 1.25, 0.3],
      [-1.75, -1.15, 0.55],
      [1.95, -0.95, -0.35],
      [0.12, 1.85, -0.85],
      [0.0, -1.85, 0.2],
      [3.05, 0.12, -0.75],
      [-2.95, -0.1, 0.4],
    ];

    const vectors = nodes.map((n) => new THREE.Vector3(...n));

    const edges: [number, number][] = [
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 4],
      [0, 5],
      [0, 6],
      [1, 5],
      [5, 2],
      [2, 7],
      [4, 7],
      [1, 8],
      [3, 8],
      [3, 6],
      [6, 4],
    ];

    const pulseEdges = [0, 1, 2, 7, 10];
    return { nodes, vectors, edges, pulseEdges };
  }, []);

  const chatTextures = useMemo(() => {
    const maxAniso = gl.capabilities.getMaxAnisotropy();
    return {
      whatsapp: createCardTexture(
        {
          tag: 'WHATSAPP BUSINESS · FR / AR',
          title: 'Commande #4821 en route',
          subtitle: 'Livraison prévue demain 10h30',
          accentColor: '#22c55e',
        },
        maxAniso
      ),
      aiReply: createCardTexture(
        {
          tag: 'AGENT IA · 180 MS · RAG',
          title: 'Réponse contextualisée',
          subtitle: 'Base vérifiée · 0 hallucination',
          accentColor: '#22d3ee',
          bgColor: '#121735',
        },
        maxAniso
      ),
      slack: createCardTexture(
        {
          tag: 'SLACK ENTERPRISE',
          title: 'Escalade Support VIP',
          subtitle: 'Résumé transmis en 1 clic',
          accentColor: '#a855f7',
        },
        maxAniso
      ),
      messenger: createCardTexture(
        {
          tag: 'MESSENGER & TELEGRAM',
          title: 'Omnicanal synchronisé',
          subtitle: 'Historique unifié temps réel',
          accentColor: '#38bdf8',
        },
        maxAniso
      ),
    };
  }, [gl]);

  useEffect(() => {
    return () => {
      Object.values(chatTextures).forEach((tex) => tex.dispose());
    };
  }, [chatTextures]);

  const particlePositions = useMemo(() => {
    const count = 220;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 18;
      arr[i * 3 + 1] = (Math.random() - 0.5) * 14;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 12;
    }
    return arr;
  }, []);

  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime();
    const progress = scrollProgressRef.current ?? 0;

    const targetCamX = pointer.x * 0.55 + Math.sin(progress * Math.PI * 2) * 0.85;
    const targetCamY = pointer.y * 0.35 - progress * 0.75;
    const targetCamZ = 6.2 - progress * 1.35;

    camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamX, 4, delta);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamY, 4, delta);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamZ, 4, delta);
    camera.lookAt(0, 0, 0);

    const listeningPulse =
      (Math.sin(t * 2.3) * 0.5 + 0.5) * 0.45 + Math.sin(t * 5.0) * 0.1;
    orbUniforms.uTime.value = t;
    orbUniforms.uPulse.value = listeningPulse;

    const orbScale = THREE.MathUtils.clamp(1 - progress * 1.85, 0.18, 1.12);
    const orbOpacity = THREE.MathUtils.clamp(1 - progress * 2.25, 0, 1);
    orbUniforms.uOpacity.value = orbOpacity;

    if (orbGroup.current) {
      orbGroup.current.visible = orbOpacity > 0.02;
      orbGroup.current.scale.setScalar(orbScale);
      orbGroup.current.position.x = THREE.MathUtils.lerp(
        1.5,
        0,
        Math.min(progress * 3, 1)
      );
      orbGroup.current.rotation.y += delta * 0.24;
      orbGroup.current.rotation.x = THREE.MathUtils.damp(
        orbGroup.current.rotation.x,
        pointer.y * 0.25,
        4,
        delta
      );
    }

    if (innerCoreRef.current) {
      innerCoreRef.current.rotation.y -= delta * 0.45;
      innerCoreRef.current.rotation.z += delta * 0.2;
    }

    if (ringARef.current && ringBRef.current) {
      ringARef.current.rotation.z += delta * 0.3;
      ringARef.current.rotation.x = 1.15 + Math.sin(t * 0.6) * 0.12;
      ringBRef.current.rotation.z -= delta * 0.22;
      ringBRef.current.rotation.y = 0.8 + Math.cos(t * 0.5) * 0.12;
    }

    if (haloMesh.current && haloMaterialRef.current) {
      const haloScale = 1.24 + listeningPulse * 0.22;
      haloMesh.current.scale.setScalar(haloScale);
      haloMaterialRef.current.opacity = orbOpacity * (isLight ? 0.08 : 0.17);
    }

    const networkWeight =
      THREE.MathUtils.smoothstep(progress, 0.12, 0.34) *
      (1 - THREE.MathUtils.smoothstep(progress, 0.58, 0.82));

    if (networkGroup.current) {
      networkGroup.current.visible = networkWeight > 0.02;
      networkGroup.current.scale.setScalar(0.65 + networkWeight * 0.45);
      networkGroup.current.rotation.y = t * 0.14 + progress * 2.4;
      networkGroup.current.rotation.x = Math.sin(t * 0.3) * 0.14;

      if (networkGroup.current.visible) {
        networkData.pulseEdges.forEach((edgeIdx, idx) => {
          const mesh = pulseRefs.current[idx];
          if (!mesh) return;
          const [aIdx, bIdx] = networkData.edges[edgeIdx];
          const lerpT = (t * 0.55 + idx * 0.23) % 1;
          _pulsePos.lerpVectors(
            networkData.vectors[aIdx],
            networkData.vectors[bIdx],
            lerpT
          );
          mesh.position.copy(_pulsePos);
        });
      }
    }

    const chatWeight = THREE.MathUtils.smoothstep(progress, 0.42, 0.72);
    if (chatGroup.current) {
      chatGroup.current.visible = chatWeight > 0.02;
      chatGroup.current.scale.setScalar(0.55 + chatWeight * 0.45);
      chatGroup.current.position.y = THREE.MathUtils.lerp(-1.4, 0.05, chatWeight);
      chatGroup.current.rotation.y = Math.sin(t * 0.35) * 0.12 + pointer.x * 0.16;
    }

    if (particlesRef.current) {
      particlesRef.current.rotation.y = t * 0.025;
      particlesRef.current.rotation.x = progress * 0.28;
    }
  });

  return (
    <group ref={rootGroup}>
      <ambientLight intensity={isLight ? 0.75 : 0.4} />
      <hemisphereLight args={['#a5b4fc', isLight ? '#e2e8f0' : '#090d1e', 0.55]} />
      <pointLight position={[5, 5, 5]} intensity={1.9} color="#8b5cf6" />
      <pointLight position={[-5, -3, 3]} intensity={1.5} color="#06b6d4" />

      <points ref={particlesRef}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[particlePositions, 3]}
          />
        </bufferGeometry>
        <pointsMaterial
          size={0.04}
          color={isLight ? '#4f46e5' : '#67e8f9'}
          transparent
          opacity={isLight ? 0.35 : 0.5}
          sizeAttenuation
          depthWrite={false}
        />
      </points>

      <group ref={orbGroup} position={[1.5, 0.08, 0]}>
        <mesh>
          <icosahedronGeometry args={[1.38, 48]} />
          <shaderMaterial
            vertexShader={orbVertexShader}
            fragmentShader={orbFragmentShader}
            uniforms={orbUniforms}
            transparent
          />
        </mesh>

        <mesh ref={innerCoreRef}>
          <icosahedronGeometry args={[1.02, 2]} />
          <meshStandardMaterial
            color={isLight ? '#4338ca' : '#38bdf8'}
            emissive="#1d4ed8"
            emissiveIntensity={isLight ? 0.65 : 1.2}
            wireframe
            transparent
            opacity={0.35}
          />
        </mesh>

        <mesh ref={ringARef}>
          <torusGeometry args={[1.82, 0.015, 16, 120]} />
          <meshStandardMaterial
            color={isLight ? '#6d28d9' : '#a78bfa'}
            emissive="#7c3aed"
            emissiveIntensity={isLight ? 0.6 : 1.4}
            roughness={0.25}
            metalness={0.85}
          />
        </mesh>
        <mesh ref={ringBRef}>
          <torusGeometry args={[2.06, 0.011, 16, 120]} />
          <meshStandardMaterial
            color={isLight ? '#0284c7' : '#22d3ee'}
            emissive="#0891b2"
            emissiveIntensity={isLight ? 0.55 : 1.2}
            roughness={0.25}
            metalness={0.85}
          />
        </mesh>

        <mesh ref={haloMesh}>
          <sphereGeometry args={[1.52, 32, 32]} />
          <meshBasicMaterial
            ref={haloMaterialRef}
            color={isLight ? '#6366f1' : '#38bdf8'}
            transparent
            opacity={isLight ? 0.08 : 0.17}
            blending={isLight ? THREE.NormalBlending : THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      </group>

      <group ref={networkGroup} visible={false}>
        {networkData.nodes.map((pos, idx) => (
          <Float key={idx} speed={1.7} rotationIntensity={0.2} floatIntensity={0.35}>
            <mesh position={pos}>
              <sphereGeometry args={[idx === 0 ? 0.25 : 0.13, 24, 24]} />
              <meshStandardMaterial
                color={idx % 2 === 0 ? '#06b6d4' : '#7c3aed'}
                emissive={idx % 2 === 0 ? '#0891b2' : '#6d28d9'}
                emissiveIntensity={isLight ? 0.75 : 1.5}
                roughness={0.2}
                metalness={0.65}
              />
            </mesh>
          </Float>
        ))}

        {networkData.edges.map(([a, b], idx) => (
          <Line
            key={idx}
            points={[networkData.nodes[a], networkData.nodes[b]]}
            color={idx % 2 === 0 ? '#6366f1' : '#06b6d4'}
            lineWidth={1.3}
            transparent
            opacity={isLight ? 0.55 : 0.48}
          />
        ))}

        {networkData.pulseEdges.map((_, idx) => (
          <mesh
            key={`pulse-${idx}`}
            ref={(el) => {
              pulseRefs.current[idx] = el;
            }}
          >
            <sphereGeometry args={[0.055, 12, 12]} />
            <meshBasicMaterial color={isLight ? '#4338ca' : '#67e8f9'} />
          </mesh>
        ))}
      </group>

      <group ref={chatGroup} visible={false}>
        <Float speed={1.4} rotationIntensity={0.12} floatIntensity={0.4}>
          <group position={[-1.05, 0.95, 0.45]}>
            <mesh>
              <planeGeometry args={[2.85, 1.07]} />
              <meshBasicMaterial map={chatTextures.whatsapp} transparent />
            </mesh>
            <mesh position={[0, 0, -0.04]}>
              <boxGeometry args={[2.9, 1.12, 0.04]} />
              <meshStandardMaterial
                color="#0f172a"
                metalness={0.5}
                roughness={0.35}
                transparent
                opacity={0.85}
              />
            </mesh>
          </group>
        </Float>

        <Float speed={1.7} rotationIntensity={0.14} floatIntensity={0.5}>
          <group position={[1.05, -0.05, 0.9]}>
            <mesh>
              <planeGeometry args={[2.95, 1.1]} />
              <meshBasicMaterial map={chatTextures.aiReply} transparent />
            </mesh>
            <mesh position={[0, 0, -0.04]}>
              <boxGeometry args={[3.0, 1.15, 0.04]} />
              <meshStandardMaterial
                color="#0f172a"
                metalness={0.5}
                roughness={0.35}
                transparent
                opacity={0.85}
              />
            </mesh>
          </group>
        </Float>

        <Float speed={2.0} rotationIntensity={0.18} floatIntensity={0.55}>
          <group position={[-1.45, -1.1, -0.35]}>
            <mesh>
              <planeGeometry args={[2.45, 0.92]} />
              <meshBasicMaterial map={chatTextures.slack} transparent />
            </mesh>
          </group>
        </Float>

        <Float speed={1.6} rotationIntensity={0.18} floatIntensity={0.45}>
          <group position={[1.5, 1.18, -0.55]}>
            <mesh>
              <planeGeometry args={[2.5, 0.94]} />
              <meshBasicMaterial map={chatTextures.messenger} transparent />
            </mesh>
          </group>
        </Float>
      </group>
    </group>
  );
}
