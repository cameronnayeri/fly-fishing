// Effects for the island, switched with G (Cameron: "throw some shaders and lighting on it
// so I can see how it looks with some effects"). The plain solid-colour look is still there
// with them off. Everything here only changes how the world looks, never how it plays.
//
//   - a gradient sky with a sun glow, in each area's colours
//   - water that shimmers, and waterfalls that stream down
//   - sun shadows from cliffs, trees and the boat, and a soft sky light from above
//   - a chunky pixel look (P picks the pixel size), dark outlines, flat colour steps (no dithering)
//   - a glow round bright things (bloom), and a little more colour

import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { H, W } from '../core/screen';
import { TUNING } from '../tuning';

const F = TUNING.islandFx;

/** Shared clock for the moving water. */
export const fxTime = { value: 0 };

/** The water with effects: lit (so it takes shadows), glowing a little by itself, shimmering on top and streaming down waterfalls. */
export function fancyWater(): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = fxTime;
    sh.uniforms.uGlow = { value: F.waterGlow };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNrm;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNrm = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uGlow;\nvarying vec3 vWPos;\nvarying vec3 vWNrm;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        if (abs(vWNrm.y) < 0.5) {
          // a waterfall: bright streaks pouring down, each column at its own pace
          float col = floor((vWPos.x + vWPos.z) / 14.0);
          float s = fract(vWPos.y * 0.011 + uTime * (1.3 + fract(col * 0.37) * 0.8) + col * 0.31);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), smoothstep(0.55, 0.95, s) * 0.5);
        } else {
          // open water: slow swells of light and the odd sparkle
          float w = sin(vWPos.x * 0.021 + uTime * 1.2) * sin(vWPos.z * 0.017 - uTime * 0.9);
          vec2 cell = floor(vWPos.xz / 22.0);
          float sp = step(0.982, fract(sin(dot(cell, vec2(12.9898, 78.233)) + floor(uTime * 2.5)) * 43758.5453));
          diffuseColor.rgb *= 1.0 + 0.08 * w;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), sp * 0.45);
        }`,
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uGlow;');
  };
  return m;
}

/** A dome of sky that follows the camera: the area's sky colour overhead, its fog colour at the horizon, a glow round the sun. */
export class SkyDome {
  readonly mesh: THREE.Mesh;
  readonly top = new THREE.Color();
  readonly horizon = new THREE.Color();
  constructor(sunDir: THREE.Vector3) {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { uTop: { value: this.top }, uHorizon: { value: this.horizon }, uSun: { value: sunDir.clone().normalize() } },
      vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uSun; varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = max(d.y, 0.0);
          vec3 c = mix(uHorizon, uTop, pow(h, 0.55));
          float s = max(dot(d, uSun), 0.0);
          c += vec3(1.0, 0.95, 0.8) * (pow(s, 600.0) * 1.6 + pow(s, 12.0) * 0.22);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(48000, 32, 16), mat);
    this.mesh.renderOrder = -1;
    this.mesh.frustumCulled = false;
  }
}

/**
 * The pixel look: the world is drawn small (one pixel in `pixel` screen pixels, chosen with P),
 * then blown up with hard edges. On the way it gets a glow round bright things, a dark
 * outline where something stands in front of something further away, a little more colour,
 * and its colours snapped to a few flat steps. No dithering: flat bands.
 */
const PixelShader = {
  uniforms: {
    tColor: { value: null as THREE.Texture | null },
    tDepth: { value: null as THREE.Texture | null },
    uRes: { value: new THREE.Vector2(W, H) },
    uNear: { value: 1 },
    uFar: { value: 1000 },
    uSat: { value: F.saturation },
    uContrast: { value: F.contrast },
    uLevels: { value: F.colourSteps },
    uOutline: { value: F.outline },
    uEdge: { value: F.outlineEdge },
  },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tColor; uniform sampler2D tDepth; uniform vec2 uRes; uniform float uNear; uniform float uFar;
    uniform float uSat; uniform float uContrast; uniform float uLevels; uniform float uOutline; uniform float uEdge;
    varying vec2 vUv;
    // one over the distance: flat surfaces change evenly in this across the screen, so only edges stand out
    float inv(vec2 uv) { float d = texture2D(tDepth, uv).x; return (uFar - (uFar - uNear) * d) / (uNear * uFar); }
    void main() {
      vec2 px = (floor(vUv * uRes) + 0.5) / uRes; // the middle of the big pixel this is in
      vec2 e = 1.0 / uRes;
      vec3 c = texture2D(tColor, px).rgb;
      // outline: this pixel is clearly nearer than the ones round it (the edge of a cliff, a tree, the boat)
      float ic = inv(px);
      float around = inv(px + vec2(e.x, 0.0)) + inv(px - vec2(e.x, 0.0)) + inv(px + vec2(0.0, e.y)) + inv(px - vec2(0.0, e.y));
      float edge = (4.0 * ic - around) / max(ic, 1e-9);
      bool outline = texture2D(tDepth, px).x < 1.0 && edge > uEdge;
      // colour and contrast
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSat);
      c = max((c - 0.18) * uContrast + 0.18, 0.0);
      // to screen colours
      c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
      // snap the brightness to flat steps (keeping the hue, so gradients band without turning rainbow)
      float b = max(max(c.r, c.g), c.b);
      if (b > 0.0) c *= (floor(b * uLevels + 0.5) / uLevels) / b;
      if (outline) c *= 1.0 - uOutline;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

/** Draws the world small, adds the glow, then the pixel pass to the screen. */
export class Post {
  private target: THREE.WebGLRenderTarget | null = null;
  private bloom: UnrealBloomPass | null = null;
  private quad = new FullScreenQuad(new THREE.ShaderMaterial(PixelShader));
  private size = 0;
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, pixel: number): void {
    const w = Math.round(W / pixel), h = Math.round(H / pixel);
    if (!this.target || this.size !== pixel) {
      this.target?.dispose();
      this.bloom?.dispose();
      this.target = new THREE.WebGLRenderTarget(w, h, {
        type: THREE.HalfFloatType,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        depthTexture: new THREE.DepthTexture(w, h),
      });
      this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), F.bloom, F.bloomRadius, F.bloomThreshold);
      this.size = pixel;
    }
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);
    this.bloom!.render(renderer, null as unknown as THREE.WebGLRenderTarget, this.target, 0, false);
    const u = (this.quad.material as THREE.ShaderMaterial).uniforms;
    u.tColor.value = this.target.texture;
    u.tDepth.value = this.target.depthTexture;
    u.uRes.value.set(w, h);
    u.uNear.value = camera.near;
    u.uFar.value = camera.far;
    renderer.setRenderTarget(null);
    this.quad.render(renderer);
  }
}
