// Magic Calendar effects & sound engine by @support_596fe4b8
// Source: https://21st.dev/@support_596fe4b8/components/magic-calendar
// Adapted for lazy on-demand loading in Work History Calendar.

export type CalendarEffectName =
  | "snow"
  | "fireworks"
  | "confetti"
  | "hearts"
  | "bats"
  | "lights"
  | "colours"
  | "petals"
  | "balloons"
  | "lanterns"
  | "crescent"
  | "candles"
  | "kites"
  | "eggs"
  | "bonfire"
  | "splash"
  | "glitter";

export const EFFECT_OPTIONS: Array<{ value: CalendarEffectName; label: string }> = [
  { value: "snow", label: "Snow" },
  { value: "fireworks", label: "Fireworks" },
  { value: "confetti", label: "Confetti" },
  { value: "hearts", label: "Hearts" },
  { value: "bats", label: "Bats" },
  { value: "lights", label: "Lights" },
  { value: "colours", label: "Colours" },
  { value: "petals", label: "Petals" },
  { value: "balloons", label: "Balloons" },
  { value: "lanterns", label: "Lanterns" },
  { value: "crescent", label: "Crescent" },
  { value: "candles", label: "Candles" },
  { value: "kites", label: "Kites" },
  { value: "eggs", label: "Eggs" },
  { value: "bonfire", label: "Bonfire" },
  { value: "splash", label: "Splash" },
  { value: "glitter", label: "Glitter" },
];

export type Opts = {
  pal?: string[];
  shape?: "petal" | "clover" | "leaf" | "marigold";
  mode?: "hang" | "rise";
  moon?: boolean;
  kind?: "menorah" | "kinara";
};

export const SCENES: Record<string, { night: boolean; bg: string }> = {
  snow: {
    night: true,
    bg: "radial-gradient(120% 60% at 50% 115%, #5b7fbf 0%, transparent 60%), linear-gradient(180deg, #0a1633 0%, #16295a 55%, #26427c 100%)",
  },
  fireworks: {
    night: true,
    bg: "radial-gradient(130% 70% at 50% 120%, #2f2466 0%, transparent 62%), linear-gradient(180deg, #04050e 0%, #0b0f2a 60%, #151a40 100%)",
  },
  bats: {
    night: true,
    bg: "radial-gradient(60% 45% at 80% 12%, rgba(255,150,70,.45) 0%, transparent 60%), linear-gradient(180deg, #3b1d5e 0%, #4a2163 55%, #5e2550 100%)",
  },
  lights: {
    night: true,
    bg: "radial-gradient(110% 70% at 50% 125%, #8a3a10 0%, transparent 62%), linear-gradient(180deg, #160809 0%, #2a110b 60%, #3a170c 100%)",
  },
  confetti: {
    night: true,
    bg: "radial-gradient(110% 70% at 50% 120%, #3b2d0b 0%, transparent 60%), linear-gradient(180deg, #0a0a0d 0%, #14120c 100%)",
  },
  hearts: {
    night: true,
    bg: "radial-gradient(110% 70% at 50% 120%, #4f1224 0%, transparent 60%), linear-gradient(180deg, #11060b 0%, #240b15 100%)",
  },
  colours: {
    night: true,
    bg: "radial-gradient(110% 70% at 50% 120%, #2d1842 0%, transparent 60%), linear-gradient(180deg, #0a0910 0%, #171224 100%)",
  },
  petals: {
    night: true,
    bg: "radial-gradient(110% 70% at 50% 120%, #451c2d 0%, transparent 60%), linear-gradient(180deg, #0c070b 0%, #1f101a 100%)",
  },
  balloons: {
    night: true,
    bg: "radial-gradient(110% 70% at 50% 120%, #0d2a4d 0%, transparent 60%), linear-gradient(180deg, #070d18 0%, #0e1d33 100%)",
  },
  lanterns: {
    night: true,
    bg: "radial-gradient(90% 55% at 50% 0%, #a8141c 0%, transparent 70%), linear-gradient(180deg, #4d0a10 0%, #2c0609 100%)",
  },
  crescent: {
    night: true,
    bg: "radial-gradient(60% 40% at 80% 12%, rgba(255,226,150,.18) 0%, transparent 60%), linear-gradient(180deg, #04182a 0%, #0a2f44 60%, #134f60 100%)",
  },
  candles: {
    night: true,
    bg: "radial-gradient(100% 60% at 50% 70%, rgba(255,190,90,.16) 0%, transparent 60%), linear-gradient(180deg, #060f27 0%, #0d1d45 60%, #152f69 100%)",
  },
  bonfire: {
    night: true,
    bg: "radial-gradient(100% 60% at 50% 118%, #c2510f 0%, transparent 62%), linear-gradient(180deg, #0c0605 0%, #221008 60%, #34150a 100%)",
  },
  splash: {
    night: true,
    bg: "radial-gradient(110% 70% at 50% 120%, #0b3358 0%, transparent 60%), linear-gradient(180deg, #050f1a 0%, #0a2138 100%)",
  },
  eggs: {
    night: true,
    bg: "radial-gradient(110% 70% at 50% 120%, #1c3621 0%, transparent 60%), linear-gradient(180deg, #09100b 0%, #122116 100%)",
  },
  kites: {
    night: true,
    bg: "radial-gradient(110% 70% at 50% 120%, #162e4f 0%, transparent 60%), linear-gradient(180deg, #08111f 0%, #12243d 100%)",
  },
  glitter: {
    night: true,
    bg: "linear-gradient(180deg, #120c1f 0%, #241638 60%, #33204a 100%)",
  },
};

type Engine = { ctx: AudioContext; noise: AudioBuffer };
const ENGINE_KEY = "__uiMagicCalSoundEngine";
const getEngine = () =>
  (globalThis as unknown as Record<string, Engine | undefined>)[ENGINE_KEY] ?? null;

export function unlockCalendarAudio() {
  if (typeof window === "undefined") return;
  try {
    const g = globalThis as unknown as Record<string, Engine | undefined>;
    const e = g[ENGINE_KEY];
    if (e) {
      if (e.ctx.state === "suspended") void e.ctx.resume();
      return;
    }
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    g[ENGINE_KEY] = { ctx, noise };
  } catch {
    // Web Audio unavailable
  }
}

