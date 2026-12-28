// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Phase 9D · Celestial Memory and Until the Last Light.
import type { Instrument } from './cues';

// Both voices reuse the active palette and device. No decoding, feedback loop
// or context creation. Levels match the 55% audition at 44.1 kHz.
export function ring(
  { ctx, noise, palette, signal }: Instrument,
  complete: boolean,
  visit: AbortSignal,
) {
  if (signal.aborted || visit.aborted || ctx.state !== 'running') return;
  const life = AbortSignal.any([signal, visit]);
  // Allow four render quanta for scheduling. Whole blocks keep the relative
  // phases of the struck modes aligned with the offline audition.
  const start = ctx.currentTime + 512 / ctx.sampleRate;
  const length = complete ? 3.86 : 2.42;
  const level = complete ? 0.1043270154 : 0.1244258651;
  const dry = ctx.createGain();
  const high = ctx.createBiquadFilter(),
    low = ctx.createBiquadFilter();
  high.type = 'highpass';
  high.frequency.value = 112;
  low.type = 'lowpass';
  low.frequency.value = 5100;
  const out = ctx.createGain();
  out.gain.value = level;
  dry.connect(high).connect(low).connect(out);
  const width = complete ? 1.54 : 1.26;
  // Finite, progressively darker reflections, with no feedback path.
  for (const [offset, amplitude, pan, f] of [
    [0.033, 0.13, -0.3, 4450],
    [0.058, 0.108, 0.37, 3700],
    [0.103, 0.071, -0.44, 3100],
    [0.174, 0.058, 0.48, 2700],
    [0.246, 0.039, -0.34, 2380],
    [0.34, 0.028, 0.35, 1930],
  ] as const) {
    const delay = ctx.createDelay(),
      tone = ctx.createBiquadFilter(),
      send = ctx.createGain(),
      spread = ctx.createStereoPanner();
    delay.delayTime.value = offset * width;
    tone.type = 'lowpass';
    tone.frequency.value = f;
    send.gain.value = amplitude;
    spread.pan.value = pan;
    dry.connect(delay).connect(tone).connect(spread).connect(send).connect(high);
  }

  const { stroke, glow } = palette(ctx, dry, noise, 1, start);
  function tine(
    at: number,
    f: number,
    amp: number,
    life: number,
    pan = 0,
    bend = 1,
    attack = 0.004,
    wave?: PeriodicWave,
  ) {
    const t = start + at;
    const source = ctx.createOscillator();
    if (wave) source.setPeriodicWave(wave);
    source.frequency.setValueAtTime(f * bend, t);
    source.frequency.exponentialRampToValueAtTime(f, t + Math.min(0.032, life * 0.17));
    const gain = ctx.createGain(),
      panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    gain.gain
      .setValueAtTime(0, t)
      .linearRampToValueAtTime(amp, t + attack)
      .exponentialRampToValueAtTime(amp * 0.22, t + attack + (life - attack) * 0.32)
      .exponentialRampToValueAtTime(0.000001, t + life - 0.005)
      .linearRampToValueAtTime(0, t + life);
    source.connect(gain).connect(panner).connect(dry);
    source.start(t);
    source.stop(t + life);
  }

  function pixel(t: number, f: number, amp: number, d: number, p: number, up: number) {
    const pulse = ctx.createPeriodicWave(
      new Float32Array(7),
      Float32Array.from([0, 1, 0.16, 0.18, -0.044, 0.058, 0.02]),
    );
    const triangle = ctx.createPeriodicWave(
      new Float32Array(6),
      Float32Array.from([0, 1, 0, -0.107, 0, 0.031]),
    );
    // Soft-edged pulse with a short pitch scoop and a little struck glass.
    tine(t, f, amp, d, p, up, 0.0035, pulse);
    tine(t + 0.002, f * 2.003, amp * 0.205, d * 0.49, -p, 1.04, 0.002);
    tine(t + 0.004, f * 0.5, amp * 0.51, d * 0.79, 0, 1.011, 0.006, triangle);
    tine(t, f * 3.052, amp * 0.075, 0.055, p, 1.068, 0.0018);
  }
  function bell(t: number, f: number, amp: number, d: number, p: number) {
    // Independently damped modes keep the strike small and the low body clear.
    tine(t, f, amp, d, p, 1.003, 0.009);
    tine(t + 0.002, f * 1.0026, amp * 0.43, d * 0.9, -p, 1, 0.016);
    tine(t, f * 2.014, amp * 0.29, d * 0.56, p * 0.6, 1.005, 0.004);
    tine(t, f * 2.676, amp * 0.11, d * 0.24, -p * 0.6, 1.012, 0.003);
    tine(t, f * 4.087, amp * 0.08, d * 0.15, p, 1.006, 0.002);
    tine(t + 0.009, f * 0.5, amp * 0.29, d * 0.76, 0, 1, 0.018);
  }
  function glint(t: number, f: number, amp: number, p: number) {
    stroke(t, 0.151, f * 0.958, f, amp, 0.115, p, p * 0.4);
    stroke(t + 0.022, 0.188, f * 1.492, f * 1.504, amp * 0.36, 0.19, p * 0.5, -p * 0.7);
  }

  if (complete) {
    // Fourteen quiet pinpoints around a wider, low, slowly opening resonance.
    bell(0.005, 392, 0.68, 2.41, -0.12);
    glow(0.015, 2.05, 196, 0.18, 0.08);
    pixel(0.148, 588, 0.36, 0.36, 0.15, 0.883);
    bell(0.322, 980, 0.48, 1.95, 0.18);
    glow(0.328, 2.51, 294, 0.19, -0.18);
    for (let i = 0; i < 14; i++) {
      const u = i / 13;
      const f = [784, 1176, 1470, 980, 1764, 1568, 1176][i % 7] ?? 784;
      glint(
        0.408 + u * 0.915 + u * u * 0.252,
        f * (i >= 7 ? 1.5 : 1),
        0.073 - 0.032 * u,
        0.42 * Math.sin(i * 1.59),
      );
    }
    bell(0.881, 784, 0.46, 2.58, -0.085);
    bell(0.902, 1176, 0.205, 2.1, 0.17);
    glow(0.789, 2.72, 392, 0.178, 0.03);
    glow(1.02, 2.46, 490, 0.066, -0.19);
    stroke(1.25, 1.55, 1563, 1568, 0.021, 0.22, 0.31, -0.29);
  } else {
    bell(0.009, 640, 0.61, 2.03, -0.16);
    glow(0.03, 1.74, 320, 0.118, 0.19);
    bell(0.325, 960, 0.405, 1.87, 0.21);
    stroke(0.17, 1.31, 1252, 1280, 0.049, 0.24, 0.34, -0.08);
    bell(0.61, 1280, 0.102, 0.99, -0.32);
    glint(0.745, 1920, 0.038, 0.31);
    glow(0.55, 1.67, 479.5, 0.051, -0.24);
  }
  out.gain
    .setValueAtTime(level, start)
    .setValueAtTime(level, start + length - 0.12)
    .linearRampToValueAtTime(0, start + length - 0.008);
  // Connect only once the whole envelope is scheduled. Interruption never
  // stops scene audio, music or a subsequent discovery.
  const disconnect = () => {
    out.disconnect();
  };
  const timer = window.setTimeout(disconnect, (length + 0.06) * 1000);
  life.addEventListener(
    'abort',
    () => {
      clearTimeout(timer);
      out.gain.cancelScheduledValues(ctx.currentTime);
      out.gain.setTargetAtTime(0, ctx.currentTime, 0.003);
      window.setTimeout(disconnect, 20);
    },
    { once: true },
  );
  out.connect(ctx.destination);
}
