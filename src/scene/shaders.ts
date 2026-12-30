import { HALF } from '@/terrain/heightfield'

/** Uniforms every material in the scene shares, updated once per frame. */
const COMMON = /* glsl */ `
  uniform vec3 uSkyTop;
  uniform vec3 uSkyBottom;
  uniform vec2 uResolution;
  uniform vec2 uFog;
  uniform float uRise;
  uniform float uVeil;
  uniform float uCheer;
  uniform float uTime;
  uniform float uProgress;
  uniform float uRouteLength;
  uniform vec3 uHead;
  uniform vec3 uPath;
  uniform vec3 uShadow;
  uniform vec3 uSun;
`

/**
 * The terrain fades into exactly the colour behind it, so it has no edge. The
 * veil hides all of it while one landscape is exchanged for another.
 */
const MIST = /* glsl */ `
  vec3 sky() {
    return mix(uSkyBottom, uSkyTop, smoothstep(0.25, 1.0, gl_FragCoord.y / uResolution.y));
  }
  vec3 mist(vec3 color, vec3 world) {
    float edge = smoothstep(0.63, 0.95, length(world.xz) / ${HALF.toFixed(1)});
    float depth = 0.75 * smoothstep(uFog.x, uFog.y, distance(world, cameraPosition));
    return mix(color, sky(), max(max(edge, depth), uVeil));
  }
`

/** Colour that the finished part of the route casts on its surroundings. */
const ROUTE_GLOW = /* glsl */ `
  vec3 routeGlow(vec3 color, vec2 route, vec3 world, float strength) {
    // Behind the marker the glow follows the line, at the marker it is round.
    float behind = (uProgress - route.y) * uRouteLength;
    float line = exp(-route.x * route.x * 0.75) * smoothstep(3.75, 2.25, route.x);
    float head = distance(world.xz, uHead.xz);
    float glow = max(line * smoothstep(-0.5, 5.0, behind), exp(-head * head * 0.3));
    return mix(color, uPath, glow * strength);
  }
`

const OUTPUT = /* glsl */ `
  #include <colorspace_fragment>
`

export const skyShader = {
  vertexShader: /* glsl */ `
    void main() {
      gl_Position = vec4(position.xy, 1.0, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    ${COMMON}
    ${MIST}
    void main() {
      gl_FragColor = vec4(sky(), 1.0);
      ${OUTPUT}
    }
  `,
}

export const landShader = {
  vertexShader: /* glsl */ `
    ${COMMON}
    attribute vec2 aRoute;
    attribute float aSunlight;
    attribute float aOpenness;
    attribute float aShore;
    attribute float aSteepness;
    varying float vShore;
    varying float vSteepness;
    varying vec3 vWorld;
    varying vec3 vNormal;
    varying vec2 vRoute;
    varying float vHeight;
    varying float vSunlight;
    varying float vOpenness;
    void main() {
      vHeight = position.y;
      vSteepness = aSteepness;
      vNormal = normal;
      vRoute = aRoute;
      vSunlight = aSunlight;
      vOpenness = aOpenness;
      vShore = aShore;
      vWorld = vec3(position.x, position.y * (position.y > 0.0 ? uRise : 1.0), position.z);
      gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    ${COMMON}
    uniform vec3 uBands[5];
    uniform vec4 uBandStops;
    uniform vec3 uSteep;
    uniform vec3 uContour;
    uniform float uSummit;
    uniform float uSand;
    uniform float uGlow;
    varying float vShore;
    varying float vSteepness;
    varying vec3 vWorld;
    varying vec3 vNormal;
    varying vec2 vRoute;
    varying float vHeight;
    varying float vSunlight;
    varying float vOpenness;
    ${MIST}
    ${ROUTE_GLOW}

    // Flat tint per elevation band, like the layers of a printed relief map.
    float band(float elevation, float stop, float blur) {
      return smoothstep(stop - blur, stop + blur, elevation);
    }

    float contour(float interval, float width) {
      float level = vHeight / interval;
      float slope = fwidth(level);
      float line = abs(fract(level - 0.5) - 0.5) / max(slope, 1e-4);
      // Lines closer together than a few pixels would merge into noise.
      return (1.0 - smoothstep(width - 0.5, width + 0.5, line)) * (1.0 - smoothstep(0.16, 0.4, slope));
    }

    void main() {
      vec3 normal = normalize(vNormal);
      float elevation = vHeight / uSummit;
      float blur = max(fwidth(elevation) * 0.8, 0.0008);

      // Sand needs water nearby. Low ground further inland is ordinary soil.
      float inland = band(-vShore, uSand, max(fwidth(vShore), 0.01));
      vec3 color = mix(uBands[0], uBands[1], max(band(elevation, uBandStops.x, blur), inland));
      color = mix(color, uBands[2], band(elevation, uBandStops.y, blur));
      color = mix(color, uBands[3], band(elevation, uBandStops.z, blur));
      color = mix(color, uBands[4], band(elevation, uBandStops.w, blur));
      float cliff = smoothstep(0.33, 0.47, vSteepness) * smoothstep(0.04, 0.12, elevation);
      color = mix(color, uSteep, cliff * 0.75);

      float lines = max(contour(1.0, 0.5) * 0.16, contour(5.0, 0.8) * 0.3);
      color = mix(color, uContour, lines * step(0.05, vHeight));

      float lambert = max(dot(normal, uSun), 0.0);
      float light = clamp(lambert * 1.35, 0.0, 1.0) * vSunlight;
      color *= mix(uShadow, vec3(1.0), light) * mix(1.0, vOpenness, 0.8);

      color = routeGlow(color, vRoute, vWorld, uGlow);
      gl_FragColor = vec4(mist(color, vWorld), 1.0);
      ${OUTPUT}
    }
  `,
}