export function suspendCalendarAudio() {
  const e = getEngine();
  if (e && e.ctx.state === "running") {
    void e.ctx.suspend().catch(() => {});
  }
}

export type SoundApi = {
  note: (
    freq: number,
    o?: { at?: number; dur?: number; gain?: number; type?: OscillatorType; glide?: number; bell?: number }
  ) => void;
  whoosh: (
    from: number,
    to: number,
    o?: { at?: number; dur?: number; gain?: number }
  ) => void;
  tick: (o?: { at?: number; freq?: number; gain?: number }) => void;
};

export function createCalendarSound(
  isEnabled: () => boolean,
  volume = 0.35
): SoundApi {
  const vol = Math.max(0, Math.min(1, volume));
  const live = () => {
    const e = getEngine();
    return e && isEnabled() && vol > 0 && e.ctx.state === "running" ? e : null;
  };
  const env = (ctx: AudioContext, t: number, peak: number, attack: number, dur: number) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    return g;
  };

  return {
    note(freq, o = {}) {
      const e = live();
      if (!e) return;
      const { ctx } = e;
      const t = ctx.currentTime + 0.01 + (o.at ?? 0);
      const dur = o.dur ?? 0.3;
      const peak = (o.gain ?? 0.1) * vol;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 7000;
      lp.connect(ctx.destination);
      const g = env(ctx, t, peak, 0.006, dur);
      g.connect(lp);
      const a = ctx.createOscillator();
      a.type = o.type ?? "sine";
      a.frequency.setValueAtTime(freq, t);
      if (o.glide) a.frequency.exponentialRampToValueAtTime(o.glide, t + dur * 0.6);
      a.connect(g);
      a.start(t);
      a.stop(t + dur + 0.05);
      const bell = o.bell ?? 0.25;
      if (bell > 0) {
        const g2 = env(ctx, t, peak * bell, 0.003, dur * 0.4);
        g2.connect(lp);
        const b = ctx.createOscillator();
        b.frequency.setValueAtTime(freq * 2.76, t);
        if (o.glide) b.frequency.exponentialRampToValueAtTime(o.glide * 2.76, t + dur * 0.6);
        b.connect(g2);
        b.start(t);
        b.stop(t + dur * 0.4 + 0.05);
      }
    },
    whoosh(from, to, o = {}) {
      const e = live();
      if (!e) return;
      const { ctx, noise } = e;
      const t = ctx.currentTime + 0.01 + (o.at ?? 0);
      const dur = Math.min(0.95, o.dur ?? 0.4);
      const src = ctx.createBufferSource();
      src.buffer = noise;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.Q.value = 1.1;
      bp.frequency.setValueAtTime(from, t);
      bp.frequency.exponentialRampToValueAtTime(to, t + dur);
      const g = ctx.createGain();
      const peak = (o.gain ?? 0.06) * vol;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + dur * 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(bp).connect(g).connect(ctx.destination);
      src.start(t, Math.random() * 0.3);
      src.stop(t + dur + 0.05);
    },
    tick(o = {}) {
      const e = live();
      if (!e) return;
      const { ctx, noise } = e;
      const t = ctx.currentTime + 0.005 + (o.at ?? 0);
      const src = ctx.createBufferSource();
      src.buffer = noise;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = o.freq ?? 3200;
      bp.Q.value = 4;
      const g = env(ctx, t, (o.gain ?? 0.07) * vol, 0.001, 0.03);
      src.connect(bp).connect(g).connect(ctx.destination);
      src.start(t, Math.random() * 0.5);
      src.stop(t + 0.05);
    },
  };
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const rgbOf = (hex: string) => {
  const n = parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgba = (hex: string, a: number) => {
  const [r, g, b] = rgbOf(hex);
  return `rgba(${r},${g},${b},${a})`;
};
const lift = (hex: string, k: number) => {
  const [r, g, b] = rgbOf(hex);
  const f = (v: number) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k);
  return `rgb(${f(r)},${f(g)},${f(b)})`;
};

const sprites = new Map<string, HTMLCanvasElement>();
const glow = (color: string) => {
  let s = sprites.get(color);
  if (s) return s;
  s = document.createElement("canvas");
  s.width = s.height = 64;
  const g = s.getContext("2d")!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, rgba(color, 1));
  gr.addColorStop(0.2, rgba(color, 0.6));
  gr.addColorStop(0.5, rgba(color, 0.16));
  gr.addColorStop(1, rgba(color, 0));
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  sprites.set(color, s);
  return s;
};
const blit = (g: CanvasRenderingContext2D, color: string, x: number, y: number, r: number) =>
  g.drawImage(glow(color), x - r, y - r, r * 2, r * 2);

export type Ctx = {
  W: number;
  H: number;
  ox: number;
  oy: number;
  sfx: SoundApi;
  still?: boolean;
  density?: number;
  o?: Opts;
};

export type Fx = {
  dying: boolean;
  alpha: number;
  step: (dt: number) => boolean;
  draw: (g: CanvasRenderingContext2D, A: number) => void;
  back?: (g: CanvasRenderingContext2D, A: number) => void;
};

const fxOf = (step: Fx["step"], draw: Fx["draw"], back?: Fx["back"]): Fx => ({
  dying: false,
  alpha: 1,
  step,
  draw,
  back,
});

