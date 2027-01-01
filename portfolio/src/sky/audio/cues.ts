// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import type { palette } from './timbre';
import type { Discovery } from '@/sky/night/night-field';
import { byId } from '@/shared/by-id';

export type Moment =
  | Exclude<Discovery, 'wind-kite' | 'wandering-planet'>
  | 'flight'
  | 'cover'
  | 'next'
  | 'back'
  | 'spiral'
  | 'release'
  | 'kitten'
  | 'koi';
// Available only after a trusted gesture opened the shared device.
export interface Instrument {
  ctx: AudioContext;
  palette: typeof palette;
  noise: AudioBuffer;
  signal: AbortSignal;
}
export type Player = ((
  moment: Moment | 'ambient' | 'mute' | 'stop',
  visit?: AbortSignal,
) => void) & { instrument?: Instrument };

export let cue: Player | undefined;
export const listen = byId('listen');
// A failed write leaves a document choice ahead of readable but stale storage.
// A successful local save or a remote mute reconciles it. External enable
// never starts a device. Keep writes in the two independently lazy players.
export const preference: {
  name: string;
  fallback: boolean;
  pending?: boolean | undefined;
} = {
  name: listen?.dataset.preference ?? '',
  fallback: true,
};

/** Replace the document cue handler or clear it when its audio session ends. */
export function install(play?: Player) {
  cue = play;
}
