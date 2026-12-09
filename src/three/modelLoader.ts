import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';

export interface LoadGltfOptions {
  targetHeight?: number;
  position?: THREE.Vector3;
  rotationY?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  lodDist?: number;
}

/**
 * Reusable GLTF/GLB asset loader configured with local Draco mesh decompression
 * and KTX2/Basis GPU texture transcoding for external heritage assets.
 */
export class PashupatiModelLoader {
  private readonly loader: GLTFLoader;
  private readonly dracoLoader: DRACOLoader;
  private readonly ktx2Loader: KTX2Loader;
  private readonly cache = new Map<string, GLTF>();

  constructor(renderer?: THREE.WebGLRenderer, manager?: THREE.LoadingManager) {
    this.loader = new GLTFLoader(manager);

    this.dracoLoader = new DRACOLoader(manager);
    this.dracoLoader.setDecoderPath('/libs/draco/gltf/');
    this.loader.setDRACOLoader(this.dracoLoader);

    this.ktx2Loader = new KTX2Loader(manager);
    this.ktx2Loader.setTranscoderPath('/libs/basis/');
    if (renderer) {
      this.ktx2Loader.detectSupport(renderer);
    }
    this.loader.setKTX2Loader(this.ktx2Loader);
  }

  public bindRenderer(renderer: THREE.WebGLRenderer): void {
    this.ktx2Loader.detectSupport(renderer);
  }

  public async loadModel(url: string, options: LoadGltfOptions = {}): Promise<THREE.Group> {
    let gltf = this.cache.get(url);
    if (!gltf) {
      gltf = await this.loader.loadAsync(url);
      this.cache.set(url, gltf);
    }

    const root = gltf.scene.clone(true);
    root.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = options.castShadow ?? true;
        mesh.receiveShadow = options.receiveShadow ?? true;
      }
    });

    if (options.targetHeight) {
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      box.getSize(size);
      if (size.y > 0.001) {
        root.scale.setScalar(options.targetHeight / size.y);
      }
    }

    // Ground at bottom-center pivot
    const groundedBox = new THREE.Box3().setFromObject(root);
    const center = new THREE.Vector3();
    groundedBox.getCenter(center);
    root.position.set(-center.x, -groundedBox.min.y, -center.z);

    const wrapper = new THREE.Group();
    wrapper.add(root);
    if (options.position) {
      wrapper.position.copy(options.position);
    }
    if (options.rotationY !== undefined) {
      wrapper.rotation.y = options.rotationY;
    }
    return wrapper;
  }

  public dispose(): void {
    this.cache.clear();
    this.dracoLoader.dispose();
    this.ktx2Loader.dispose();
  }
}