function snowFx({ W, H, sfx, density = 1 }: Ctx): Fx {
  type F = { x: number; y: number; z: number; r: number; vy: number; ph: number; fr: number; rot: number; vr: number; crystal: boolean };
  const flakes: F[] = [];
  const B = 3,
    n = Math.ceil(W / B) + 2,
    drift = new Float32Array(n);
  let t = 0,
    acc = 0;
  const maxFlakes = Math.round(280 * density);
  const add = () => {
    const z = 0.25 + Math.pow(Math.random(), 1.5) * 0.75;
    flakes.push({
      x: rand(-30, W + 10),
      y: rand(-30, -4),
      z,
      r: 0.7 + z * 2.3,
      vy: 34 + z * 62,
      ph: rand(0, 6.28),
      fr: rand(0.5, 1.3),
      rot: rand(0, 6.28),
      vr: rand(-0.8, 0.8),
      crystal: z > 0.88 && Math.random() < 0.4,
    });
  };
  [1568, 1319, 1175, 1047, 1319, 1568, 2093].forEach((f, i) =>
    sfx.note(f, { at: i * 0.17, dur: 1.2, gain: 0.026, bell: 0.85 })
  );
  const crystal = (g: CanvasRenderingContext2D, x: number, y: number, s: number, rot: number, a: number) => {
    g.globalAlpha = a * 0.5;
    blit(g, "#cfe3ff", x, y, s * 1.8);
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.globalAlpha = a;
    g.strokeStyle = "#ffffff";
    g.lineWidth = Math.max(0.8, s * 0.15);
    g.lineCap = "round";
    g.beginPath();
    for (let k = 0; k < 6; k++) {
      const an = (k * Math.PI) / 3,
        cx = Math.cos(an),
        sy = Math.sin(an);
      g.moveTo(0, 0);
      g.lineTo(cx * s, sy * s);
      const bx = cx * s * 0.55,
        by = sy * s * 0.55,
        l = s * 0.34;
      for (const sg of [-1, 1]) {
        const a2 = an + sg * 0.85;
        g.moveTo(bx, by);
        g.lineTo(bx + Math.cos(a2) * l, by + Math.sin(a2) * l);
      }
    }
    g.stroke();
    g.restore();
  };
  return fxOf(
    (dt) => {
      t += dt;
      acc += (t < 4 ? 70 : 24) * density * dt;
      while (acc > 1 && flakes.length < maxFlakes) {
        acc--;
        add();
      }
      const wind = 9 + Math.sin(t * 0.35) * 9;
      for (let i = flakes.length - 1; i >= 0; i--) {
        const f = flakes[i];
        f.y += f.vy * dt;
        f.x += (wind * f.z + Math.sin(t * f.fr + f.ph) * 16 * f.z) * dt;
        f.rot += f.vr * dt;
        const bi = Math.max(0, Math.min(n - 1, Math.round(f.x / B)));
        if (f.y >= H - drift[bi] - f.r * 0.4) {
          if (f.x > 0 && f.x < W)
            for (let k = -3; k <= 3; k++) {
              const j = bi + k;
              if (j >= 0 && j < n)
                drift[j] = Math.min(20, drift[j] + f.r * 0.32 * (1 - Math.abs(k) * 0.22));
            }
          flakes.splice(i, 1);
        } else if (f.x > W + 30) f.x = -20;
      }
      for (let i = 1; i < n - 1; i++)
        drift[i] += (drift[i - 1] + drift[i + 1] - 2 * drift[i]) * Math.min(0.45, dt * 6);
      return true;
    },
    (g, A) => {
      g.beginPath();
      g.moveTo(-2, H + 2);
      for (let i = 0; i < n; i++) g.lineTo(i * B, H - drift[i]);
      g.lineTo(W + 2, H + 2);
      g.closePath();
      const gr = g.createLinearGradient(0, H - 22, 0, H);
      gr.addColorStop(0, "#ffffff");
      gr.addColorStop(1, "#c6d8f5");
      g.fillStyle = gr;
      g.globalAlpha = A * 0.96;
      g.fill();
      for (const f of flakes) {
        const a = A * (0.4 + 0.6 * f.z);
        if (f.crystal) crystal(g, f.x, f.y, 2.6 + f.z * 4.4, f.rot, a);
        else {
          g.globalAlpha = a;
          blit(g, "#ffffff", f.x, f.y, f.r * 2.6);
        }
      }
    }
  );
}

