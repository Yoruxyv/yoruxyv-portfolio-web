// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// First Light integration, 25 December 2026.
import { onAbort } from '@/shared/listen';

interface InputNavigator extends Navigator {
  scheduling?: { isInputPending?: () => boolean };
}
/** Admission uses a real idle deadline, never a timeout or a second frame loop. */
export function admission(
  signal: AbortSignal,
  available: () => boolean,
  step: (now: number) => number | false,
) {
  let previous = 0,
    quiet = 0,
    until = 0,
    lastOffer = 0,
    period = 16.67,
    cost = 0,
    index = 0;
  let job: number | undefined,
    finished = false;
  const samples: number[] = [];
  const source: InputNavigator = navigator;
  const drop = () => {
    if (job !== undefined) cancelIdleCallback(job);
    job = undefined;
  };
  onAbort(signal, drop);
  function consume(slot: IdleDeadline) {
    job = undefined;
    if (signal.aborted || finished) return;
    const now = performance.now();
    const ms = slot.timeRemaining();
    if (
      now - lastOffer > Math.min(19, period * 1.12) ||
      now < until ||
      quiet < 5 ||
      slot.didTimeout
    )
      return;
    if (
      !Number.isFinite(ms) ||
      ms < Math.max(2, Math.min(2.2, period * 0.2), Math.min(4, cost + 0.45))
    ) {
      cost *= 0.95;
      return;
    }
    if (source.scheduling?.isInputPending?.() || !available()) return;
    const result = step(now);
    if (result === false) {
      finished = true;
      return;
    }
    if (!result) return;
    const elapsed = performance.now() - now;
    cost = Math.max(cost * 0.65, elapsed);
    until = now + elapsed + result;
    if (elapsed > Math.min(3, period * 0.33) || elapsed + 0.4 > ms) {
      quiet = 0;
      until = Math.max(
        until,
        now +
          elapsed +
          (period < 10 && elapsed + 0.4 <= ms && elapsed < 4 ? period * 7 : 190),
      );
    }
  }
  function idle(slot: IdleDeadline) {
    try {
      consume(slot);
    } catch {
      finished = true;
    }
  }
  function observe(time: number) {
    const dt = previous ? time - previous : 0;
    previous = time;
    if (dt >= 4 && dt <= 20) {
      samples[index++ % 9] = dt;
      if (samples.length >= 4 && index % 4 === 0)
        period =
          [...samples].sort((a, b) => a - b)[Math.floor(samples.length / 2)] ?? period;
    }
    if (dt <= Math.min(25, period * 1.65)) {
      quiet++;
      return;
    }
    drop();
    quiet = 0;
    const pause =
      period < 10 && dt <= 3.5 * period ? Math.max(6 * period, 3 * dt) : 165;
    until = Math.max(until, time + pause);
  }
  return (progress: number, time: number) => {
    if (finished || signal.aborted) return;
    if (progress >= 0.92) {
      finished = true;
      drop();
      return;
    }
    observe(time);
    if (quiet < 5 || progress < 0.102 || time < until || job !== undefined) return;
    lastOffer = time;
    job = requestIdleCallback(idle);
  };
}