export const waterShader = {
  vertexShader: /* glsl */ `
    attribute vec2 aRoute;
    attribute float aSunlight;
    attribute float aShore;
    varying vec3 vWorld;
    varying vec2 vRoute;
    varying float vSunlight;
    varying float vShore;
    void main() {
      vWorld = position;
      vRoute = aRoute;
      vSunlight = aSunlight;
      vShore = aShore;
      gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    ${COMMON}
    uniform vec3 uShallow;
    uniform vec3 uDeep;
    uniform vec3 uLine;
    uniform float uGlow;
    varying vec3 vWorld;
    varying vec2 vRoute;
    varying float vSunlight;
    varying float vShore;
    ${MIST}
    ${ROUTE_GLOW}

    float shoreLine(float at, float width) {
      float aa = fwidth(vShore);
      return 1.0 - smoothstep(width, width + aa * 1.5, abs(vShore - at));
    }

    void main() {
      float aa = max(fwidth(vShore), 0.001);
      float depth = 0.4 * smoothstep(1.9 - aa, 1.9 + aa, vShore)
                  + 0.6 * smoothstep(4.6 - aa, 4.6 + aa, vShore);
      vec3 color = mix(uShallow, uDeep, depth);

      // Shorelines echo outwards, as engraved on old charts.
      float swell = sin(uTime * 0.7) * 0.12;
      float lines = shoreLine(0.75 + swell, 0.045) * 0.75
                  + shoreLine(1.9, 0.02) * 0.3
                  + shoreLine(3.1 - swell, 0.03) * 0.35;
      color = mix(color, uLine, clamp(lines, 0.0, 1.0));

      color *= mix(mix(uShadow, vec3(1.0), 0.45), vec3(1.0), vSunlight);
      color = routeGlow(color, vRoute, vWorld, uGlow);
      gl_FragColor = vec4(mist(color, vWorld), 1.0);
      ${OUTPUT}
    }
  `,
}

/** Rivers: the same flat water, with soft glints that drift downstream. */
export const riverShader = {
  vertexShader: /* glsl */ `
    ${COMMON}
    attribute vec4 aFlow;
    attribute float aSunlight;
    varying vec3 vWorld;
    varying vec4 vFlow;
    varying float vSunlight;
    void main() {
      vFlow = aFlow;
      vSunlight = aSunlight;
      vWorld = vec3(position.x, position.y * (position.y > 0.0 ? uRise : 1.0), position.z);
      gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    ${COMMON}
    uniform vec3 uShallow;
    uniform vec3 uDeep;
    uniform vec3 uLine;
    varying vec3 vWorld;
    varying vec4 vFlow;
    varying float vSunlight;
    ${MIST}

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }
    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = smoothstep(0.0, 1.0, fract(p));
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                 mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }

    void main() {
      float along = vFlow.x;
      float halfWidth = vFlow.z;
      // 0 in the middle, 1 at the banks.
      float side = abs(vFlow.y) / max(halfWidth, 0.01);
      float fall = smoothstep(0.35, 1.1, vFlow.w);

      // Two flat tones like in the lakes: the deeper one winds along the middle.
      float edge = 0.5 + 0.34 * (noise(vec2(along * 0.45, sign(vFlow.y) * 7.0)) - 0.5);
      float aa = max(fwidth(side), 0.02) * 1.2;
      float deep = 1.0 - smoothstep(edge - aa, edge + aa, side);
      vec3 color = mix(uShallow, uDeep, 0.1 + 0.22 * deep);

      // Broad glints drift downstream. They fade out before they get too small.
      float drift = along * 0.55 - uTime * (0.22 + 0.4 * fall);
      float glint = noise(vec2(drift, vFlow.y * 2.2 + 3.0)) * 0.65
                  + noise(vec2(drift * 2.3 + 9.0, vFlow.y * 4.1)) * 0.35;
      float near = smoothstep(0.35, 0.1, fwidth(vFlow.y));
      color = mix(color, uLine, smoothstep(0.52, 0.78, glint) * (0.16 + 0.3 * fall) * near);
      color = mix(color, uLine, fall * 0.22);
      color *= mix(mix(uShadow, vec3(1.0), 0.45), vec3(1.0), vSunlight);
      gl_FragColor = vec4(mist(color, vWorld), 1.0);
      ${OUTPUT}
    }
  `,
}