function fireworksFx({ W, H, ox, sfx, still, density = 1, o }: Ctx): Fx {
  const G = 230;
  type R = { x: number; y: number; vx: number; vy: number; hx: number; hy: number; pal: string[]; type: number };
  type P = { x: number; y: number; hx: number; hy: number; vx: number; vy: number; life: number; max: number; col: string; w: number; drag: number; k: number; crackle: boolean; tw: number };
  const rockets: R[] = [],
    parts: P[] = [],
    flashes: { x: number; y: number; col: string; a: number }[] = [];
  const PAL = o?.pal
    ? o.pal.map((c, i, a) => [c, a[(i + 1) % a.length]])
    : [
        ["#ff4d6d", "#ffd166"],
        ["#64d2ff", "#ffffff"],
        ["#c77dff", "#ff8fd8"],
        ["#5cff9d", "#e6ff8a"],
        ["#ffd60a", "#ff9f0a"],
        ["#ffffff", "#9ad8ff"],
      ];
  let t = 0,
    next = 0.08,
    n = 0;
  const launch = () => {
    const x = n === 0 ? ox : rand(W * 0.14, W * 0.86);
    const ty = rand(H * 0.1, H * 0.4),
      y0 = H + 6;
    rockets.push({
      x,
      y: y0,
      vx: rand(-18, 18),
      vy: -Math.sqrt(2 * G * (y0 - ty)),
      hx: x,
      hy: y0,
      pal: pick(PAL),
      type: n === 0 ? 0 : Math.floor(Math.random() * 4),
    });
    n++;
    sfx.whoosh(260, 1100, { dur: 0.8, gain: 0.018 });
  };
  const burst = (r: R) => {
    const { x, y, type } = r;
    const baseCount = type === 2 ? 85 : type === 1 ? 52 : 100;
    const count = Math.max(24, Math.round(baseCount * density));
    const sp = type === 2 ? 140 : rand(150, 215);
    for (let i = 0; i < count; i++) {
      let vx: number, vy: number;
      if (type === 1) {
        const a = (i / count) * Math.PI * 2 + rand(-0.04, 0.04),
          k = rand(0.92, 1.04);
        vx = Math.cos(a) * sp * k;
        vy = Math.sin(a) * sp * 0.5 * k;
      } else {
        const u = rand(-1, 1),
          th = rand(0, Math.PI * 2),
          s = Math.sqrt(1 - u * u),
          k = rand(0.9, 1);
        vx = s * Math.cos(th) * sp * k;
        vy = s * Math.sin(th) * sp * k;
      }
      const willow = type === 2;
      parts.push({
        x,
        y,
        hx: x,
        hy: y,
        vx,
        vy,
        life: 0,
        max: willow ? rand(2.2, 3) : rand(1.3, 1.9),
        col: willow ? pick(["#ffd27a", "#ffb347", "#ffe7a8"]) : Math.random() < 0.72 ? r.pal[0] : r.pal[1],
        w: willow ? 1.3 : 1.8,
        drag: willow ? 2.3 : 1.25,
        k: willow ? 3.2 : 11,
        crackle: type === 3 && Math.random() < 0.55,
        tw: rand(0, 6),
      });
    }
    flashes.push({ x, y, col: r.pal[0], a: 1 });
    sfx.note(62, { dur: 1.1, gain: 0.16, bell: 0, glide: 34 });
    sfx.whoosh(3600, 600, { dur: 0.6, gain: 0.03 });
  };
  return fxOf(
    (dt) => {
      t += dt;
      next -= dt;
      if (next <= 0 && t < 3.6) {
        launch();
        next = rand(0.45, 0.85);
      }
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.vy += G * dt;
        r.x += r.vx * dt;
        r.y += r.vy * dt;
        r.hx += (r.x - r.hx) * Math.min(1, dt * 9);
        r.hy += (r.y - r.hy) * Math.min(1, dt * 9);
        if (r.vy > -28) {
          burst(r);
          rockets.splice(i, 1);
        }
      }
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life += dt;
        const d = Math.exp(-p.drag * dt);
        p.vx *= d;
        p.vy = p.vy * d + 72 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.hx += (p.x - p.hx) * Math.min(1, dt * p.k);
        p.hy += (p.y - p.hy) * Math.min(1, dt * p.k);
        if (p.life > p.max) parts.splice(i, 1);
      }
      for (let i = flashes.length - 1; i >= 0; i--)
        if ((flashes[i].a -= dt * 2.4) <= 0) flashes.splice(i, 1);
      return t < 4.5 || rockets.length + parts.length > 0;
    },
    (g, A) => {
      g.globalCompositeOperation = "lighter";
      if (!still)
        for (const f of flashes) {
          g.globalAlpha = A * f.a * 0.4;
          blit(g, f.col, f.x, f.y, 190);
        }
      g.lineCap = "round";
      if (!still)
        for (const r of rockets) {
          g.globalAlpha = A * 0.9;
          g.strokeStyle = "#ffd9a0";
          g.lineWidth = 1.6;
          g.beginPath();
          g.moveTo(r.hx, r.hy + 10);
          g.lineTo(r.x, r.y);
          g.stroke();
          blit(g, "#ffe2b0", r.x, r.y, 6);
        }
      for (const p of parts) {
        const k = 1 - p.life / p.max;
        const a = k * k * 1.4;
        g.globalAlpha = Math.min(1, A * a);
        g.strokeStyle = p.col;
        g.lineWidth = p.w * (0.55 + 0.45 * k);
        g.beginPath();
        g.moveTo(p.hx, p.hy);
        g.lineTo(p.x, p.y);
        g.stroke();
        blit(g, p.col, p.x, p.y, 3.2 * (0.5 + k * 0.5));
      }
    }
  );
}

function confettiFx({ W, H, ox, oy, sfx, density = 1, o }: Ctx, count = 140, rain = 50, quiet = false): Fx {
  type C = { x: number; y: number; vx: number; vy: number; rot: number; vr: number; fl: number; vf: number; w: number; h: number; col: string; back: string; shape: number; delay: number };
  const COLS = o?.pal ?? ["#f5c542", "#ffd60a", "#e8a400", "#ff375f", "#0a84ff", "#30d158", "#bf5af2", "#ff9f0a", "#ffe08a"];
  const ps: C[] = [];
  const mk = (x: number, y: number, vx: number, vy: number, delay: number) => {
    const col = pick(COLS),
      shape = Math.random() < 0.65 ? 0 : Math.random() < 0.5 ? 1 : 2;
    ps.push({
      x,
      y,
      vx,
      vy,
      rot: rand(0, 6.28),
      vr: rand(-8, 8),
      fl: rand(0, 6.28),
      vf: rand(6, 14),
      w: shape === 2 ? 3 : rand(5, 8),
      h: shape === 2 ? rand(12, 17) : rand(8, 12),
      col,
      back: lift(col, -0.3),
      shape,
      delay,
    });
  };
  for (let i = 0; i < Math.round(count * density); i++) {
    const a = -Math.PI / 2 + rand(-0.95, 0.95),
      sp = rand(360, 820);
    mk(ox, oy, Math.cos(a) * sp, Math.sin(a) * sp, 0);
  }
  for (let i = 0; i < Math.round(rain * density); i++)
    mk(rand(0, W), rand(-60, -10), rand(-20, 20), rand(30, 110), 0.35 + Math.random() * 1.2);
  if (!quiet) {
    sfx.note(170, { glide: 70, dur: 0.14, gain: 0.12, bell: 0 });
    sfx.whoosh(2600, 500, { dur: 0.35, gain: 0.04 });
    [784, 988, 1175, 1568].forEach((f, i) =>
      sfx.note(f, { at: 0.12 + i * 0.08, dur: 0.55, gain: 0.03, bell: 0.6 })
    );
  }
  let t = 0;
  return fxOf(
    (dt) => {
      t += dt;
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i];
        if (t < p.delay) continue;
        const d = Math.exp(-3 * dt);
        p.vx *= d;
        p.vy = p.vy * d + 430 * dt;
        p.fl += p.vf * dt;
        p.rot += p.vr * dt;
        p.x += p.vx * dt + Math.sin(p.fl * 0.5) * 26 * dt;
        p.y += p.vy * dt;
        if (p.y > H + 30) ps.splice(i, 1);
      }
      return ps.length > 0;
    },
    (g, A) => {
      g.globalAlpha = A;
      for (const p of ps) {
        if (t < p.delay) continue;
        const c = Math.cos(p.fl);
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.rot);
        g.scale(1, Math.max(0.08, Math.abs(c)));
        g.fillStyle = c > 0 ? p.col : p.back;
        if (p.shape === 1) {
          g.beginPath();
          g.arc(0, 0, 3.6, 0, Math.PI * 2);
          g.fill();
        } else g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        g.restore();
      }
    }
  );
}

