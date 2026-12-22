import { useLoader } from '@react-three/fiber';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

let dracoLoader: DRACOLoader | undefined;

/**
 * Loads a .glb with three's own loaders instead of drei's useGLTF. drei fetches the Draco decoder
 * from gstatic.com and never settles when that fails, which left the default car on screen without
 * any error. three's DRACOLoader ships its decoder with the app and reports failures.
 */
export function useGlb(url: string) {
  return useLoader(GLTFLoader, url, (loader) => {
    dracoLoader ??= new DRACOLoader();
    loader.setDRACOLoader(dracoLoader);
    loader.setMeshoptDecoder(MeshoptDecoder);
  });
}

/**
 * Forgets a model, including a cached load error, so that the next render fetches it again.
 * The decoder goes too: DRACOLoader remembers a failed decoder download for good.
 */
export function clearGlb(url: string) {
  useLoader.clear(GLTFLoader, url);
  dracoLoader?.dispose();
  dracoLoader = undefined;
}