export const propShader = {
  vertexShader: /* glsl */ `
    ${COMMON}
    attribute float aSunlight;
    varying vec3 vWorld;
    varying vec3 vNormal;
    varying float vSunlight;
    void main() {
      vec4 world = instanceMatrix * vec4(position, 1.0);
      vNormal = mat3(instanceMatrix) * normal;
      vSunlight = aSunlight;
      world.y *= uRise;
      vWorld = world.xyz;
      gl_Position = projectionMatrix * viewMatrix * world;
    }
  `,
  fragmentShader: /* glsl */ `
    ${COMMON}
    uniform vec3 uColor;
    varying vec3 vWorld;
    varying vec3 vNormal;
    varying float vSunlight;
    ${MIST}
    void main() {
      float light = clamp(dot(normalize(vNormal), uSun) * 0.8 + 0.35, 0.0, 1.0);
      vec3 color = uColor * mix(uShadow, vec3(1.08), light * mix(0.35, 1.0, vSunlight));
      gl_FragColor = vec4(mist(color, vWorld), 1.0);
      ${OUTPUT}
    }
  `,
}

/** Points of interest and bridges: like the scenery, but with a colour per vertex. */
export const stopShader = {
  vertexShader: /* glsl */ `
    ${COMMON}
    attribute vec3 aColor;
    varying vec3 vWorld;
    varying vec3 vNormal;
    varying vec3 vColor;
    void main() {
      vec4 world = modelMatrix * vec4(position, 1.0);
      world.y -= modelMatrix[3].y * (1.0 - uRise);
      vWorld = world.xyz;
      vNormal = mat3(modelMatrix) * normal;
      vColor = aColor;
      gl_Position = projectionMatrix * viewMatrix * world;
    }
  `,
  fragmentShader: /* glsl */ `
    ${COMMON}
    varying vec3 vWorld;
    varying vec3 vNormal;
    varying vec3 vColor;
    ${MIST}
    void main() {
      vec3 normal = normalize(vNormal);
      float light = clamp(dot(normal, uSun) * 0.75 + 0.3 + normal.y * 0.15, 0.0, 1.0);
      vec3 color = vColor * mix(uShadow, vec3(1.0), light);
      gl_FragColor = vec4(mist(color, vWorld), 1.0);
      ${OUTPUT}
    }
  `,
}

/**
 * Moves a position towards the camera without changing where it appears, so
 * that uneven ground right beside the line does not cut into it.
 */
const NUDGE = /* glsl */ `
  uniform float uBias;
  vec4 nudged(vec3 world) {
    vec4 view = viewMatrix * vec4(world, 1.0);
    view.xyz *= 1.0 + uBias / view.z;
    return projectionMatrix * view;
  }
`

/**
 * The whole route in one piece: a solid line with an outline up to the
 * marker, and quiet dots ahead of it. Drawing outline and line together keeps
 * them in order wherever the route passes in front of itself.
 */
