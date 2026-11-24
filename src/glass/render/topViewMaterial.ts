import { Color, Matrix4, ShaderMaterial, Vector2, Vector3, type Texture } from 'three';
import type { ProfileTable } from '../topView';
import type { LinearRGB } from './wineAppearance';
import { WALL_INSET } from './wineGeometry';

export const TOP_VIEW_SAMPLES = 64;
/** The glass wall's thickness outside the wine's inset profile, and the foot's, in metres. */
const GLASS_WALL = 0.0012, FOOT_THICKNESS = 0.003;

/**
 * The top-down Look view: a full-screen pass that looks straight down onto the tilted glass lying over the printed
 * page. Each pixel follows a vertical ray through the wine (the GLSL below is a line-for-line port of
 * pathThroughWine in ../topView.ts, which the unit tests pin) and tints the page by Beer-Lambert absorption.
 * Paths are scaled so the path through the wine's centre reads as the calibrated core path (crossed twice, down to
 * the page and back), so the core shows the wine's intensity the same way at any tilt and the thin layer toward the
 * edge shows its rim hue.
 */
export function topViewMaterial(o: {
  table: ProfileTable; page: Texture; pageSize: { width: number; height: number };
  coreAbsorption: LinearRGB; rimAbsorption: LinearRGB; lipRadius: number; stage: Color;
}) {
  if (o.table.radii.length !== TOP_VIEW_SAMPLES) throw new Error(`top view needs ${TOP_VIEW_SAMPLES} profile samples`);
  return new ShaderMaterial({
    toneMapped: false, // the page and the light through the wine, as a camera would record them
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: {
      look: { value: 0 },
      halfSize: { value: new Vector2(0.06, 0.075) },
      viewCenter: { value: new Vector2(0, 0) },
      worldToGlass: { value: new Matrix4() },
      surfaceNormal: { value: new Vector3(0, 1, 0) },
      surfaceOffset: { value: 0 },
      pathScale: { value: 1 },
      corePath: { value: 0.05 },
      radii: { value: Array.from(o.table.radii) },
      bottom: { value: o.table.bottom },
      top: { value: o.table.top },
      lipRadius: { value: o.lipRadius },
      widest: { value: Math.max(...o.table.radii) },
      wallInset: { value: WALL_INSET },
      wall: { value: GLASS_WALL },
      stemRadius: { value: 0.0035 }, // the scene sets the stem and foot from the glass model once it loads
      footRadius: { value: 0.04 },
      footThickness: { value: FOOT_THICKNESS },
      coreAbsorption: { value: new Vector3(...o.coreAbsorption) },
      rimAbsorption: { value: new Vector3(...o.rimAbsorption) },
      page: { value: o.page },
      pageSize: { value: new Vector2(o.pageSize.width, o.pageSize.height) },
      stage: { value: o.stage },
    },
    vertexShader: `
      varying vec2 vScreen;
      void main() {
        vScreen = position.xy;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      #define SAMPLES ${TOP_VIEW_SAMPLES}
      #define COARSE_STEPS 40
      #define REFINE_STEPS 10
      #define OUTLINE_STEPS 48
      varying vec2 vScreen;
      uniform float look;
      uniform vec2 halfSize;
      uniform vec2 viewCenter;
      uniform mat4 worldToGlass;
      uniform vec3 surfaceNormal;
      uniform float surfaceOffset;
      uniform float pathScale;
      uniform float corePath;
      uniform float radii[SAMPLES];
      uniform float bottom;
      uniform float top;
      uniform float lipRadius;
      uniform float widest;
      uniform float wallInset;
      uniform float wall;
      uniform float stemRadius;
      uniform float footRadius;
      uniform float footThickness;
      uniform vec3 coreAbsorption;
      uniform vec3 rimAbsorption;
      uniform sampler2D page;
      uniform vec2 pageSize;
      uniform vec3 stage;
      float sq(float x) { return x * x; }

      float radiusAt(float y) {
        if (y < bottom || y > top) return -1.0;
        float f = (y - bottom) / (top - bottom) * float(SAMPLES - 1);
        int i = int(min(float(SAMPLES - 2), floor(f)));
        return mix(radii[i], radii[i + 1], f - float(i));
      }
      bool insideWine(vec3 p) {
        float r = radiusAt(p.y);
        return r >= 0.0 && length(p.xz) <= r && dot(surfaceNormal, p) <= surfaceOffset;
      }
      float bisect(vec3 o, vec3 d, float outside, float inWine) {
        float a = outside, b = inWine;
        for (int k = 0; k < REFINE_STEPS; k++) {
          float mid = 0.5 * (a + b);
          if (insideWine(o + d * mid)) b = mid; else a = mid;
        }
        return 0.5 * (a + b);
      }
      float pathThroughWine(vec3 o, vec3 d, float maxT) {
        float t0 = 0.0, t1 = maxT;
        if (abs(d.y) > 1e-9) {
          float a = (bottom - o.y) / d.y, b = (top - o.y) / d.y;
          t0 = max(t0, min(a, b)); t1 = min(t1, max(a, b));
        } else if (o.y < bottom || o.y > top) return 0.0;
        if (t1 <= t0) return 0.0;
        float a2 = d.x * d.x + d.z * d.z, b2 = o.x * d.x + o.z * d.z;
        float tNear = a2 > 1e-12 ? clamp(-b2 / a2, t0, t1) : t0;
        if (sq(o.x + d.x * tNear) + sq(o.z + d.z * tNear) > widest * widest) return 0.0;
        float step = (t1 - t0) / float(COARSE_STEPS);
        float facing = dot(surfaceNormal, d);
        float tPlane = abs(facing) > 1e-9 ? (surfaceOffset - dot(surfaceNormal, o)) / facing : -1.0;
        float entry;
        if (tPlane >= t0 && tPlane < t1 && insideWine(o + d * (tPlane + 1e-7))) entry = tPlane;
        else {
          int found = -1;
          for (int i = 0; i <= COARSE_STEPS; i++) {
            if (insideWine(o + d * (t0 + float(i) * step))) { found = i; break; }
          }
          if (found < 0) return 0.0;
          entry = found == 0 ? t0 : bisect(o, d, t0 + float(found - 1) * step, t0 + float(found) * step);
        }
        float t = entry;
        for (int i = 0; i <= COARSE_STEPS; i++) {
          if (t + step < t1 && insideWine(o + d * (t + step))) t += step; else break;
        }
        float exitT = (t + step >= t1 && insideWine(o + d * t1)) ? t1 : bisect(o, d, min(t + step, t1), t);
        return max(0.0, exitT - entry);
      }

      // Port of bowlRadiusAt, stemGap and outlineDistance in ../topView.ts.
      float bowlRadiusAt(float y) {
        if (y < bottom || y > top) return -1.0;
        return max(stemRadius, radiusAt(y) / wallInset + wall);
      }
      float stemGap(vec3 o, vec3 d) {
        float base = footThickness, len = bottom - base;
        float across = 1.0 - d.y * d.y;
        vec3 w = vec3(o.x, o.y - base, o.z);
        if (across < 1e-9) return length(o.xz) - stemRadius;
        float s = clamp((w.y - d.y * dot(d, w)) / across, 0.0, len);
        float t = d.y * s - dot(d, w);
        vec3 p = o + d * t;
        return length(vec3(p.x, p.y - base - s, p.z)) - stemRadius;
      }
      float outlineDistance(vec3 o, vec3 d, float maxT) {
        // Exact skip, as in pathThroughWine: a ray that never comes within the glass's widest radius (plus the few
        // millimetres the outline is drawn across) is far outside; most of the view is.
        float outerMax = max(footRadius, widest / wallInset + wall) + 0.005;
        float a2 = d.x * d.x + d.z * d.z, b2 = o.x * d.x + o.z * d.z;
        float tNear = a2 > 1e-12 ? clamp(-b2 / a2, 0.0, maxT) : 0.0;
        if (sq(o.x + d.x * tNear) + sq(o.z + d.z * tNear) > outerMax * outerMax) return 1.0;
        float nearest = stemGap(o, d);
        if (abs(d.y) > 1e-9) nearest = min(nearest, length((o + d * ((0.5 * footThickness - o.y) / d.y)).xz) - footRadius);
        float t0 = 0.0, t1 = maxT;
        if (abs(d.y) > 1e-9) {
          float a = (bottom - o.y) / d.y, b = (top - o.y) / d.y;
          t0 = max(t0, min(a, b)); t1 = min(t1, max(a, b));
        }
        if (t1 <= t0) return nearest;
        for (int i = 0; i <= OUTLINE_STEPS; i++) {
          vec3 p = o + d * (t0 + (t1 - t0) * float(i) / float(OUTLINE_STEPS));
          float r = bowlRadiusAt(p.y);
          if (r >= 0.0) nearest = min(nearest, length(p.xz) - r);
        }
        return nearest;
      }

      void main() {
        // Looking straight down: screen right is world +x, screen up is away from the taster (world -z). The view
        // follows the wine as it pools toward the lip; the page stays put on the table.
        vec3 world = vec3(viewCenter.x + vScreen.x * halfSize.x, 0.4, viewCenter.y - vScreen.y * halfSize.y);
        vec2 uv = vec2(0.5 + world.x / pageSize.x, 0.5 - world.z / pageSize.y);
        vec3 color = (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) ? texture2D(page, uv).rgb : stage;
        vec3 origin = (worldToGlass * vec4(world, 1.0)).xyz;
        vec3 dir = normalize(mat3(worldToGlass) * vec3(0.0, -1.0, 0.0));
        float path = pathThroughWine(origin, dir, 0.5);
        if (path > 0.0) {
          float depth = clamp(path / corePath, 0.0, 1.0);
          vec3 absorption = mix(rimAbsorption, coreAbsorption, smoothstep(0.0, 0.45, depth));
          color *= exp(-absorption * path * pathScale);
          // The meniscus catches light where the wine thins against the glass, and the surface reflects a window.
          color = mix(color, vec3(1.0), 0.22 * (1.0 - smoothstep(0.0004, 0.0018, path)));
          vec2 fromCentre = (world.xz - viewCenter - vec2(-0.024, -0.020)) / vec2(0.007, 0.0035);
          color = mix(color, vec3(1.0), 0.55 * exp(-dot(fromCentre, fromCentre)));
        }
        // The glass: one outline around everything it covers (bowl, stem, foot) as seen from above, glass-grey inside
        // it, and the rim as a lighter ring within. Tilted, the rim's ellipse stays inside the outline.
        float outline = outlineDistance(origin, dir, 0.6);
        if (outline < 0.0) color *= 0.95;
        color *= 1.0 - 0.7 * exp(-sq((outline + 0.0005) / 0.0006));
        color = mix(color, vec3(1.0), 0.45 * exp(-sq((outline + 0.0017) / 0.0006)));
        float tLip = (top - origin.y) / dir.y;
        float fromLip = length((origin + dir * tLip).xz) - lipRadius;
        color *= 1.0 - 0.35 * exp(-sq(fromLip / 0.0006));
        color = mix(color, vec3(1.0), 0.35 * exp(-sq((fromLip + 0.0013) / 0.0005)));
        gl_FragColor = vec4(color, look);
        #include <colorspace_fragment>
      }
    `,
  });
}
