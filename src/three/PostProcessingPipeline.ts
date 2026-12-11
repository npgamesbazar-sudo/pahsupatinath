import * as THREE from 'three';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import {
  fStopToBokehParams,
  type CameraOpticalSettings,
} from '../camera/CameraSettingsTypes';

const PhotographicFinishShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignette: { value: 0.14 },
    uMotionBlur: { value: 0.0 },
    uBlurDir: { value: new THREE.Vector2(0, 0) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    uniform float uMotionBlur;
    uniform vec2 uBlurDir;
    varying vec2 vUv;

    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      vec3 col = base.rgb;

      if (uMotionBlur > 0.001) {
        vec2 stepUv = uBlurDir * uMotionBlur;
        col = col * 0.40
          + texture2D(tDiffuse, clamp(vUv + stepUv, 0.001, 0.999)).rgb * 0.22
          + texture2D(tDiffuse, clamp(vUv - stepUv, 0.001, 0.999)).rgb * 0.22
          + texture2D(tDiffuse, clamp(vUv + stepUv * 2.0, 0.001, 0.999)).rgb * 0.08
          + texture2D(tDiffuse, clamp(vUv - stepUv * 2.0, 0.001, 0.999)).rgb * 0.08;
      }

      if (uVignette > 0.001) {
        vec2 centered = vUv - 0.5;
        float dist = dot(centered, centered) * 2.2;
        float vig = clamp(1.0 - dist * uVignette, 0.25, 1.0);
        col *= vig;
      }

      gl_FragColor = vec4(col, base.a);
    }
  `,
};

/**
 * Manages optional Three.js post-processing passes (SSAO, Bokeh DOF, directional motion blur, vignette)
 * with automatic software-WebGL bypass so SwiftShader environments stay responsive.
 */
export class PostProcessingPipeline {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly isSoftwareGl: boolean;

  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private ssaoPass: SSAOPass | null = null;
  private bokehPass: BokehPass | null = null;
  private finishPass: ShaderPass | null = null;
  private outputPass: OutputPass | null = null;

  private width = 1280;
  private height = 720;
  private prevViewProj = new THREE.Matrix4();
  private currViewProj = new THREE.Matrix4();
  private prevCameraPos = new THREE.Vector3();
  private hasPrevMatrix = false;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    isSoftwareGl: boolean,
    width: number,
    height: number,
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.isSoftwareGl = isSoftwareGl;
    this.width = Math.max(64, width);
    this.height = Math.max(64, height);
  }

  private ensureComposer(): void {
    if (this.composer || this.isSoftwareGl) return;

    this.composer = new EffectComposer(this.renderer);
    this.composer.setSize(this.width, this.height);

    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this.ssaoPass = new SSAOPass(this.scene, this.camera, this.width, this.height);
    this.ssaoPass.kernelRadius = 10;
    this.ssaoPass.minDistance = 0.005;
    this.ssaoPass.maxDistance = 0.085;
    this.ssaoPass.enabled = false;
    this.composer.addPass(this.ssaoPass);

    this.bokehPass = new BokehPass(this.scene, this.camera, {
      focus: 16,
      aperture: 0.00025,
      maxblur: 0.005,
    });
    this.bokehPass.enabled = false;
    this.composer.addPass(this.bokehPass);

    this.finishPass = new ShaderPass(PhotographicFinishShader);
    this.finishPass.enabled = false;
    this.composer.addPass(this.finishPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  public setSize(width: number, height: number): void {
    this.width = Math.max(64, width);
    this.height = Math.max(64, height);
    if (this.composer) {
      this.composer.setSize(this.width, this.height);
      this.ssaoPass?.setSize(this.width, this.height);
    }
  }

  public isPostActive(optical: CameraOpticalSettings, activeMode: string): boolean {
    if (this.isSoftwareGl) return false;
    const isPhotoOrCine = activeMode === 'photography' || activeMode === 'cinematic';
    const wantDof = optical.dofEnabled && isPhotoOrCine;
    const wantAo = optical.ambientOcclusionEnabled;
    const wantMotion = optical.motionBlurEnabled;
    const wantVig = isPhotoOrCine && optical.vignetteStrength > 0.01;
    return wantDof || wantAo || wantMotion || wantVig;
  }

  public render(optical: CameraOpticalSettings, activeMode: string): void {
    const active = this.isPostActive(optical, activeMode);
    if (!active) {
      this.renderer.render(this.scene, this.camera);
      this.prevCameraPos.copy(this.camera.position);
      this.hasPrevMatrix = true;
      return;
    }

    this.ensureComposer();
    if (!this.composer || !this.ssaoPass || !this.bokehPass || !this.finishPass) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    const isPhotoOrCine = activeMode === 'photography' || activeMode === 'cinematic';

    this.ssaoPass.enabled = optical.ambientOcclusionEnabled;

    this.bokehPass.enabled = optical.dofEnabled && isPhotoOrCine;
    if (this.bokehPass.enabled) {
      const { aperture, maxblur } = fStopToBokehParams(optical.apertureFStop);
      const uniforms = this.bokehPass.uniforms as Record<string, { value: number }>;
      if (uniforms.focus) uniforms.focus.value = optical.focusDistance;
      if (uniforms.aperture) uniforms.aperture.value = aperture;
      if (uniforms.maxblur) uniforms.maxblur.value = maxblur;
    }

    const wantVig = isPhotoOrCine && optical.vignetteStrength > 0.01;
    this.finishPass.enabled = optical.motionBlurEnabled || wantVig;
    if (this.finishPass.enabled) {
      const u = this.finishPass.uniforms;
      u.uVignette.value = wantVig ? optical.vignetteStrength : 0;

      if (optical.motionBlurEnabled && this.hasPrevMatrix) {
        this.camera.updateMatrixWorld();
        this.currViewProj.multiplyMatrices(
          this.camera.projectionMatrix,
          this.camera.matrixWorldInverse,
        );
        const posDelta = this.camera.position.distanceTo(this.prevCameraPos);
        const speedBlur = THREE.MathUtils.clamp(posDelta * 0.025, 0, 0.012);
        u.uMotionBlur.value = speedBlur;
        const dx = this.currViewProj.elements[12] - this.prevViewProj.elements[12];
        const dy = this.currViewProj.elements[13] - this.prevViewProj.elements[13];
        const dir = u.uBlurDir.value as THREE.Vector2;
        dir.set(dx, dy);
        if (dir.lengthSq() < 1e-6) {
          dir.set(1, 0);
        } else {
          dir.normalize();
        }
      } else {
        u.uMotionBlur.value = 0;
      }
    }

    this.composer.render();
    this.prevViewProj.multiplyMatrices(
      this.camera.projectionMatrix,
      this.camera.matrixWorldInverse,
    );
    this.prevCameraPos.copy(this.camera.position);
    this.hasPrevMatrix = true;
  }

  public dispose(): void {
    if (this.composer) {
      this.ssaoPass?.dispose?.();
      this.bokehPass?.dispose?.();
      this.outputPass?.dispose?.();
      this.composer.dispose();
      this.composer = null;
    }
  }
}