function heartsFx({ W, H, ox, oy, sfx, o }: Ctx): Fx {
  type Ht = { x: number; y: number; vx: number; vy: number; s: number; ph: number; age: number; col: string; float: boolean };
  const hs: Ht[] = [];
  const COLS = o?.pal ?? ["#ff375f", "#ff5c7f", "#ff8aa5", "#e8174a", "#ffb3c4"];
  for (let i = 0; i < 18; i++) {
    const a = rand(0, Math.PI * 2),
      sp = rand(110, 260);
    hs.push({ x: ox, y: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, s: rand(6, 12), ph: rand(0, 6), age: 0, col: pick(COLS), float: false });
  }
  let t = 0,
    acc = 0;
  [659, 880, 1047, 1319].forEach((f, i) =>
    sfx.note(f, { at: i * 0.13, dur: 0.8, gain: 0.032, bell: 0.4 })
  );
  const heart = (g: CanvasRenderingContext2D, s: number) => {
    g.beginPath();
    g.moveTo(0, s * 0.9);
    g.bezierCurveTo(-s * 1.25, s * 0.05, -s * 0.85, -s * 1.0, 0, -s * 0.35);
    g.bezierCurveTo(s * 0.85, -s * 1.0, s * 1.25, s * 0.05, 0, s * 0.9);
    g.closePath();
  };
  return fxOf(
    (dt) => {
      t += dt;
      acc += (t < 3.2 ? 9 : 0) * dt;
      while (acc > 1) {
        acc--;
        hs.push({ x: rand(16, W - 16), y: H + 20, vx: 0, vy: rand(-55, -95), s: rand(6, 13), ph: rand(0, 6), age: 0, col: pick(COLS), float: true });
      }
      for (let i = hs.length - 1; i >= 0; i--) {
        const h = hs[i];
        h.age += dt;
        const d = Math.exp(-2.4 * dt);
        h.vx *= d;
        h.vy = h.float ? h.vy : h.vy * d - 40 * dt;
        h.x += (h.vx + Math.sin(h.age * 2.2 + h.ph) * 18) * dt;
        h.y += h.vy * dt;
        if (h.y < -30 || h.age > 5) hs.splice(i, 1);
      }
      return t < 4.5 || hs.length > 0;
    },
    (g, A) => {
      for (const h of hs) {
        const pop = Math.min(1, h.age / 0.3);
        const sc = h.s * (0.4 + 0.6 * (1 - Math.pow(1 - pop, 3)));
        const fade = Math.min(1, (h.y + 20) / 60, (5 - h.age) / 1.2);
        g.globalAlpha = A * Math.max(0, fade);
        g.save();
        g.translate(h.x, h.y);
        g.rotate(Math.sin(h.age * 2 + h.ph) * 0.18);
        heart(g, sc);
        g.fillStyle = h.col;
        g.fill();
        g.restore();
      }
    }
  );
}

function batsFx({ W, H, ox, oy, sfx }: Ctx): Fx {
  type Bt = { x: number; y: number; vx: number; vy: number; ph: number; fs: number; s: number; age: number; delay: number };
  const bats: Bt[] = [];
  for (let i = 0; i < 16; i++) {
    const a = rand(-Math.PI * 0.95, -Math.PI * 0.05),
      sp = rand(110, 220);
    bats.push({ x: ox, y: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ph: rand(0, 6), fs: rand(10, 15), s: rand(1.3, 2.2), age: 0, delay: i * 0.06 });
  }
  let t = 0;
  sfx.note(110, { dur: 1.5, gain: 0.05, bell: 0, type: "triangle", glide: 96 });
  const bat = (g: CanvasRenderingContext2D, b: Bt) => {
    const f = Math.sin(b.ph),
      wy = -f * 3.2;
    g.save();
    g.translate(b.x, b.y);
    g.scale(b.s * (b.vx < 0 ? -1 : 1), b.s);
    g.beginPath();
    for (const sg of [1, -1]) {
      g.moveTo(sg * 0.6, -0.6);
      g.quadraticCurveTo(sg * 3, -1.8 + wy * 0.5, sg * 6.2, -0.8 + wy);
      g.quadraticCurveTo(sg * 5.4, 0.5 + wy * 0.4, sg * 4.6, 1.3 + wy * 0.2);
      g.quadraticCurveTo(sg * 3.8, 0.4 + wy * 0.1, sg * 2.9, 1.5);
      g.quadraticCurveTo(sg * 2, 0.6, sg * 0.6, 1.3);
      g.closePath();
    }
    g.fillStyle = "#0b0612";
    g.fill();
    g.restore();
  };
  return fxOf(
    (dt) => {
      t += dt;
      for (let i = bats.length - 1; i >= 0; i--) {
        const b = bats[i];
        if (t < b.delay) continue;
        b.age += dt;
        b.ph += b.fs * dt;
        b.vy += Math.sin(b.age * 4 + b.fs) * 60 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.x < -60 || b.x > W + 60 || b.y < -60 || b.y > H + 60) bats.splice(i, 1);
      }
      return t < 4.5 || bats.length > 0;
    },
    (g, A) => {
      g.globalAlpha = A;
      for (const b of bats) if (t >= b.delay) bat(g, b);
    },
    (g, A) => {
      const mx = W * 0.8,
        my = H * 0.14,
        rise = Math.min(1, t / 1.0);
      g.globalAlpha = A * rise * 0.45;
      blit(g, "#ff8a3d", mx, my, 120);
      g.globalAlpha = A * rise * 0.85;
      g.fillStyle = "#f7a65c";
      g.beginPath();
      g.arc(mx, my, 24, 0, Math.PI * 2);
      g.fill();
    }
  );
}

