import { ContactShadows, Html, OrbitControls } from '@react-three/drei';
import { Canvas, type ThreeEvent, useThree } from '@react-three/fiber';
import { Component, type ReactNode, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Box3 } from 'three';
import { clearGlb, useGlb } from '../../lib/glbLoader';
import { fitToGround, roundPosition, supportsWebGl } from '../../lib/model3d';
import type { Hotspot, Vec3 } from '../../lib/types';
import { CarModel } from './CarModel';

export interface VehicleSceneProps {
  /** URL of an uploaded .glb model; the stylised default car is shown without one. */
  modelUrl: string | null;
  /** Raised to load the model again after an error. */
  modelAttempt: number;
  /** Colour of the default car. */
  paint?: string;
  hotspots: Hotspot[];
  selectedId: string | null;
  /** Position of a hotspot that is being placed but not saved yet. */
  draft: Vec3 | null;
  placing: boolean;
  onSelect: (id: string | null) => void;
  onPlace: (position: Vec3) => void;
  onModelError: (error: Error) => void;
}

/** Scene rebuilds after a lost WebGL context before giving up and leaving it to the user. */
const MAX_AUTO_REBUILDS = 1;

function GlbModel({ url, onLoaded }: { url: string; onLoaded: (url: string) => void }) {
  const gltf = useGlb(url);
  useEffect(() => onLoaded(url), [onLoaded, url]);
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

/** Reports when the browser takes the WebGL context away, which phones do under memory pressure. */
function ContextLossGuard({ onLost }: { onLost: () => void }) {
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    canvas.addEventListener('webglcontextlost', onLost);
    return () => canvas.removeEventListener('webglcontextlost', onLost);
  }, [canvas, onLost]);
  return null;
}

interface ModelBoundaryProps {
  resetKey: string;
  /** Shown instead of a model that failed. */
  fallback: ReactNode;
  onError: (error: Error) => void;
  children: ReactNode;
}

/** Falls back to the default car when an uploaded model cannot be loaded or parsed. */
class ModelBoundary extends Component<ModelBoundaryProps, { failed: boolean; key: string }> {
  state = { failed: false, key: this.props.resetKey };

  static getDerivedStateFromProps(props: ModelBoundaryProps, state: { failed: boolean; key: string }) {
    return props.resetKey === state.key ? null : { failed: false, key: props.resetKey };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    this.props.onError(error);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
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

export default function VehicleScene({ modelUrl, modelAttempt, paint, hotspots, selectedId, draft, placing, onSelect, onPlace, onModelError }: VehicleSceneProps) {
  const [webGl] = useState(supportsWebGl);
  const [interacted, setInteracted] = useState(false);
  // drei's <Html> re-mounts its DOM root when the canvas connects its event target;
  // markers created before that end up empty, so they wait for the created canvas.
  const [ready, setReady] = useState(false);
  const [rebuilds, setRebuilds] = useState(0);
  const [lost, setLost] = useState(false);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);

  const modelKey = `${modelUrl ?? ''}#${modelAttempt}`;
  const loadingModel = modelUrl !== null && loadedUrl !== modelUrl && failedKey !== modelKey;

  const rebuild = useCallback(() => {
    setReady(false);
    setLost(false);
    setRebuilds((n) => n + 1);
  }, []);
  const handleContextLost = useCallback(() => {
    if (rebuilds < MAX_AUTO_REBUILDS) rebuild();
    else setLost(true);
  }, [rebuild, rebuilds]);

  if (!webGl) {
    return <p className="scene-fallback">Dieser Browser kann kein WebGL darstellen. Die Markierungen sind trotzdem in der Liste verfügbar.</p>;
  }

  if (lost) {
    return (
      <div className="scene-fallback" role="alert">
        <p>Der Browser hat die 3D-Ansicht beendet, vermutlich reicht der Grafikspeicher nicht.</p>
        <button type="button" className="btn" onClick={rebuild}>
          3D-Ansicht neu laden
        </button>
      </div>
    );
  }

  function handleModelError(error: Error) {
    if (modelUrl) clearGlb(modelUrl);
    setFailedKey(modelKey);
    onModelError(error);
  }

  function handleModelClick(event: ThreeEvent<MouseEvent>) {
    if (!placing) return;
    event.stopPropagation();
    onPlace(roundPosition(event.point.toArray()));
  }

  // After a lost context the scene comes back with a lighter setup.
  const light = rebuilds > 0;
  const defaultCar = <CarModel paint={paint} />;

  return (
    <>
      <Canvas
        key={rebuilds}
        className={`scene-canvas${placing ? ' scene-canvas--placing' : ''}`}
        shadows={!light}
        dpr={light ? 1 : [1, 2]}
        camera={{ position: [4.6, 2.1, 4.6], fov: 35 }}
        onPointerMissed={() => !placing && onSelect(null)}
        onCreated={() => setReady(true)}
      >
        <ContextLossGuard onLost={handleContextLost} />
        <hemisphereLight args={['#f4f1de', '#22304a', 1.4]} />
        <directionalLight position={[5, 8, 4]} intensity={2.2} castShadow shadow-mapSize={[1024, 1024]} />
        <directionalLight position={[-6, 3, -5]} intensity={0.8} color="#8fa8c8" />
        <group onClick={handleModelClick}>
          <ModelBoundary resetKey={modelKey} fallback={defaultCar} onError={handleModelError}>
            <Suspense fallback={defaultCar}>{modelUrl ? <GlbModel url={modelUrl} onLoaded={setLoadedUrl} /> : defaultCar}</Suspense>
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
      {loadingModel && (
        <p className="garage3d__hint" role="status">
          Dein 3D-Modell wird geladen …
        </p>
      )}
    </>
  );
}
