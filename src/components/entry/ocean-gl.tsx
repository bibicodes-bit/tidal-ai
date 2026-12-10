"use client";
import { useEffect, useRef, useState } from "react";
import { useTheme } from "@/lib/theme";

/**
 * Realistic animated ocean rendered on the GPU (WebGL fragment shader).
 *
 * Per pixel: a camera ray either hits the sky or the sea plane. Sea normals
 * come from a sum of directional waves whose speeds follow the deep-water
 * dispersion relation (ω = √(g·k)), so long swells travel faster than short
 * chop, as on a real sea. Shading: Fresnel-weighted sky reflection over a
 * deep-water body colour, a specular glitter path from the moon or sun, and
 * distance haze into the horizon. High-frequency waves fade with distance to
 * avoid shimmering artefacts.
 *
 * Performance: drawn at reduced resolution (water is soft) and scaled up,
 * adaptive quality that steps down if frames run slow, paused while the tab
 * is hidden, a single still frame under prefers-reduced-motion. Colours come
 * from the theme's CSS tokens, so light and dark mode match the rest of the UI.
 */

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uSeaDeep;
uniform vec3 uSeaShallow;
uniform vec3 uLight;
uniform vec3 uLightDir;
uniform float uLightSharp;
uniform float uNight;
uniform float uHorizon;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec3 sky(vec3 rd) {
  float h = clamp(rd.y, 0.0, 1.0);
  vec3 col = mix(uSkyHorizon, uSkyTop, pow(h, 0.5));
  // Moon/sun as a disk with a fixed apparent size (radians), so it stays
  // crisp at any render resolution, plus a soft two-part glow.
  float ang = acos(clamp(dot(rd, uLightDir), -1.0, 1.0));
  float disk = smoothstep(uLightSharp + 0.004, uLightSharp - 0.002, ang);
  col += uLight * (disk * 2.4 + exp(-ang * 9.0) * 0.14 + exp(-ang * 45.0) * 0.32);
  if (uNight > 0.5 && rd.y > 0.015) {
    vec2 sp = rd.xz / (rd.y + 0.25) * 260.0;
    vec2 cell = floor(sp);
    float r = hash(cell);
    float d = length(fract(sp) - 0.5);
    float twinkle = 0.55 + 0.45 * sin(uTime * 1.7 + r * 60.0);
    col += step(0.988, r) * smoothstep(0.1, 0.0, d) * twinkle * 0.9 * smoothstep(0.015, 0.3, rd.y);
  }
  return col;
}

