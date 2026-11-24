import {
  AmbientLight, CanvasTexture, CircleGeometry, Color, DoubleSide, FrontSide, Group,
  BufferAttribute, BufferGeometry, EquirectangularReflectionMapping,
  LineBasicMaterial, LineLoop, Material, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial,
  ACESFilmicToneMapping, AgXToneMapping, NeutralToneMapping, NoToneMapping, OrthographicCamera, PlaneGeometry, PMREMGenerator, Points, Scene, ShaderMaterial,
  SRGBColorSpace, Texture, TextureLoader, Vector2, Vector3, Vector4, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import type { WineInstance } from '../../data/types';
import type { EngineLive } from '../../gestures/engine';
import { log } from '../../debug/eventLog';
import { createWineMesh, innerRadiusAt, updateWineMesh, wineGeometryConfig, wineProfileTable } from './wineGeometry';
import { CORE_PATH_METRES, wineAppearance, type WineAppearance } from './wineAppearance';
import { TOP_VIEW_SAMPLES, topViewMaterial } from './topViewMaterial';
import { corePath, surfacePlane } from '../topView';
import { bubbleSeeds } from './bubbles';
import { glassPose, modelUrl } from './model';
import { layoutPage, lookPageFor, type LookPage } from '../lookPages';
import { legParams } from '../cues';
import { legStep, spawnLegs, type Leg } from '../legs';
import { IDLE_LIQUID, liquidStep } from '../liquid';

/**
 * How the wine's light is mapped to the screen. 'none' takes colors literally and clips anything brighter than
 * white; 'agx' is Blender's filmic curve (the lightmaps were rendered with it), which rolls highlights off like a
 * photograph. AgX made the reds richer but washed the whites out, so each list gets its own curve. Only the wine is
 * tone-mapped: the glass, table and studio stay identical for every wine, so the room never hints at the color.
 */
export type ToneMode = 'none' | 'agx' | 'neutral' | 'aces';
const TONE_BY_LIST: Record<'white' | 'red', ToneMode> = { red: 'agx', white: 'none' };
let toneOverride: ToneMode | undefined;
/** `?tone=` forces one curve on every wine, for comparing on a device. */
export function setToneOverride(mode: ToneMode | undefined) { toneOverride = mode; }
export function toneFor(list: 'white' | 'red', override: ToneMode | undefined = toneOverride): ToneMode {
  return override ?? TONE_BY_LIST[list];
}
/** Each curve maps display white a little differently; exposure keeps the wine near its untoned brightness. */
const TONE = {
  none: { mapping: NoToneMapping, exposure: 1 },
  agx: { mapping: AgXToneMapping, exposure: 1.35 },
  neutral: { mapping: NeutralToneMapping, exposure: 1 },
  aces: { mapping: ACESFilmicToneMapping, exposure: 1.25 },
} as const;

export interface GlassScene {
  render(live: EngineLive, time: number, lookProgress?: number, lookDrag?: number, swirlCount?: number): void;
  resize(width: number, height: number): void;
  /** Frees the scene's GPU resources; the WebGL context itself stays with the canvas for reuse. */
  dispose(): void;
}

const STAGE = new Color('#e8e9e7');
/** How strongly the glass shows its reflections and highlights: about a third below the first iPhone pass, which
 * Andrew found too bright on the glass (2026-09-29). */
const GLASS_LIGHT = { bowl: 0.55, stem: 0.62, solidEnv: 0.55 };
/** Look looks straight down onto the glass over the page: half the view's height, and the page's width, in metres. */
const TOP_VIEW_HALF_HEIGHT = 0.075;
const PAGE_WIDTH = 0.22;
/** Looking down at a page, the light crosses the wine twice: down to the paper and back up to the eye. */
const TOP_VIEW_PASSES = 2;
/** The live view is framed tighter than the Blender lightmap render, whose framing the reference camera must keep. */
const VIEW_FRAME_SCALE = 0.88;
const CARD_ASPECT = 1024 / 824; // the paper texture

function makeLookCardTexture(page: LookPage): CanvasTexture {
  const paper = document.createElement('canvas');
  paper.width = 1024;
  paper.height = 824;
  const context = paper.getContext('2d');
  if (!context) throw new Error('Look card canvas unavailable');
  context.fillStyle = '#faf9f5';
  context.fillRect(0, 0, paper.width, paper.height);
  context.fillStyle = '#33342f';
  context.textBaseline = 'alphabetic';
  const measure = (text: string, font: string) => { context.font = font; return context.measureText(text).width; };
  for (const line of layoutPage(page, paper.width, paper.height, measure).lines) {
    context.font = line.font;
    context.textAlign = line.align;
    context.fillText(line.text, line.x, line.y);
  }
  const texture = new CanvasTexture(paper);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
const PHOTO_RECTS: Record<string, [number, number, number, number]> = {
  sancerre: [0.153, 0.734, 0.198, 0.113],
  'rioja-gran-reserva': [0.652, 0.734, 0.198, 0.113],
  'champagne-nv': [0.165, 0.241, 0.178, 0.141],
  'tawny-10': [0.652, 0.249, 0.185, 0.133],
};
const PHOTO_GLASS: Record<string, [number, number, number, number, number]> = {
  sancerre: [0.25, 2.70, 0.551, 0.412, 0.04],
  'rioja-gran-reserva': [0.75, 2.70, 0.551, 0.412, 0.54],
  'champagne-nv': [0.25, 2.75, 0.036, 0.443, 0.04],
  'tawny-10': [0.75, 2.15, 0.036, 0.358, 0.54],
};

function bakedGlassMaterial(texture: Texture, photoMatrix: Matrix4, baseHeight: number, fillHeight: number, lipHeight: number, strength: number) {
  return new ShaderMaterial({
    toneMapped: false, // part of the room, not the wine
    transparent: true, depthWrite: false,
    uniforms: {
      reflection: { value: texture }, photoMatrix: { value: photoMatrix },
      wineBase: { value: baseHeight }, wineTop: { value: fillHeight }, lipHeight: { value: lipHeight },
      strength: { value: strength },
    },
    vertexShader: `
      uniform mat4 photoMatrix;
      varying vec2 vPhotoUv;
      varying float vHeight;
      varying vec3 vNormalWorld;
      varying vec3 vPositionWorld;
      void main() {
        vec4 photoClip = photoMatrix * vec4(position, 1.0);
        vPhotoUv = photoClip.xy / photoClip.w * 0.5 + 0.5;
        vHeight = position.y;
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vPositionWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D reflection;
      uniform float wineBase;
      uniform float wineTop;
      uniform float lipHeight;
      uniform float strength;
      varying vec2 vPhotoUv;
      varying float vHeight;
      varying vec3 vNormalWorld;
      varying vec3 vPositionWorld;
      float sq(float x) { return x * x; } // pow() is undefined for a negative base in GLSL
      void main() {
        vec3 photo = texture2D(reflection, vPhotoUv).rgb;
        vec3 backdrop = 0.5 * (texture2D(reflection, vec2(0.06, vPhotoUv.y)).rgb
          + texture2D(reflection, vec2(0.94, vPhotoUv.y)).rgb);
        float light = dot(photo, vec3(0.2126, 0.7152, 0.0722));
        float backgroundLight = dot(backdrop, vec3(0.2126, 0.7152, 0.0722));
        float dark = max(backgroundLight - light - 0.015, 0.0);
        float bright = max(light - backgroundLight - 0.015, 0.0);
        float alpha = clamp((dark * 1.5 + bright * 2.0) * strength, 0.0, 0.68);
        float inWine = smoothstep(wineBase - 0.004, wineBase + 0.004, vHeight)
          * (1.0 - smoothstep(wineTop - 0.004, wineTop + 0.004, vHeight));
        float silhouette = sq(1.0 - abs(dot(normalize(vNormalWorld), normalize(cameraPosition - vPositionWorld))));
        alpha *= 1.0 - 0.82 * inWine * (1.0 - silhouette);
        alpha *= 1.0 - smoothstep(lipHeight - 0.011, lipHeight - 0.003, vHeight);
        alpha *= 1.0 - smoothstep(0.77, 0.80, vPhotoUv.y);
        alpha = max(alpha, 0.14 * silhouette);
        vec3 tint = mix(vec3(0.18, 0.19, 0.19), vec3(1.0), smoothstep(0.0, 0.1, bright - dark));
        tint = mix(tint, vec3(0.18, 0.19, 0.19), 0.45 * silhouette);
        gl_FragColor = vec4(tint, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

function photographicGlassMaterial(texture: Texture, inst: WineInstance, baseHeight: number, fillHeight: number, strength: number) {
  const extent = inst.glass === 'port' ? 0.173 : inst.glass === 'flute' ? 0.232 : 0.220;
  return new ShaderMaterial({
    toneMapped: false, // part of the room, not the wine
    transparent: true,
    depthWrite: false,
    uniforms: {
      photoAtlas: { value: texture },
      projection: { value: new Vector4(...PHOTO_GLASS[inst.profileId]!.slice(0, 4)) },
      backgroundU: { value: PHOTO_GLASS[inst.profileId]![4] },
      extent: { value: extent },
      wineBase: { value: baseHeight }, wineTop: { value: fillHeight },
      strength: { value: strength },
    },
    vertexShader: `
      varying vec3 vPositionLocal;
      varying vec3 vNormalWorld;
      varying vec3 vPositionWorld;
      void main() {
        vPositionLocal = position;
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vec4 world = modelMatrix * vec4(position, 1.0);
        vPositionWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      varying vec3 vPositionLocal;
      varying vec3 vNormalWorld;
      varying vec3 vPositionWorld;
      uniform sampler2D photoAtlas;
      uniform vec4 projection;
      uniform float backgroundU;
      uniform float extent;
      uniform float wineBase;
      uniform float wineTop;
      uniform float strength;
      void main() {
        vec2 uv = vec2(projection.x + vPositionLocal.x * projection.y,
          projection.z + clamp(vPositionLocal.y / extent, 0.0, 1.0) * projection.w);
        vec3 photographed = texture2D(photoAtlas, uv).rgb;
        vec3 background = texture2D(photoAtlas, vec2(backgroundU, uv.y)).rgb;
        float photoLight = dot(photographed, vec3(0.2126, 0.7152, 0.0722));
        float backgroundLight = dot(background, vec3(0.2126, 0.7152, 0.0722));
        float dark = max(backgroundLight - photoLight, 0.0);
        float bright = max(photoLight - backgroundLight, 0.0);
        float alpha = dark > bright ? dark / max(backgroundLight - 0.06, 0.10)
          : bright / max(1.0 - backgroundLight, 0.10);
        vec3 tint = dark > bright ? vec3(0.06, 0.07, 0.07) : vec3(1.0);
        vec3 normal = normalize(vNormalWorld);
        vec3 viewDir = normalize(cameraPosition - vPositionWorld);
        float silhouette = pow(1.0 - abs(dot(normal, viewDir)), 4.0);
        alpha = clamp((alpha * 0.72 + 0.08 * silhouette) * strength, 0.0, 0.60);
        tint = mix(tint, vec3(0.42, 0.43, 0.43), 0.58);
        float inWine = smoothstep(wineBase - 0.004, wineBase + 0.004, vPositionLocal.y)
          * (1.0 - smoothstep(wineTop - 0.004, wineTop + 0.004, vPositionLocal.y));
        alpha *= 1.0 - inWine * (1.0 - silhouette);
        gl_FragColor = vec4(tint, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

/** A glass foot on a pale table reads as a crisp bright rim and a soft refraction ring, not as a texture. */
function footEdgeMaterial(footRadius: number) {
  return new ShaderMaterial({
    toneMapped: false, // part of the room, not the wine
    transparent: true,
    depthWrite: false,
    uniforms: { footRadius: { value: footRadius } },
    vertexShader: `
      varying vec3 vPositionLocal;
      varying vec3 vNormalWorld;
      varying vec3 vPositionWorld;
      void main() {
        vPositionLocal = position;
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vec4 world = modelMatrix * vec4(position, 1.0);
        vPositionWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform float footRadius;
      varying vec3 vPositionLocal;
      varying vec3 vNormalWorld;
      varying vec3 vPositionWorld;
      float sq(float x) { return x * x; } // pow() is undefined for a negative base in GLSL
      void main() {
        float r = length(vPositionLocal.xz) / footRadius;
        float facing = abs(dot(normalize(vNormalWorld), normalize(cameraPosition - vPositionWorld)));
        // Thick outer edge refracts the surroundings dark, with a thin highlight just inside it;
        // concentric refraction rings gather where the stem meets the foot.
        float bright = 0.38 * exp(-sq((r - 0.955) / 0.012)) + 0.20 * exp(-sq((r - 0.22) / 0.025));
        float dark = 0.30 * exp(-sq((r - 0.99) / 0.012)) + 0.05 * exp(-sq((r - 0.86) / 0.06))
          + 0.12 * exp(-sq((r - 0.30) / 0.04)) + 0.10 * exp(-sq((r - 0.14) / 0.03))
          + 0.05 * pow(1.0 - facing, 3.0);
        float alpha = bright + dark;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4((vec3(1.0) * bright + vec3(0.25, 0.26, 0.26) * dark) / alpha, min(alpha, 0.6));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

function wineBodyMaterial(appearance: WineAppearance, baseHeight: number, fillHeight: number, isRed: boolean, isSparkling: boolean, photoWeight: number, photoTexture?: Texture, photoRect?: [number, number, number, number]) {
  return new ShaderMaterial({
    defines: photoTexture ? { USE_PHOTO_LIGHTMAP: 1 } : {},
    uniforms: {
      coreAbsorption: { value: new Vector3(...appearance.coreAbsorption) },
      rimAbsorption: { value: new Vector3(...appearance.rimAbsorption) },
      baseHeight: { value: baseHeight },
      fillHeight: { value: fillHeight },
      rollRad: { value: 0 },
      pitchRad: { value: 0 },
      cameraLocal: { value: new Vector3() },
      pathMultiplier: { value: isRed ? 2.7 : isSparkling ? 1.30 : 1.18 },
      redWine: { value: isRed ? 1 : 0 },
      photoLightmap: { value: photoTexture ?? null },
      photoRect: { value: new Vector4(...(photoRect ?? [0, 0, 1, 1])) },
      photoWeight: { value: photoWeight },
    },
    vertexShader: `
      varying float vHeight;
      varying vec3 vPositionLocal;
      varying vec3 vNormalWorld;
      varying vec3 vNormalLocal;
      varying vec3 vPositionWorld;
      void main() {
        vHeight = position.y;
        vPositionLocal = position;
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vNormalLocal = normal;
        vec4 world = modelMatrix * vec4(position, 1.0);
        vPositionWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      varying float vHeight;
      varying vec3 vPositionLocal;
      varying vec3 vNormalWorld;
      varying vec3 vNormalLocal;
      varying vec3 vPositionWorld;
      uniform vec3 coreAbsorption;
      uniform vec3 rimAbsorption;
      uniform float baseHeight;
      uniform float fillHeight;
      uniform float rollRad;
      uniform float pitchRad;
      uniform vec3 cameraLocal;
      uniform float pathMultiplier;
      uniform float redWine;
      #ifdef USE_PHOTO_LIGHTMAP
      uniform sampler2D photoLightmap;
      uniform vec4 photoRect;
      uniform float photoWeight;
      #endif
      float sq(float x) { return x * x; } // pow() is undefined for a negative base in GLSL
      void main() {
        float radius = length(vPositionLocal.xz);
        vec3 incidentLocal = normalize(vPositionLocal - cameraLocal);
        vec3 inside = refract(incidentLocal, normalize(vNormalLocal), 1.0 / 1.33);
        float backPath = max(0.003, -2.0 * dot(vPositionLocal.xz, inside.xz) / max(dot(inside.xz, inside.xz), 0.0001));
        float capNumerator = (fillHeight - vPositionLocal.y) * cos(rollRad) * cos(pitchRad)
          - vPositionLocal.x * sin(rollRad) * cos(pitchRad) + vPositionLocal.z * sin(pitchRad);
        float capDenominator = (inside.y * cos(rollRad) + inside.x * sin(rollRad)) * cos(pitchRad)
          - inside.z * sin(pitchRad);
        float topPath = capDenominator > 0.001 ? max(0.003, capNumerator / capDenominator) : 1.0;
        float bottomPath = inside.y < -0.001 ? max(0.003, (baseHeight - vPositionLocal.y) / inside.y) : 1.0;
        float coreSpan = sqrt(max(0.0, 1.0 - sq(vPositionLocal.x / max(radius, 0.001))));
        float path = clamp(min(backPath, min(topPath, bottomPath)) * mix(0.55, 1.55, coreSpan), 0.003, 0.25);
        float sideways = abs(vPositionLocal.x) / max(radius, 0.001);
        float edge = 1.0 - smoothstep(0.012, 0.055, path);
        float rimFraction = smoothstep(0.74, 0.98, sideways);
        vec3 absorption = mix(coreAbsorption, rimAbsorption, max(edge, rimFraction));
        vec3 color = exp(-absorption * path * pathMultiplier);
        float refractedEdge = exp(-sq((sideways - 0.94) / 0.055));
        float innerCaustic = exp(-sq((sideways - 0.78) / 0.09));
        vec3 thinWine = exp(-rimAbsorption * mix(0.018, 0.030, redWine));
        // Light focused through a red keeps the wine's hue: a longer path, brighter, never a pale wash.
        vec3 glowWine = mix(thinWine, min(exp(-rimAbsorption * 0.075) * 1.7, vec3(1.0)), redWine);
        color = mix(color, glowWine, 0.36 * innerCaustic);
        color *= 1.0 - 0.38 * refractedEdge;
        float heightT = clamp((vHeight - baseHeight) / max(fillHeight - baseHeight, 0.001), 0.0, 1.0);
        color *= mix(mix(1.12, 0.96, heightT), mix(1.05, 0.72, heightT), redWine);
        vec3 normal = normalize(vNormalWorld);
        vec3 viewDir = normalize(cameraPosition - vPositionWorld);
        vec3 reflected = reflect(-viewDir, normal);
        float broadLight = exp(-sq((reflected.x - 0.62) / 0.32)) * smoothstep(-0.60, 0.20, reflected.y);
        float narrowLight = exp(-sq((reflected.x + 0.72) / 0.16)) * smoothstep(-0.75, 0.0, reflected.y);
        float focalGlow = exp(-sq((vPositionLocal.x - radius * 0.43) / 0.019))
          * exp(-sq((vHeight - baseHeight - 0.022) / 0.035));
        color = mix(color, vec3(0.99, 0.98, 0.94), 0.07 * broadLight + 0.03 * narrowLight);
        color = mix(color, mix(vec3(1.0, 0.96, 0.84), glowWine, redWine), focalGlow * mix(0.42, 0.25, redWine));
        float darkCard = exp(-sq((vPositionLocal.x + radius * 0.75) / 0.008));
        color *= 1.0 - 0.15 * darkCard;
        color *= 1.0 - 0.08 * pow(edge, 3.0);
        #ifdef USE_PHOTO_LIGHTMAP
        float photoU = photoRect.x + clamp(vPositionLocal.x / max(radius, 0.001) * 0.5 + 0.5, 0.0, 1.0) * photoRect.z;
        float photoV = photoRect.y + heightT * photoRect.w;
        float photoLuma = dot(texture2D(photoLightmap, vec2(photoU, photoV)).rgb, vec3(0.2126, 0.7152, 0.0722));
        float centerLuma = dot(texture2D(photoLightmap, vec2(photoRect.x + 0.5 * photoRect.z, photoV)).rgb, vec3(0.2126, 0.7152, 0.0722));
        color *= mix(1.0, clamp(photoLuma / max(centerLuma, 0.08), 0.48, 1.45), photoWeight);
        #endif
        float bowlBase = 1.0 - smoothstep(baseHeight + 0.005, baseHeight + 0.022, vHeight);
        color *= 1.0 - 0.15 * bowlBase;
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

function wineSurfaceMaterial(appearance: WineAppearance, inst: WineInstance, surfaceRadius: number) {
  return new ShaderMaterial({
    side: DoubleSide,
    uniforms: {
      coreAbsorption: { value: new Vector3(...appearance.coreAbsorption) },
      rimAbsorption: { value: new Vector3(...appearance.rimAbsorption) },
      minPath: { value: inst.color === 'red' ? 0.035 : 0.018 },
      maxPath: { value: inst.color === 'red' ? (inst.glass === 'port' ? 0.17 : 0.22) : inst.glass === 'flute' ? 0.09 : 0.075 },
      surfaceRadius: { value: surfaceRadius },
    },
    vertexShader: `
      varying vec3 vPositionLocal;
      void main() {
        vPositionLocal = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vPositionLocal;
      uniform vec3 coreAbsorption;
      uniform vec3 rimAbsorption;
      uniform float minPath;
      uniform float maxPath;
      uniform float surfaceRadius;
      float sq(float x) { return x * x; } // pow() is undefined for a negative base in GLSL
      void main() {
        float radius = length(vPositionLocal.xz) / surfaceRadius;
        float edge = smoothstep(0.65, 1.0, radius);
        float path = mix(maxPath, minPath, pow(radius, 2.4));
        vec3 absorption = mix(coreAbsorption, rimAbsorption, edge);
        vec3 color = exp(-absorption * path);
        float broadReflection = exp(-sq((vPositionLocal.x + surfaceRadius * 0.38) / (surfaceRadius * 0.38)));
        color = mix(color, vec3(0.98), 0.018 * broadReflection);
        float front = smoothstep(-0.15, 0.50, vPositionLocal.z / surfaceRadius);
        float lens = smoothstep(0.86, 0.98, radius);
        color *= 1.0 - lens * mix(0.10, 0.47, front);
        float rearMeniscus = lens * (1.0 - front);
        vec3 thinWine = exp(-rimAbsorption * minPath * 0.42);
        float curvedRim = exp(-sq((radius - 0.88) / 0.055));
        float sideGlint = smoothstep(0.55, 0.9, abs(vPositionLocal.x) / surfaceRadius);
        color = mix(color, thinWine, 0.17 * rearMeniscus + 0.13 * curvedRim * sideGlint);
        color *= 1.0 - 0.17 * exp(-sq((radius - 0.96) / 0.022)) * front;
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

function indexedGeometry(vertices: Float32Array, indices: Uint32Array) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(vertices, 3));
  geometry.setIndex(new BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  return geometry;
}

function wineVolume(inst: WineInstance, photoTexture?: Texture) {
  const config = wineGeometryConfig(inst.glass);
  // One set of buffers for the life of the scene: each pose is written into them in place.
  const data = createWineMesh();
  updateWineMesh(data, 0, inst.glass);
  const meshPose = [0, 0, 0, 0];
  const appearance = wineAppearance(inst);
  const bodyGeometry = new BufferGeometry();
  bodyGeometry.setAttribute('position', new BufferAttribute(data.body, 3));
  bodyGeometry.setAttribute('normal', new BufferAttribute(data.bodyNormals, 3));
  bodyGeometry.setIndex(new BufferAttribute(data.bodyIndices, 1));
  const body = new Mesh(
    bodyGeometry,
    wineBodyMaterial(appearance, config.bottomHeight, config.fillHeight, inst.color === 'red', inst.style === 'sparkling',
      inst.style === 'sparkling' ? 0.10 : inst.style === 'fortified' ? 0.18 : 0.25,
      photoTexture, PHOTO_RECTS[inst.profileId]),
  );
  body.renderOrder = 1;
  const surface = new Mesh(
    indexedGeometry(data.surface, data.surfaceIndices),
    wineSurfaceMaterial(appearance, inst, config.surfaceRadius),
  );
  surface.renderOrder = 2;
  const rimGeometry = new BufferGeometry();
  rimGeometry.setAttribute('position', new BufferAttribute(data.rim, 3));
  const rim = new LineLoop(
    rimGeometry,
    new LineBasicMaterial({ color: new Color(...appearance.meniscusTint), transparent: true, opacity: 0.65, depthWrite: false }),
  );
  rim.renderOrder = 3;
  const wine = new Group();
  wine.add(body, surface, rim);
  const bubbleCount = inst.structure.carbonation === 'lively' ? 90 : inst.structure.carbonation === 'spritzy' ? 36 : 0;
  let bubbles: ShaderMaterial | undefined;
  if (bubbleCount) {
    const seeds = bubbleSeeds(inst.seed, bubbleCount);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(seeds.flatMap((seed) => [seed.x, seed.phase, seed.z])), 3));
    geometry.setAttribute('riseSpeed', new BufferAttribute(new Float32Array(seeds.map((seed) => seed.speed)), 1));
    bubbles = new ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false,
      uniforms: {
        elapsed: { value: 0 }, rollRad: { value: 0 }, pitchRad: { value: 0 },
        baseHeight: { value: config.bottomHeight + 0.017 }, fillHeight: { value: config.fillHeight },
      },
      vertexShader: `
        attribute float riseSpeed;
        uniform float elapsed;
        uniform float rollRad;
        uniform float pitchRad;
        uniform float baseHeight;
        uniform float fillHeight;
        varying float vVisible;
        varying float vPhase;
        void main() {
          vec3 bubble = position;
          vPhase = fract(position.y + elapsed * riseSpeed);
          bubble.y = mix(baseHeight, fillHeight - 0.002, vPhase);
          float level = fillHeight - bubble.x * tan(rollRad) + bubble.z * tan(pitchRad) / max(cos(rollRad), 0.1);
          vVisible = 1.0 - smoothstep(level - 0.007, level - 0.001, bubble.y);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(bubble, 1.0);
          gl_PointSize = 2.0 + 1.6 * fract(position.x * 1000.0 + position.z * 700.0);
        }
      `,
      fragmentShader: `
        varying float vVisible;
        varying float vPhase;
        float sq(float x) { return x * x; } // pow() is undefined for a negative base in GLSL
        void main() {
          float r = length(gl_PointCoord - vec2(0.5)) * 2.0;
          float ring = exp(-sq((r - 0.67) / 0.16));
          float glint = exp(-sq(length(gl_PointCoord - vec2(0.37, 0.35)) / 0.18));
          float alpha = (0.42 * ring + 0.55 * glint) * vVisible * smoothstep(0.0, 0.08, vPhase);
          if (alpha < 0.02) discard;
          gl_FragColor = vec4(vec3(0.98, 0.98, 0.92), alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    const points = new Points(geometry, bubbles);
    points.renderOrder = 2.5;
    wine.add(points);
  }
  return { wine, setElapsed(elapsed: number) {
    if (bubbles) bubbles.uniforms.elapsed!.value = elapsed;
  }, update(roll: number, pitch: number, cameraLocal: Vector3, waveAmp = 0, phase = 0) {
    (body.material as ShaderMaterial).uniforms.rollRad!.value = roll;
    (body.material as ShaderMaterial).uniforms.pitchRad!.value = pitch;
    (body.material as ShaderMaterial).uniforms.cameraLocal!.value.copy(cameraLocal);
    if (bubbles) {
      bubbles.uniforms.rollRad!.value = roll;
      bubbles.uniforms.pitchRad!.value = pitch;
    }
    // Sliding the glass (Look) only moves the camera relative to it; the wine shape depends on pose and wave alone.
    if (roll === meshPose[0] && pitch === meshPose[1] && waveAmp === meshPose[2] && phase === meshPose[3]) return;
    meshPose.splice(0, 4, roll, pitch, waveAmp, phase);
    updateWineMesh(data, roll, inst.glass, pitch, waveAmp, phase);
    body.geometry.getAttribute('position').needsUpdate = true;
    body.geometry.getAttribute('normal').needsUpdate = true;
    surface.geometry.getAttribute('position').needsUpdate = true;
    rim.geometry.getAttribute('position').needsUpdate = true;
    surface.geometry.computeVertexNormals();
  } };
}

export async function createGlassScene(canvas: HTMLCanvasElement, inst: WineInstance, onError: (reason: string) => void): Promise<GlassScene> {
  if (!PHOTO_RECTS[inst.profileId] || !PHOTO_GLASS[inst.profileId]) {
    // Checked before any GPU work, so an uncalibrated wine fails cleanly instead of leaking a half-built scene.
    throw new Error(`No glass photo calibration for ${inst.profileId}`);
  }
  const glassModelUrl = modelUrl(inst.glass);
  const [studioTexture, photoTexture, glassPhotoTexture, bakedTexture, glb] = await Promise.all([
    new RGBELoader().loadAsync('/glass/studio-small-04.hdr'),
    new TextureLoader().loadAsync('/glass/wine-photo-atlas.png'),
    new TextureLoader().loadAsync('/glass/empty-glass-atlas.png'),
    new TextureLoader().loadAsync(`/glass/${inst.glass}-lightmap.png`),
    new GLTFLoader().loadAsync(glassModelUrl),
  ]);
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.resetState(); // defensive: a pooled context whose previous scene failed before dispose() is not at defaults
  renderer.outputColorSpace = SRGBColorSpace;
  const tone = TONE[toneFor(inst.list)];
  renderer.toneMapping = tone.mapping;
  renderer.toneMappingExposure = tone.exposure;

  const scene = new Scene();
  scene.background = STAGE;
  scene.add(new AmbientLight('#ffffff', 0.7));
  const backdrop = new Mesh(new PlaneGeometry(0.3, 0.5), new ShaderMaterial({
    toneMapped: false,
    uniforms: { base: { value: STAGE } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 base;
      varying vec2 vUv;
      void main() {
        float sideLight = smoothstep(0.40, 0.60, vUv.x);
        float horizontalFade = smoothstep(0.18, 0.35, vUv.x) * (1.0 - smoothstep(0.65, 0.82, vUv.x));
        float verticalFade = smoothstep(0.02, 0.20, vUv.y) * (1.0 - smoothstep(0.80, 0.98, vUv.y));
        float studio = horizontalFade * verticalFade;
        gl_FragColor = vec4(base * (1.0 + studio * (-0.15 + 0.22 * sideLight)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }));
  backdrop.position.set(0, 0.12, -0.24);
  scene.add(backdrop);
  const pmrem = new PMREMGenerator(renderer);
  studioTexture.mapping = EquirectangularReflectionMapping;
  const environment = pmrem.fromEquirectangular(studioTexture);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.5;
  photoTexture.colorSpace = SRGBColorSpace;
  glassPhotoTexture.colorSpace = SRGBColorSpace;

  // The lightmaps were rendered with this framing; changing it would slide every baked reflection off the bowl.
  const lightmapFrameHalfHeight = inst.glass === 'port' ? 0.125 : inst.glass === 'flute' ? 0.16 : 0.15;
  const frameHalfHeight = lightmapFrameHalfHeight * VIEW_FRAME_SCALE;
  const cameraTargetY = inst.glass === 'port' ? 0.0865 : inst.glass === 'flute' ? 0.116 : 0.115;
  const pivotHeight = inst.glass === 'port' ? 0.075 : inst.glass === 'flute' ? 0.11 : 0.115;
  const camera = new OrthographicCamera(-0.105, 0.105, frameHalfHeight, -frameHalfHeight, 0.01, 2);
  camera.position.set(0.10, cameraTargetY + 0.115, 0.55);
  camera.lookAt(0, cameraTargetY, 0);
  bakedTexture.colorSpace = SRGBColorSpace;
  const referenceCamera = new OrthographicCamera(
    -lightmapFrameHalfHeight * 1059 / 1347, lightmapFrameHalfHeight * 1059 / 1347,
    lightmapFrameHalfHeight, -lightmapFrameHalfHeight, 0.01, 2,
  );
  referenceCamera.position.copy(camera.position);
  referenceCamera.lookAt(0, cameraTargetY, 0);
  referenceCamera.updateProjectionMatrix();
  referenceCamera.updateMatrixWorld();
  const photoMatrix = new Matrix4().multiplyMatrices(referenceCamera.projectionMatrix, referenceCamera.matrixWorldInverse);

  const pivot = new Group();
  pivot.position.y = pivotHeight;
  scene.add(pivot);
  const glass = new Group();
  glass.position.y = -pivotHeight;
  pivot.add(glass);
  const liquid = wineVolume(inst, photoTexture);
  glass.add(liquid.wine);
  // Look: straight down onto the tilted glass lying over this round's page, drawn over the side view as it fades in.
  const cardTexture = makeLookCardTexture(lookPageFor(inst.seed));
  const wineLevels = wineGeometryConfig(inst.glass);
  const profileTable = wineProfileTable(inst.glass, TOP_VIEW_SAMPLES);
  const topView = new Mesh(new PlaneGeometry(2, 2), topViewMaterial({
    table: profileTable, page: cardTexture, pageSize: { width: PAGE_WIDTH, height: PAGE_WIDTH / CARD_ASPECT },
    coreAbsorption: wineAppearance(inst).coreAbsorption, rimAbsorption: wineAppearance(inst).rimAbsorption,
    lipRadius: profileTable.radii[profileTable.radii.length - 1]!, stage: STAGE,
  }));
  const topViewUniforms = (topView.material as ShaderMaterial).uniforms;
  const wineCentre = new Vector3();
  topView.frustumCulled = false;
  topView.renderOrder = 20;
  topView.visible = false;
  scene.add(topView);

  const causticPath = inst.color === 'red' ? 0.05 : 0.12;
  const causticLight = wineAppearance(inst).coreAbsorption.map((a) => Math.exp(-a * causticPath));
  const causticPeak = Math.max(...causticLight, 0.001);
  const shadow = new Mesh(
    new CircleGeometry(0.078, 64),
    new ShaderMaterial({
      toneMapped: false,
      transparent: true,
      depthWrite: false,
      uniforms: {
        wineLight: { value: new Vector3(...causticLight.map((c) => c / causticPeak)) },
        table: { value: STAGE },
        lift: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 wineLight;
        uniform vec3 table;
        uniform float lift;
        varying vec2 vUv;
        float sq(float x) { return x * x; } // pow() is undefined for a negative base in GLSL
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          float contact = 0.25 * exp(-sq(r / 0.52));
          float foot = 0.12 * exp(-sq((r - 0.62) / 0.055));
          // Light through the wine lands on the table in front of the glass, in the wine's own color.
          float c = length((p - vec2(-0.08, -0.78)) * vec2(1.0, 1.9));
          float caustic = (0.20 * exp(-sq(c / 0.42)) + 0.14 * exp(-sq(c / 0.14))) * (1.0 - lift);
          vec3 shade = vec3(0.30, 0.29, 0.27) * mix(vec3(1.0), wineLight, 0.5);
          vec3 lit = min(table * mix(vec3(1.0), wineLight, 0.8) * 1.15, vec3(1.0));
          float shadeAlpha = (contact + foot) * (1.0 - 0.7 * lift);
          float alpha = shadeAlpha + caustic;
          gl_FragColor = vec4((shade * shadeAlpha + lit * caustic) / max(alpha, 0.0001), min(alpha, 0.8));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  const shadowUniforms = (shadow.material as ShaderMaterial).uniforms;
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.001;
  scene.add(shadow);

  const bowlMesh = glb.scene.getObjectByName('Bowl') as Mesh;
  const bowlPositions = bowlMesh.geometry.getAttribute('position') as BufferAttribute;
  let lipHeight = -Infinity;
  let lipRadius = 0;
  for (let index = 0; index < bowlPositions.count; index++) {
    const y = bowlPositions.getY(index);
    if (y > lipHeight + 0.0001) { lipHeight = y; lipRadius = Math.hypot(bowlPositions.getX(index), bowlPositions.getZ(index)); }
    else if (Math.abs(y - lipHeight) < 0.0001) lipRadius = Math.max(lipRadius, Math.hypot(bowlPositions.getX(index), bowlPositions.getZ(index)));
  }
  const glassMaterial = new MeshPhysicalMaterial({
    color: '#ffffff', metalness: 0, roughness: 0.028, toneMapped: false,
    transmission: 1, ior: 1.52, thickness: 0.0008,
    envMapIntensity: 0.55, depthWrite: false, side: FrontSide,
  });
  glb.scene.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    if (node.name === 'Stem' || node.name === 'Foot') {
      const solidGlass = glassMaterial.clone();
      solidGlass.thickness = node.name === 'Foot' ? 0.003 : 0.002;
      solidGlass.envMapIntensity = GLASS_LIGHT.solidEnv;
      // At 18% opacity refraction is invisible, and transmission costs a second full-scene render every frame.
      solidGlass.transmission = 0;
      solidGlass.transparent = true;
      solidGlass.opacity = 0.18;
      node.material = solidGlass;
    } else {
      node.material = glassMaterial;
      node.visible = false;
    }
    node.renderOrder = 3;
  });
  const reflectionLayer = glb.scene.clone(true);
  const geometryConfig = wineGeometryConfig(inst.glass);
  const bowlMaterial = bakedGlassMaterial(bakedTexture, photoMatrix, geometryConfig.bottomHeight, geometryConfig.fillHeight, lipHeight, GLASS_LIGHT.bowl);
  const stemMaterial = photographicGlassMaterial(glassPhotoTexture, inst, geometryConfig.bottomHeight, geometryConfig.fillHeight, GLASS_LIGHT.stem);
  // The foot is a near-flat disc: a photo projected by x and height smears into streaks across it,
  // so it gets a rim-and-ring material sized to its own radius instead.
  const footPositions = (glb.scene.getObjectByName('Foot') as Mesh).geometry.getAttribute('position') as BufferAttribute;
  let footRadius = 0;
  for (let index = 0; index < footPositions.count; index++)
    footRadius = Math.max(footRadius, Math.hypot(footPositions.getX(index), footPositions.getZ(index)));
  const footMaterial = footEdgeMaterial(footRadius);
  // The stem's radius at mid-height, past its flares, for the glass outline in Look.
  const stemPositions = (glb.scene.getObjectByName('Stem') as Mesh).geometry.getAttribute('position') as BufferAttribute;
  let stemLow = Infinity, stemHigh = -Infinity, stemRadius = 0;
  for (let index = 0; index < stemPositions.count; index++) { stemLow = Math.min(stemLow, stemPositions.getY(index)); stemHigh = Math.max(stemHigh, stemPositions.getY(index)); }
  for (let index = 0; index < stemPositions.count; index++) {
    const y = stemPositions.getY(index);
    if (Math.abs(y - (stemLow + stemHigh) / 2) < (stemHigh - stemLow) / 6) stemRadius = Math.max(stemRadius, Math.hypot(stemPositions.getX(index), stemPositions.getZ(index)));
  }
  topViewUniforms.stemRadius!.value = stemRadius;
  topViewUniforms.footRadius!.value = footRadius;
  reflectionLayer.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    node.material = node.name === 'Bowl' ? bowlMaterial : node.name === 'Foot' ? footMaterial : stemMaterial;
    node.renderOrder = 4;
    node.visible = true;
  });
  glass.add(glb.scene, reflectionLayer);
  const legConfig = legParams(inst.structure);
  // A swirl wets the wall above the wine; legs run from that line down to the surface.
  const legTop = Math.min(lipHeight - 0.024, geometryConfig.fillHeight + 0.026);
  // Legs are the wine itself, seen thin against the glass: its own color at a short path, darkened where it refracts.
  const thinWine = wineAppearance(inst).rimAbsorption.map((a) => Math.exp(-a * 0.012));
  const legColor = new Color().setRGB(...(thinWine.map((c) => c * (inst.color === 'red' ? 0.55 : 0.62)) as [number, number, number]));
  const legRows = 4; // wetted line, neck, droplet, rounded tip
  const legMeshes = Array.from({ length: legConfig.count }, () => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(legRows * 2 * 3), 3));
    geometry.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 6, 6, 5, 7]);
    const material = new MeshBasicMaterial({
      color: legColor, transparent: true, opacity: 0, depthWrite: false, depthTest: false, side: DoubleSide,
    });
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = 3.6;
    mesh.visible = false;
    glass.add(mesh);
    return mesh;
  });
  // Drawn wider than life: a true 0.4-0.9 mm leg is one or two pixels on a phone and simply disappears.
  const legHalfWidth = Math.max(0.001, legConfig.thicknessMetres * 2.8);
  const showLeg = (mesh: Mesh, leg: Leg | undefined) => {
    mesh.visible = Boolean(leg);
    if (!leg) return;
    const startY = legTop + leg.startOffsetMetres;
    const headY = Math.max(geometryConfig.fillHeight + 0.002, startY - 0.003 - leg.distanceMetres);
    const rows: [number, number][] = [
      [startY, 0.55], [Math.min(startY, headY + 0.0025), 0.75], [headY, 1], [headY - 0.0014, 0.35],
    ];
    const tangentX = -Math.sin(leg.azimuth);
    const tangentZ = Math.cos(leg.azimuth);
    const positions = (mesh.geometry.getAttribute('position') as BufferAttribute);
    rows.forEach(([y, widthScale], row) => {
      const radius = innerRadiusAt(y, inst.glass) + 0.0008;
      const wander = row >= 2 ? 0.0005 * Math.sin(leg.azimuth * 9 + leg.ageSec * 2) : 0;
      for (const side of [0, 1]) {
        const offset = (side === 0 ? -1 : 1) * legHalfWidth * widthScale * (0.6 + 0.4 * leg.opacity);
        positions.setXYZ(row * 2 + side,
          radius * Math.cos(leg.azimuth) + tangentX * (offset + wander),
          y,
          radius * Math.sin(leg.azimuth) + tangentZ * (offset + wander));
      }
    });
    positions.needsUpdate = true;
    (mesh.material as MeshBasicMaterial).opacity = 0.85 * leg.opacity;
  };
  // The wine film the swirl leaves on the wall, fading as the legs drain.
  const filmBand = (() => {
    const segments = 72, bandRows = 6;
    const vertices: number[] = [], along: number[] = [], indices: number[] = [];
    for (let row = 0; row <= bandRows; row++) {
      const t = row / bandRows;
      const y = geometryConfig.fillHeight - 0.002 + (legTop - geometryConfig.fillHeight + 0.004) * t;
      const radius = innerRadiusAt(y, inst.glass) + 0.0006;
      for (let side = 0; side <= segments; side++) {
        const angle = side * 2 * Math.PI / segments;
        vertices.push(radius * Math.cos(angle), y, radius * Math.sin(angle));
        along.push(t);
        if (row < bandRows && side < segments) {
          const a = row * (segments + 1) + side, b = a + segments + 1;
          indices.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3));
    geometry.setAttribute('along', new BufferAttribute(new Float32Array(along), 1));
    geometry.setIndex(indices);
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, side: DoubleSide,
      uniforms: { strength: { value: 0 }, tint: { value: legColor } },
      vertexShader: `
        attribute float along;
        varying float vAlong;
        void main() { vAlong = along; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: `
        uniform float strength;
        uniform vec3 tint;
        varying float vAlong;
        void main() {
          float alpha = strength * 0.2 * pow(1.0 - vAlong, 1.4) * smoothstep(0.0, 0.12, vAlong);
          if (alpha < 0.004) discard;
          gl_FragColor = vec4(tint, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = 3.5;
    glass.add(mesh);
    return material;
  })();
  const lipVertices = new Float32Array(128 * 3);
  for (let index = 0; index < 128; index++) {
    const angle = index * 2 * Math.PI / 128;
    lipVertices[index * 3] = (lipRadius + 0.0002) * Math.cos(angle);
    lipVertices[index * 3 + 1] = lipHeight + 0.0002;
    lipVertices[index * 3 + 2] = (lipRadius + 0.0002) * Math.sin(angle);
  }
  const lipGeometry = new BufferGeometry();
  lipGeometry.setAttribute('position', new BufferAttribute(lipVertices, 3));
  const glassLip = new LineLoop(lipGeometry, new LineBasicMaterial({ color: '#575b5a', transparent: true, opacity: 0.32, depthTest: false, depthWrite: false, toneMapped: false }));
  glassLip.renderOrder = 5;
  glass.add(glassLip);

  let disposed = false;
  let lastRoll = Number.NaN;
  let lastLookX = Number.NaN;
  let lastSurfaceRoll = Number.NaN;
  let lastSurfacePitch = Number.NaN;
  let lastWaveAmp = Number.NaN;
  let lastPhase = Number.NaN;
  let lastFrameTime = 0;
  let liquidState = IDLE_LIQUID;
  let currentLegs: Leg[] = [];
  // Swirls made before this scene existed (before a sheet round trip or a context restore) are history, not new legs.
  let lastSwirlCount: number | undefined;
  let lastWidth = 0;
  let lastHeight = 0;
  const cameraLocal = new Vector3();
  const resize = (width: number, height: number) => {
    if (disposed) return;
    width = Math.max(1, width);
    height = Math.max(1, height);
    if (width !== lastWidth || height !== lastHeight) {
      renderer.setSize(width, height, false);
      camera.left = -frameHalfHeight * width / height;
      camera.right = frameHalfHeight * width / height;
      camera.updateProjectionMatrix();
      lastWidth = width;
      lastHeight = height;
    }
  };
  const render = (live: EngineLive, time: number, lookProgress = 0, lookDrag = 0, swirlCount = 0) => {
    if (disposed) return;
    const look = Math.max(0, Math.min(1, lookProgress));
    const drag = Math.max(-1, Math.min(1, lookDrag));
    pivot.position.x = look * 0.025 * drag; // dragging while holding slides the glass across the text
    shadow.position.x = pivot.position.x;
    const { roll, pitch } = glassPose(live.rollRad, live.pitchRad);
    pivot.rotation.z = roll;
    pivot.rotation.x = pitch;
    // A tilted glass has been lifted: its contact shadow softens and the caustic leaves the table.
    shadowUniforms.lift!.value = Math.min(1, Math.max(0, (Math.abs(roll) + Math.abs(pitch) - 0.05) / 0.45));
    const dt = lastFrameTime ? (time - lastFrameTime) / 1000 : 1 / 60;
    lastFrameTime = time;
    liquidState = liquidStep(liquidState, {
      roll, pitch, swirlVector: live.swirlVector, swirlActive: live.swirlActive, bodyPos: inst.structure.bodyPos,
    }, dt);
    canvas.dataset.wave = liquidState.waveAmp.toFixed(3);
    const swirlOffset = 0.016 * liquidState.waveAmp;
    pivot.position.x += swirlOffset * Math.cos(liquidState.phase);
    pivot.position.z = swirlOffset * Math.sin(liquidState.phase);
    shadow.position.x = pivot.position.x;
    shadow.position.z = pivot.position.z;
    canvas.dataset.swirlOffset = swirlOffset.toFixed(3);
    if (Math.abs(liquidState.surfaceRoll - lastSurfaceRoll) > 0.005
      || Math.abs(liquidState.surfacePitch - lastSurfacePitch) > 0.005
      || Math.abs(liquidState.waveAmp - lastWaveAmp) > 0.005
      || (liquidState.waveAmp > 0.005 && Math.abs(liquidState.phase - lastPhase) > 0.005)
      || Math.abs(pivot.position.x - lastLookX) > 0.001 || !Number.isFinite(lastRoll)) {
      glass.updateWorldMatrix(true, false);
      cameraLocal.copy(camera.position);
      glass.worldToLocal(cameraLocal);
      liquid.update(liquidState.surfaceRoll, liquidState.surfacePitch, cameraLocal,
        liquidState.waveAmp, liquidState.phase);
      lastRoll = roll;
      lastLookX = pivot.position.x;
      lastSurfaceRoll = liquidState.surfaceRoll;
      lastSurfacePitch = liquidState.surfacePitch;
      lastWaveAmp = liquidState.waveAmp;
      lastPhase = liquidState.phase;
    }
    if (lastSwirlCount !== undefined && swirlCount > lastSwirlCount) currentLegs = spawnLegs(legConfig, time / 1000);
    lastSwirlCount = swirlCount;
    currentLegs = legStep(currentLegs, legConfig, time / 1000);
    legMeshes.forEach((mesh, index) => showLeg(mesh, currentLegs[index]));
    filmBand.uniforms.strength!.value = Math.max(liquidState.waveAmp, currentLegs[0]?.opacity ?? 0);
    canvas.dataset.legs = String(currentLegs.length);
    if (inst.structure.carbonation !== 'NA') liquid.setElapsed(time / 1000);
    topView.visible = look > 0.001;
    if (topView.visible) {
      glass.updateWorldMatrix(true, false);
      const zoom = 1 + 0.35 * (1 - look); // the view settles in from slightly wider as it fades up
      const aspect = lastWidth && lastHeight ? lastWidth / lastHeight : 1;
      (topViewUniforms.halfSize!.value as Vector2).set(TOP_VIEW_HALF_HEIGHT * zoom * aspect, TOP_VIEW_HALF_HEIGHT * zoom);
      topViewUniforms.look!.value = look;
      (topViewUniforms.worldToGlass!.value as Matrix4).copy(glass.matrixWorld).invert();
      // Follow the wine's centre as the tilt carries it, but not the Look slide, which moves the glass over the text.
      wineCentre.set(0, wineLevels.fillHeight, 0);
      glass.localToWorld(wineCentre);
      // ...and keep the view on the page, so a flute tipped far over never runs off its edge onto the table.
      const half = topViewUniforms.halfSize!.value as Vector2;
      const inset = 0.004; // keep the paper's edge just out of view
      const pageHalfW = Math.max(0, PAGE_WIDTH / 2 - half.x - inset), pageHalfH = Math.max(0, PAGE_WIDTH / CARD_ASPECT / 2 - half.y - inset);
      (topViewUniforms.viewCenter!.value as Vector2).set(
        Math.max(-pageHalfW, Math.min(pageHalfW, wineCentre.x - pivot.position.x)),
        Math.max(-pageHalfH, Math.min(pageHalfH, wineCentre.z)));
      const surface = surfacePlane(wineLevels.fillHeight, liquidState.surfaceRoll, liquidState.surfacePitch);
      (topViewUniforms.surfaceNormal!.value as Vector3).set(surface.normal.x, surface.normal.y, surface.normal.z);
      topViewUniforms.surfaceOffset!.value = surface.offset;
      // The centre always reads as the calibrated core path: the same intensity however far the glass is tilted.
      const core = Math.max(0.005, corePath(profileTable, wineLevels.fillHeight, { roll, pitch }, surface));
      topViewUniforms.corePath!.value = core;
      topViewUniforms.pathScale!.value = TOP_VIEW_PASSES * CORE_PATH_METRES / core;
    }
    try { renderer.render(scene, camera); }
    catch (error) { onError(String(error)); }
  };
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    const geometries = new Set<BufferGeometry>();
    const materials = new Set<Material>();
    scene.traverse((node) => {
      if (!(node instanceof Mesh || node instanceof LineLoop || node instanceof Points)) return;
      geometries.add(node.geometry);
      const nodeMaterials = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of nodeMaterials) materials.add(material);
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    environment.dispose();
    studioTexture.dispose();
    photoTexture?.dispose();
    glassPhotoTexture?.dispose();
    bakedTexture?.dispose();
    cardTexture.dispose();
    pmrem.dispose();
    // three's WebGLRenderer builds placeholder 3D textures while constructing, before it resets anything, so a
    // pooled context must be handed back at GL defaults (pixel-store flags included) or the next upload fails.
    renderer.resetState();
    renderer.dispose();
  };
  return { render, resize, dispose };
}