function lightsFx({ W, ox, oy, sfx }: Ctx): Fx {
  const BULB = ["#ffd36e", "#ff9f0a", "#ff6b5a", "#fff1c9", "#ffb347"];
  const bulbCount = Math.max(10, Math.round(W / 24));
  const bulbs = Array.from({ length: bulbCount }, (_, i) => {
    const u = (i + 1) / (bulbCount + 1);
    return { x: u * W, y: 12 + Math.sin(u * Math.PI) * 14, col: BULB[i % BULB.length], on: u, ph: rand(0, 6), rate: rand(1.5, 3.2) };
  });
  type Sp = { x: number; y: number; vx: number; vy: number; life: number; max: number; col: string };
  const sparks: Sp[] = [];
  let t = 0,
    acc = 0;
  [523, 587, 659, 784, 880, 1047].forEach((f, i) =>
    sfx.note(f, { at: i * 0.12, dur: 0.9, gain: 0.022, bell: 0.9 })
  );
  return fxOf(
    (dt) => {
      t += dt;
      if (t < 3.0) {
        acc += 130 * dt;
        while (acc > 1) {
          acc--;
          const a = rand(0, Math.PI * 2),
            sp = rand(50, 210);
          sparks.push({ x: ox, y: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: 0, max: rand(0.3, 0.7), col: Math.random() < 0.6 ? "#ffd27a" : "#fff4d6" });
        }
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life += dt;
        s.vy += 170 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.life > s.max) sparks.splice(i, 1);
      }
      return t < 4.5 || sparks.length > 0;
    },
    (g, A) => {
      g.globalCompositeOperation = "lighter";
      for (const b of bulbs) {
        const on = Math.max(0, Math.min(1, (t - b.on * 0.9) / 0.25));
        if (on <= 0) continue;
        const tw = 0.6 + 0.4 * Math.sin(t * b.rate + b.ph);
        g.globalAlpha = A * on * tw * 0.85;
        blit(g, b.col, b.x, b.y, 12);
      }
      for (const s of sparks) {
        const k = 1 - s.life / s.max;
        g.globalAlpha = A * k;
        blit(g, s.col, s.x, s.y, 4);
      }
      if (t < 3.2) {
        g.globalAlpha = A * 0.8;
        blit(g, "#ffcf7a", ox, oy, 26);
      }
    }
  );
}

function coloursFx({ W, H, ox, oy, sfx }: Ctx): Fx {
  const COLS = ["#ff2d95", "#ffd60a", "#2ecc71", "#0a84ff", "#a64dff", "#ff8a00"];
  type Cl = { x: number; y: number; vx: number; vy: number; r0: number; col: string; born: number };
  const clouds: Cl[] = [];
  const times = [0, 0.35, 0.7, 1.05, 1.45, 1.85];
  const spots = times.map((_, i) => (i === 0 ? [ox, oy] : [rand(W * 0.12, W * 0.88), rand(H * 0.12, H * 0.8)]));
  let t = 0,
    fired = 0;
  return fxOf(
    (dt) => {
      t += dt;
      while (fired < times.length && t >= times[fired]) {
        const [x, y] = spots[fired];
        const col = COLS[fired % COLS.length];
        for (let k = 0; k < 12; k++) {
          const a = rand(0, Math.PI * 2),
            sp = rand(40, 160);
          clouds.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r0: rand(16, 28), col, born: t });
        }
        sfx.whoosh(1300, 200, { dur: 0.4, gain: 0.05 });
        fired++;
      }
      const d = Math.exp(-2.4 * dt);
      for (const c of clouds) {
        c.vx *= d;
        c.vy = c.vy * d - 6 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
      }
      return t < 4.5;
    },
    (g, A) => {
      g.globalCompositeOperation = "lighter";
      for (const c of clouds) {
        const age = t - c.born;
        const r = c.r0 + 70 * (1 - Math.exp(-age * 1.5));
        const a = Math.min(1, age * 6) * Math.max(0, 1 - Math.max(0, age - 1.8) / 1.8);
        g.globalAlpha = A * a * 0.36;
        blit(g, c.col, c.x, c.y, r);
      }
    }
  );
}

function petalsFx({ W, H, ox, oy, sfx, o }: Ctx): Fx {
  const PAL = o?.pal ?? ["#ffc4d4", "#ffb0c4", "#ffd9e3"];
  type Pt = { x: number; y: number; vx: number; vy: number; rot: number; vr: number; s: number; col: string };
  const ps: Pt[] = Array.from({ length: 28 }, () => ({
    x: ox + rand(-30, 30),
    y: oy + rand(-20, 20),
    vx: rand(-30, 80),
    vy: rand(-20, 60),
    rot: rand(0, 6),
    vr: rand(-2, 2),
    s: rand(4, 7),
    col: pick(PAL),
  }));
  let t = 0,
    acc = 0;
  sfx.whoosh(380, 900, { dur: 1.2, gain: 0.02 });
  return fxOf(
    (dt) => {
      t += dt;
      acc += (t < 3.5 ? 16 : 0) * dt;
      while (acc > 1) {
        acc--;
        ps.push({ x: rand(-20, W), y: -12, vx: rand(20, 50), vy: rand(35, 65), rot: rand(0, 6), vr: rand(-2, 2), s: rand(4, 7.5), col: pick(PAL) });
      }
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        if (p.y > H + 20 || p.x > W + 20) ps.splice(i, 1);
      }
      return t < 4.5 || ps.length > 0;
    },
    (g, A) => {
      g.globalAlpha = A * 0.9;
      for (const p of ps) {
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.rot);
        g.fillStyle = p.col;
        g.beginPath();
        g.ellipse(0, 0, p.s, p.s * 0.55, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    }
  );
}