vec3 seaNormal(vec2 p, float t, float dist) {
  vec2 grad = vec2(0.0);
  vec2 dir = normalize(vec2(1.0, 0.42));
  mat2 rot = mat2(0.81, 0.59, -0.59, 0.81);
  float amp = 0.34;
  float k = 0.13;
  for (int i = 0; i < 9; i++) {
    float w = sqrt(9.81 * k);
    float fade = exp(-dist * k * 0.016);
    float ph = dot(dir, p) * k - t * w;
    grad += dir * (amp * k * cos(ph) * fade);
    dir = rot * dir;
    amp *= 0.6;
    k *= 1.82;
  }
  return normalize(vec3(-grad.x, 1.0, -grad.y));
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  float bob = sin(uTime * 0.32) * 0.035;
  vec3 ro = vec3(0.0, 2.3 + bob, uTime * 0.9);
  vec3 rd = normalize(vec3(uv.x, uv.y - uHorizon + bob * 0.15, 1.5));

  vec3 col;
  if (rd.y >= 0.0) {
    col = sky(rd);
  } else {
    float t = -ro.y / rd.y;
    vec3 p = ro + rd * t;
    vec3 n = seaNormal(p.xz, uTime, t);
    float facing = max(dot(n, -rd), 0.0);
    float fres = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
    vec3 refl = reflect(rd, n);
    refl.y = abs(refl.y);
    vec3 water = mix(uSeaShallow, uSeaDeep, pow(facing, 0.6));
    col = mix(water, sky(refl), fres);
    float spec = pow(max(dot(refl, uLightDir), 0.0), 320.0);
    col += uLight * spec * 3.2;
    float haze = 1.0 - exp(-t * 0.0095);
    col = mix(col, uSkyHorizon, haze);
  }
  col += uLight * 0.035 * exp(-abs(rd.y) * 45.0);
  col = vec3(1.0) - exp(-col * 1.25);
  col = pow(col, vec3(1.0 / 2.2));
  vec2 q = gl_FragCoord.xy / uRes;
  col *= 0.8 + 0.2 * pow(16.0 * q.x * q.y * (1.0 - q.x) * (1.0 - q.y), 0.2);
  gl_FragColor = vec4(col, 1.0);
}
`;

/** Horizon height in shader units; the CSS gradient below uses the same line. */
export const HORIZON = 0.06;

function cssColor(name: string): [number, number, number] {
  const hex = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim()
    .replace("#", "");
  const v = hex.length >= 6 ? hex.slice(0, 6) : "000000";
  // sRGB → linear, for physically based shading
  return [0, 2, 4].map((i) =>
    Math.pow(parseInt(v.slice(i, i + 2), 16) / 255, 2.2),
  ) as [number, number, number];
}

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
    throw new Error(gl.getShaderInfoLog(s) ?? "shader compile failed");
  return s;
}

export function OceanCanvas({ onUnavailable }: { onUnavailable: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { resolved } = useTheme();
  const theme = useRef(resolved);
  /** Repaints a single frame (needed for theme changes under reduced motion). */
  const redraw = useRef<(() => void) | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    theme.current = resolved;
    redraw.current?.();
  }, [resolved]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const gl = el.getContext("webgl", {
      antialias: false,
      alpha: false,
      depth: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    });
    if (!gl) {
      onUnavailable();
      return;
    }
    let program: WebGLProgram;
    try {
      program = gl.createProgram()!;
      gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERT));
      gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS))
        throw new Error(gl.getProgramInfoLog(program) ?? "link failed");
    } catch (e) {
      console.warn("[tidal] ocean shader unavailable:", e);
      onUnavailable();
      return;
    }
    gl.useProgram(program);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    const aPos = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(program, n);
    const uRes = u("uRes"),
      uTime = u("uTime");

    let appliedTheme: string | null = null;
    let appliedPortrait: boolean | null = null;
    const applyTheme = () => {
      const night = theme.current === "dark";
      gl.uniform3fv(u("uSkyTop"), cssColor("--t-sky-top"));
      gl.uniform3fv(u("uSkyHorizon"), cssColor("--t-sky-horizon"));
      gl.uniform3fv(u("uSeaDeep"), cssColor("--t-sea-deep"));
      gl.uniform3fv(u("uSeaShallow"), cssColor("--t-sea-shallow"));
      gl.uniform3fv(u("uLight"), cssColor("--t-sea-light"));
      // Centred between the tagline and the card, so the light path runs
      // down the middle of the screen.
      // Portrait (phones): content is stacked in the centre, so the light
      // sits in the empty top-left corner instead.
      const portrait = el.clientWidth < el.clientHeight;
      const dir = portrait
        ? [-0.13, 0.26, 1]
        : night
          ? [0.067, 0.12, 1]
          : [0.067, 0.2, 1];
      const len = Math.hypot(dir[0], dir[1], dir[2]);
      gl.uniform3f(u("uLightDir"), dir[0] / len, dir[1] / len, dir[2] / len);
      // Apparent radius of the moon / sun in radians.
      gl.uniform1f(u("uLightSharp"), night ? 0.03 : 0.026);
      gl.uniform1f(u("uNight"), night ? 1 : 0);
      gl.uniform1f(u("uHorizon"), HORIZON);
      appliedTheme = theme.current;
      appliedPortrait = portrait;
    };

    // Adaptive resolution: start modest, step down if frames run slow.
    let quality = 0.7;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.round(el.clientWidth * dpr * quality));
      const h = Math.max(1, Math.round(el.clientHeight * dpr * quality));
      if (el.width !== w || el.height !== h) {
        el.width = w;
        el.height = h;
        gl.viewport(0, 0, w, h);
      }
      gl.uniform2f(uRes, el.width, el.height);
    };

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const start = performance.now() - 8000; // begin mid-swell, not flat
    let raf = 0;
    let frames = 0;
    let slowFrames = 0;
    let last = performance.now();
    let stopped = false;

    const draw = (now: number) => {
      if (
        appliedTheme !== theme.current ||
        appliedPortrait !== el.clientWidth < el.clientHeight
      )
        applyTheme();
      resize();
      gl.uniform1f(uTime, reduceMotion ? 14 : (now - start) / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (frames === 0) setReady(true);
      frames++;
      const dt = now - last;
      last = now;
      if (frames > 20 && frames < 200 && dt > 24) slowFrames++;
      if (slowFrames > 25 && quality > 0.4) {
        quality = Math.max(0.4, quality * 0.75);
        slowFrames = 0;
      }
    };
    const loop = (now: number) => {
      if (stopped) return;
      draw(now);
      raf = requestAnimationFrame(loop);
    };
    const onVisibility = () => {
      if (reduceMotion) return;
      cancelAnimationFrame(raf);
      if (document.visibilityState === "visible") {
        last = performance.now();
        raf = requestAnimationFrame(loop);
      }
    };
    const onLost = (e: Event) => {
      e.preventDefault();
      stopped = true;
      cancelAnimationFrame(raf);
      onUnavailable();
    };
    el.addEventListener("webglcontextlost", onLost);
    document.addEventListener("visibilitychange", onVisibility);
    // Compile and start just after the first paint so the opening frame is calm.
    const kick = requestAnimationFrame(() => {
      if (reduceMotion) draw(performance.now());
      else raf = requestAnimationFrame(loop);
    });
    if (reduceMotion) redraw.current = () => draw(performance.now());
    const onResize = () => reduceMotion && draw(performance.now());
    window.addEventListener("resize", onResize);

    return () => {
      redraw.current = null;
      stopped = true;
      cancelAnimationFrame(kick);
      cancelAnimationFrame(raf);
      el.removeEventListener("webglcontextlost", onLost);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", onResize);
      // Free GPU resources but keep the context usable: React may mount this
      // component again on the same canvas (e.g. Strict Mode in development).
      gl.deleteBuffer(buf);
      gl.deleteProgram(program);
    };
  }, [onUnavailable]);

  return (
    <canvas
      ref={canvas}
      aria-hidden
      className="absolute inset-0 h-full w-full transition-opacity duration-700"
      style={{ opacity: ready ? 1 : 0 }}
    />
  );
}
