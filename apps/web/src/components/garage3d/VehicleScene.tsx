import { ContactShadows, Html, OrbitControls, useGLTF } from '@react-three/drei';
import { Canvas, type ThreeEvent } from '@react-three/fiber';
import { Component, type ReactNode, Suspense, useMemo, useState } from 'react';
import { Box3 } from 'three';
import { fitToGround, roundPosition, supportsWebGl } from '../../lib/model3d';
import type { Hotspot, Vec3 } from '../../lib/types';
import { CarModel } from './CarModel';

export interface VehicleSceneProps {
  /** URL of an uploaded .glb model; the stylised default car is shown without one. */
  modelUrl: string | null;
  hotspots: Hotspot[];
  selectedId: string | null;
  /** Position of a hotspot that is being placed but not saved yet. */
  draft: Vec3 | null;
  placing: boolean;
  onSelect: (id: string | null) => void;
  onPlace: (position: Vec3) => void;
  onModelError: (error: Error) => void;
}

function GlbModel({ url }: { url: string }) {
  const gltf = useGLTF(url);
  const { scene, fit } = useMemo(() => {
    const clone = gltf.scene.clone(true);
    const box = new Box3().setFromObject(clone);
    return { scene: clone, fit: fitToGround(box.min.toArray(), box.max.toArray()) };
  }, [gltf.scene]);
  return (
    <group position={fit.offset} scale={fit.scale}>
      <primitive object={scene} />
    </group>
  );
}

interface ModelBoundaryProps {
  resetKey: string | null;
  onError: (error: Error) => void;
  children: ReactNode;
}

/** Falls back to the default car when an uploaded model cannot be loaded or parsed. */
class ModelBoundary extends Component<ModelBoundaryProps, { failed: boolean; key: string | null }> {
  state = { failed: false, key: this.props.resetKey };

  static getDerivedStateFromProps(props: ModelBoundaryProps, state: { failed: boolean; key: string | null }) {
    return props.resetKey === state.key ? null : { failed: false, key: props.resetKey };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    this.props.onError(error);
  }

  render() {
    return this.state.failed ? <CarModel /> : this.props.children;
  }
}

function Marker({ position, label, active, draft, onClick }: { position: Vec3; label: string; active: boolean; draft?: boolean; onClick?: () => void }) {
  return (
    <Html position={position} center zIndexRange={[20, 0]}>
      <button
        type="button"
        className={`hotspot-marker${active ? ' hotspot-marker--active' : ''}${draft ? ' hotspot-marker--draft' : ''}`}
        onClick={onClick}
        aria-label={label}
        tabIndex={-1}
      >
        <span className="hotspot-marker__dot" />
        {(active || draft) && <span className="hotspot-marker__label">{label}</span>}
      </button>
    </Html>
  );
}

export default function VehicleScene({ modelUrl, hotspots, selectedId, draft, placing, onSelect, onPlace, onModelError }: VehicleSceneProps) {
  const [webGl] = useState(supportsWebGl);
  const [interacted, setInteracted] = useState(false);
  // drei's <Html> re-mounts its DOM root when the canvas connects its event target;
  // markers created before that end up empty, so they wait for the created canvas.
  const [ready, setReady] = useState(false);

  if (!webGl) {
    return <p className="scene-fallback">Dieser Browser kann kein WebGL darstellen. Die Markierungen sind trotzdem in der Liste verfügbar.</p>;
  }

  function handleModelClick(event: ThreeEvent<MouseEvent>) {
    if (!placing) return;
    event.stopPropagation();
    onPlace(roundPosition(event.point.toArray()));
  }

  return (
    <Canvas
      className={`scene-canvas${placing ? ' scene-canvas--placing' : ''}`}
      shadows
      dpr={[1, 2]}
      camera={{ position: [4.6, 2.1, 4.6], fov: 35 }}
      onPointerMissed={() => !placing && onSelect(null)}
      onCreated={() => setReady(true)}
    >
      <color attach="background" args={['#1b263b']} />
      <hemisphereLight args={['#f4f1de', '#22304a', 1.4]} />
      <directionalLight position={[5, 8, 4]} intensity={2.2} castShadow shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[-6, 3, -5]} intensity={0.8} color="#8fa8c8" />
      <group onClick={handleModelClick}>
        <ModelBoundary resetKey={modelUrl} onError={onModelError}>
          <Suspense fallback={<CarModel />}>{modelUrl ? <GlbModel url={modelUrl} /> : <CarModel />}</Suspense>
        </ModelBoundary>
      </group>
      {ready &&
        hotspots.map((h) => (
        <Marker key={h.id} position={h.position} label={h.label} active={h.id === selectedId} onClick={() => onSelect(h.id === selectedId ? null : h.id)} />
        ))}
      {ready && draft && <Marker position={draft} label="Neue Markierung" active={false} draft />}
      <ContactShadows position={[0, 0.001, 0]} opacity={0.55} scale={10} blur={2.4} far={2} />
      <OrbitControls
        makeDefault
        enablePan={false}
        minDistance={3.5}
        maxDistance={12}
        maxPolarAngle={Math.PI / 2.05}
        target={[0, 0.7, 0]}
        autoRotate={!interacted && !placing}
        autoRotateSpeed={0.6}
        onStart={() => setInteracted(true)}
      />
    </Canvas>
  );
}