function balloonsFx(c: Ctx): Fx {
  const { W, H, sfx } = c;
  const COLS = ["#ff375f", "#0a84ff", "#ffcc00", "#30d158", "#bf5af2", "#ff9f0a"];
  const bs = Array.from({ length: 10 }, (_, i) => ({
    x: ((i + 0.5) / 10) * W + rand(-10, 10),
    y: H + 30,
    vy: rand(-90, -140),
    r: rand(12, 18),
    col: COLS[i % COLS.length],
    ph: rand(0, 6),
    delay: rand(0, 1.0),
    age: 0,
  }));
  const conf = confettiFx(c, 70, 0, true);
  let t = 0;
  [523, 659, 784, 1047].forEach((f, i) => sfx.note(f, { at: 0.1 + i * 0.12, dur: 0.6, gain: 0.03, bell: 0.5 }));
  return fxOf(
    (dt) => {
      t += dt;
      const more = conf.step(dt);
      let up = false;
      for (const b of bs) {
        if (t < b.delay) { up = true; continue; }
        b.age += dt;
        b.y += b.vy * dt;
        b.x += Math.sin(b.age * 1.4 + b.ph) * 12 * dt;
        if (b.y > -60) up = true;
      }
      return more || up;
    },
    (g, A) => {
      for (const b of bs) {
        if (t < b.delay) continue;
        g.globalAlpha = A;
        g.fillStyle = b.col;
        g.beginPath();
        g.ellipse(b.x, b.y, b.r, b.r * 1.18, 0, 0, Math.PI * 2);
        g.fill();
      }
      conf.draw(g, A);
    }
  );
}

function lanternsFx({ W, H, sfx, o }: Ctx): Fx {
  const PAL = o?.pal ?? ["#ff3b2f", "#e8231b", "#ff5a3c"];
  const rising: Array<{ x: number; y: number; vy: number; ph: number; s: number; age: number; col: string }> = [];
  let t = 0,
    acc = 3;
  [523, 659, 784, 988, 1047].forEach((f, i) => sfx.note(f, { at: i * 0.2, dur: 1.2, gain: 0.024, bell: 0.8 }));
  return fxOf(
    (dt) => {
      t += dt;
      acc += (t < 3.5 ? 3.2 : 0) * dt;
      while (acc > 1) {
        acc--;
        rising.push({ x: rand(20, W - 20), y: H + 20, vy: rand(-30, -52), ph: rand(0, 6), s: rand(0.8, 1.3), age: 0, col: pick(PAL) });
      }
      for (let i = rising.length - 1; i >= 0; i--) {
        const l = rising[i];
        l.age += dt;
        l.y += l.vy * dt;
        l.x += Math.sin(l.age * 0.8 + l.ph) * 9 * dt;
        if (l.y < -40) rising.splice(i, 1);
      }
      return t < 4.5 || rising.length > 0;
    },
    (g, A) => {
      for (const l of rising) {
        const fade = Math.min(1, l.age / 0.8, (l.y + 30) / 80);
        g.globalCompositeOperation = "lighter";
        g.globalAlpha = A * fade * 0.5;
        blit(g, l.col, l.x, l.y, 24 * l.s);
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = A * fade;
        g.fillStyle = l.col;
        g.beginPath();
        g.roundRect(l.x - 5 * l.s, l.y - 7 * l.s, 10 * l.s, 14 * l.s, 4);
        g.fill();
      }
    }
  );
}

function crescentFx({ W, H, ox, oy, sfx }: Ctx): Fx {
  const stars = Array.from({ length: 55 }, () => ({ x: rand(0, W), y: rand(0, H * 0.85), r: rand(0.5, 1.4), ph: rand(0, 6), f: rand(1, 3) }));
  const sparks = Array.from({ length: 24 }, () => {
    const a = rand(0, Math.PI * 2),
      sp = rand(40, 140);
    return { x: ox, y: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: rand(1.4, 2.6), s: rand(2, 4) };
  });
  let t = 0;
  [440, 554, 659, 880].forEach((f, i) => sfx.note(f, { at: i * 0.2, dur: 1.2, gain: 0.025, bell: 0.9 }));
  return fxOf(
    (dt) => {
      t += dt;
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.life > p.max) sparks.splice(i, 1);
      }
      return t < 4.5;
    },
    (g, A) => {
      g.fillStyle = "#ffe7a3";
      for (const p of sparks) {
        g.globalAlpha = A * Math.max(0, 1 - p.life / p.max);
        blit(g, "#ffe7a3", p.x, p.y, p.s * 2.2);
      }
    },
    (g, A) => {
      const intro = Math.min(1, t / 1.0);
      for (const s of stars) {
        g.globalAlpha = A * intro * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * s.f + s.ph)));
        g.fillStyle = "#ffffff";
        g.beginPath();
        g.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = A * intro * 0.5;
      blit(g, "#ffe39a", W * 0.8, H * 0.14, 70);
    }
  );
}

function candlesFx({ W, H, sfx }: Ctx): Fx {
  const n = 7;
  const span = Math.min(W * 0.72, 280),
    x0 = (W - span) / 2,
    base = H * 0.68;
  const xs = Array.from({ length: n }, (_, i) => x0 + (i / (n - 1)) * span);
  let t = 0;
  [523, 587, 659, 698, 784, 880, 988].forEach((f, i) => sfx.note(f, { at: 0.3 + i * 0.25, dur: 0.9, gain: 0.022, bell: 0.9 }));
  return fxOf(
    (dt) => {
      t += dt;
      return t < 4.5;
    },
    () => {},
    (g, A) => {
      for (let i = 0; i < n; i++) {
        const on = Math.max(0, Math.min(1, (t - i * 0.25) / 0.25));
        if (on <= 0) continue;
        g.globalCompositeOperation = "lighter";
        g.globalAlpha = A * on * (0.6 + 0.1 * Math.sin(t * 10 + i));
        blit(g, "#ffb347", xs[i], base - 56, 30);
      }
    }
  );
}

function kitesFx({ W, H, sfx, o }: Ctx): Fx {
  const PAL = o?.pal ?? ["#ff3b30", "#ffcc00", "#0a84ff", "#ff2d95", "#30d158"];
  const ks = Array.from({ length: 6 }, (_, i) => ({
    x: ((i + 0.5) / 6) * W,
    y: H + 20 + i * 18,
    vy: rand(-55, -80),
    s: rand(10, 14),
    ph: rand(0, 6),
    col: PAL[i % PAL.length],
    age: 0,
  }));
  let t = 0;
  sfx.whoosh(300, 900, { dur: 1.2, gain: 0.025 });
  return fxOf(
    (dt) => {
      t += dt;
      for (const k of ks) {
        k.age += dt;
        k.y += k.vy * dt;
        k.x += Math.sin(k.age * 1.4 + k.ph) * 20 * dt;
      }
      return t < 4.5;
    },
    (g, A) => {
      g.globalAlpha = A;
      for (const k of ks) {
        g.save();
        g.translate(k.x, k.y);
        g.fillStyle = k.col;
        g.beginPath();
        g.moveTo(0, -k.s);
        g.lineTo(k.s * 0.8, 0);
        g.lineTo(0, k.s * 1.2);
        g.lineTo(-k.s * 0.8, 0);
        g.closePath();
        g.fill();
        g.restore();
      }
    }
  );
}