export const routeShader = {
  vertexShader: /* glsl */ `
    ${COMMON}
    ${NUDGE}
    uniform float uRadius;
    uniform float uDotRadius;
    attribute vec3 aOffset;
    attribute vec3 aForward;
    attribute float aProgress;
    varying float vProgress;
    varying vec3 vOffset;
    varying vec3 vForward;
    varying vec3 vWorld;
    void main() {
      float radius = aProgress > uProgress ? uDotRadius : uRadius;
      vProgress = aProgress;
      vOffset = aOffset;
      vForward = aForward;
      // The tube rests on the ground.
      vWorld = vec3(position.x, position.y * uRise + radius, position.z) + aOffset * radius;
      gl_Position = nudged(vWorld);
    }
  `,
  fragmentShader: /* glsl */ `
    ${COMMON}
    uniform vec3 uCasing;
    uniform vec3 uAhead;
    uniform float uDots;
    varying float vProgress;
    varying vec3 vOffset;
    varying vec3 vForward;
    varying vec3 vWorld;
    ${MIST}
    void main() {
      if (vProgress > uProgress) {
        if (fract(vProgress * uDots) > 0.42) discard;
        gl_FragColor = vec4(mix(uAhead, sky(), uVeil), 1.0);
      } else {
        float reach = 2.6 / uRouteLength;
        float head = fract(uTime * 0.14) * (uProgress + reach * 6.0) - reach;
        float pulse = smoothstep(reach, 0.0, abs(vProgress - head));
        // On arrival, bright waves run from the shore up to the summit.
        float wave = fract(uCheer * 0.55) * 1.25 - 0.1;
        float cheer = smoothstep(0.1, 0.0, abs(vProgress - wave)) * step(0.001, uCheer);
        vec3 color = mix(uPath, vec3(1.0), max(pulse * 0.42, cheer * 0.85));

        // 0 in the middle of the line as seen from here, 1 at its edges.
        vec3 side = normalize(cross(vForward, cameraPosition - vWorld));
        float across = abs(dot(normalize(vOffset), side));
        float aa = fwidth(across);
        color = mix(color, uCasing, smoothstep(0.63 - aa, 0.63 + aa, across));
        gl_FragColor = vec4(mix(color, sky(), uVeil), 1.0);
      }
      ${OUTPUT}
    }
  `,
}

/** Discs on the route that mark its beginning and the stops. */
export const waypointShader = {
  vertexShader: /* glsl */ `
    ${COMMON}
    ${NUDGE}
    uniform float uScale;
    uniform float uLift;
    attribute vec3 aOffset;
    attribute vec2 aLook;
    varying vec2 vLook;
    void main() {
      vLook = aLook;
      vec3 center = vec3(position.x, position.y * uRise + uLift, position.z);
      vec3 offset = aOffset * uScale * mat3(viewMatrix);
      gl_Position = nudged(center + offset);
    }
  `,
  fragmentShader: /* glsl */ `
    ${COMMON}
    uniform vec3 uCasing;
    uniform vec3 uAhead;
    varying vec2 vLook;
    ${MIST}
    void main() {
      vec3 ring = vLook.x > uProgress + 0.0005 ? uAhead : uPath;
      vec3 color = mix(uCasing, ring, vLook.y);
      gl_FragColor = vec4(mix(color, sky(), uVeil), 1.0);
      ${OUTPUT}
    }
  `,
}

/** Paper and sparks above the summit. Each burst starts after its own delay. */
export const confettiShader = {
  vertexShader: /* glsl */ `
    ${COMMON}
    uniform vec3 uColors[4];
    uniform float uSize;
    attribute vec4 aBurst;
    attribute vec3 aVelocity;
    attribute vec3 aLook;
    varying vec3 vColor;
    void main() {
      float age = uCheer - aBurst.w;
      // Air drag slows the burst down, then the paper sinks at a steady pace.
      float drag = 2.1;
      float spread = (1.0 - exp(-drag * age)) / drag;
      vec3 center = aBurst.xyz + aVelocity * spread;
      center.y -= 2.6 * (age - spread);
      center.x += sin(age * 2.4 + aLook.y * 9.0) * 0.28 * min(age, 1.0);
      vec4 view = viewMatrix * modelMatrix * vec4(center, 1.0);

      float turn = aLook.y * 6.28 + age * (aLook.y - 0.5) * 7.0;
      float flip = cos(age * (4.0 + aLook.y * 5.0) + aLook.y * 20.0);
      vec2 corner = position.xy * vec2(1.0, 0.62 * mix(1.0, flip, min(age * 1.5, 1.0)));
      corner = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * corner;
      float life = step(0.0, age) * smoothstep(0.0, 0.12, age) * smoothstep(5.2, 3.6, age);
      view.xy += corner * uSize * aLook.x * life;

      vColor = uColors[int(aLook.z)];
      gl_Position = projectionMatrix * view;
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec3 vColor;
    void main() {
      gl_FragColor = vec4(vColor, 1.0);
      ${OUTPUT}
    }
  `,
}