function eggsFx({ W, H }: Ctx): Fx {
  const PAL = ["#ffb3c7", "#a8d8ff", "#ffe08a", "#b9f2b0", "#d9c2ff"];
  const eggs = Array.from({ length: 9 }, (_, i) => ({
    x: ((i + 0.5) / 9) * W,
    y: -20,
    vy: 0,
    s: rand(10, 14),
    col: PAL[i % PAL.length],
    delay: i * 0.12,
    rest: false,
  }));
  let t = 0;
  return fxOf(
    (dt) => {
      t += dt;
      for (const e of eggs) {
        if (t < e.delay || e.rest) continue;
        e.vy += 850 * dt;
        e.y += e.vy * dt;
        if (e.y > H - e.s * 1.2) {
          e.y = H - e.s * 1.2;
          e.vy *= -0.35;
          if (Math.abs(e.vy) < 30) e.rest = true;
        }
      }
      return t < 4.5;
    },
    () => {},
    (g, A) => {
      g.globalAlpha = A;
      for (const e of eggs) {
        if (t < e.delay) continue;
        g.fillStyle = e.col;
        g.beginPath();
        g.ellipse(e.x, e.y, e.s * 0.8, e.s * 1.1, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
  );
}

function bonfireFx({ W, H, sfx }: Ctx): Fx {
  const em: Array<{ x: number; y: number; vx: number; vy: number; life: number; max: number; s: number }> = [];
  let t = 0,
    acc = 0;
  sfx.whoosh(200, 900, { dur: 1.0, gain: 0.04 });
  return fxOf(
    (dt) => {
      t += dt;
      acc += 48 * dt;
      while (acc > 1) {
        acc--;
        em.push({ x: W / 2 + rand(-W * 0.3, W * 0.3), y: H, vx: rand(-20, 20), vy: rand(-70, -150), life: 0, max: rand(1.2, 2.8), s: rand(1, 2.4) });
      }
      for (let i = em.length - 1; i >= 0; i--) {
        const e = em[i];
        e.life += dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        if (e.life > e.max) em.splice(i, 1);
      }
      return t < 4.5;
    },
    (g, A) => {
      g.globalCompositeOperation = "lighter";
      for (const e of em) {
        const k = 1 - e.life / e.max;
        g.globalAlpha = A * k;
        blit(g, k > 0.5 ? "#ffcf6a" : "#ff6a1a", e.x, e.y, e.s * 3.4);
      }
    },
    (g, A) => {
      g.globalCompositeOperation = "lighter";
      g.globalAlpha = A * (0.5 + 0.08 * Math.sin(t * 9));
      blit(g, "#ff7a1a", W / 2, H, W * 0.55);
    }
  );
}

function splashFx({ ox, oy, sfx }: Ctx): Fx {
  const drops = Array.from({ length: 34 }, () => {
    const a = -Math.PI / 2 + rand(-1.1, 1.1),
      sp = rand(180, 380);
    return { x: ox, y: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: rand(2, 4.5) };
  });
  let t = 0;
  sfx.whoosh(1600, 300, { dur: 0.35, gain: 0.05 });
  return fxOf(
    (dt) => {
      t += dt;
      for (const d of drops) {
        d.vy += 600 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
      }
      return t < 4.5;
    },
    (g, A) => {
      g.globalAlpha = A * 0.8;
      g.fillStyle = "#7cc4ff";
      for (const d of drops) {
        g.beginPath();
        g.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        g.fill();
      }
    }
  );
}

function glitterFx({ W, H, ox, oy, sfx, o }: Ctx): Fx {
  const PAL = o?.pal ?? ["#ffd76a", "#fff1c2", "#ffb84d"];
  const gs = Array.from({ length: 50 }, () => {
    const a = rand(0, Math.PI * 2),
      sp = rand(40, 220);
    return { x: ox, y: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, s: rand(2, 4.5), col: pick(PAL), age: 0, max: rand(2.2, 4.2) };
  });
  let t = 0,
    acc = 0;
  [784, 988, 1175, 1568].forEach((f, i) => sfx.note(f, { at: i * 0.1, dur: 1.0, gain: 0.02, bell: 1 }));
  return fxOf(
    (dt) => {
      t += dt;
      acc += (t < 3.5 ? 20 : 0) * dt;
      while (acc > 1) {
        acc--;
        gs.push({ x: rand(0, W), y: rand(-10, H * 0.3), vx: rand(-8, 8), vy: rand(12, 32), s: rand(1.5, 4), col: pick(PAL), age: 0, max: rand(2.2, 4.0) });
      }
      for (let i = gs.length - 1; i >= 0; i--) {
        const p = gs[i];
        p.age += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.age > p.max) gs.splice(i, 1);
      }
      return t < 4.5 || gs.length > 0;
    },
    (g, A) => {
      g.globalCompositeOperation = "lighter";
      for (const p of gs) {
        const k = Math.max(0, 1 - p.age / p.max);
        g.globalAlpha = A * k;
        blit(g, p.col, p.x, p.y, p.s * 2.4);
      }
    }
  );
}

export const MAKERS: Record<CalendarEffectName, (c: Ctx) => Fx> = {
  snow: snowFx,
  fireworks: fireworksFx,
  confetti: (c) => confettiFx(c),
  hearts: heartsFx,
  bats: batsFx,
  lights: lightsFx,
  colours: coloursFx,
  petals: petalsFx,
  balloons: balloonsFx,
  lanterns: lanternsFx,
  crescent: crescentFx,
  candles: candlesFx,
  kites: kitesFx,
  eggs: eggsFx,
  bonfire: bonfireFx,
  splash: splashFx,
  glitter: glitterFx,
};
