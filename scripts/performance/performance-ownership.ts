// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
const pageModules = [
  '\0vite/preload-helper.js',
  'src/browser/dialogs.ts',
  'src/browser/navigation.ts',
  'src/browser/start.ts',
  'src/contributions/archive.browser.ts',
  'src/evidence/studio.browser.ts',
  'src/profile/contact.browser.ts',
  'src/projects/screenshot.browser.ts',
  'src/shared/by-id.ts',
  'src/shared/listen.ts',
  'src/shared/sequence.ts',
  'src/shared/observe-size.ts',
  'src/shared/painting-depth.ts',
  'src/shared/media.ts',
  'src/sky/core/celestial-shape.ts',
  'src/sky/audio/cues.ts',
  'src/sky/village/discovery.ts',
  'src/sky/core/memories.ts',
  'src/sky/night/night.ts',
  'src/sky/experience/experience-loader.ts',
  'src/sky/experience/preparation.ts',
  'src/sky/entrance/gate.ts',
  'src/sky/entrance/motion.ts',
  'src/sky/entrance/light.ts',
  'src/sky/entrance/stage.ts',
  'src/sky/entrance/stage.css',
  'src/sky/entrance/start.ts',
  'src/sky/entrance/sample.ts',
  'src/sky/entrance/admission.ts',
  'src/sky/entrance/lease.ts',
  'src/sky/experience/journey.ts',
  'src/sky/painting/painting.ts',
  'src/sky/core/preference.ts',
  'src/sky/core/starlight.ts',
  'src/sky/village/village.ts',
  'src/sky/core/verified.ts',
];
const nurseryModules = [
  'nursery-depth',
  'nursery-formation',
  'nursery-light',
  'nursery',
  'passage',
].map((name) => 'src/sky/nursery/' + name + '.ts');
export const musicTracks = ['river', 'windows', 'blue'];
export const recordings = new Map([
  [
    'wind-audio',
    {
      directory: 'wind/recordings',
      names: ['grove', 'rain', 'summer', 'festival', 'dry'],
    },
  ],
  [
    'train-audio',
    { directory: 'train/recordings', names: ['rail', 'pane', 'tide', 'surf'] },
  ],
  ['environment', { directory: 'audio/environment', names: ['bird', 'bugs'] }],
]);
export const markers = new Map([
  ['atlas', 'class="folio"'],
  ['train', 'class="train-field"'],
  ['wind', 'class="wind-field"'],
  ['nursery', 'data-passages'],
  ['visitor', 'id="mv-kitten"'],
  ['moonkeeper', 'class="moonkeeper-field"'],
]);
export const experiences = [...markers.keys()];
export const modules = new Map<string, string>([
  ...[
    'encounters',
    'night-brush',
    'visitors/night-comet',
    'night-controls',
    'night-field',
    'night-input',
    'visitors/night-jelly',
    'visitors/night-kite',
    'visitors/night-letter',
    'night-links',
    'night-openings',
    'visitors/night-planet',
    'visitors/night-ray',
    'night-routes',
    'visitors/night-swallow',
    'night-travel',
    'night-visitors',
  ].map((name) => ['src/sky/night/' + name + '.ts', 'encounters'] as const),
  ['src/sky/village/keepsake.ts', 'keepsake'],
  ['src/sky/village/etchings.ts', 'keepsake'],
  ['src/sky/village/gathering.css', 'keepsake'],
  ['src/sky/audio/chimes.ts', 'chimes'],
  ['src/browser/colophon.ts', 'colophon'],
  ['src/browser/colophon.css', 'colophon'],
  ['src/sky/atlas/atlas.ts', 'atlas'],
  ['src/sky/atlas/binding.ts', 'atlas'],
  ['src/sky/audio/sound.ts', 'sound'],
  ...['soundscape', 'timbre', 'paper', 'voices'].map(
    (name) => ['src/sky/audio/' + name + '.ts', 'soundscape'] as const,
  ),
  ['src/sky/audio/kitten.wav', 'soundscape'],
  ['src/sky/audio/music.ts', 'music'],
  ...musicTracks.map(
    (name) => ['src/sky/audio/music/' + name + '.ogg', 'music'] as const,
  ),
  ['src/sky/audio/environment.ts', 'environment'],
  ...[
    'train',
    'train-paint',
    'train-art',
    'train-carriage',
    'train-stroke',
    'train-motion',
    'train-coast',
  ].map((name) => ['src/sky/train/' + name + '.ts', 'train'] as const),
  ...['train-audio', 'train-recordings'].map(
    (name) => ['src/sky/train/' + name + '.ts', 'train-audio'] as const,
  ),
  ...['wind', 'wind-art'].map(
    (name) => ['src/sky/wind/' + name + '.ts', 'wind'] as const,
  ),
  ...['wind-audio', 'wind-recordings'].map(
    (name) => ['src/sky/wind/' + name + '.ts', 'wind-audio'] as const,
  ),
  ...[...recordings].flatMap(([owner, { directory, names }]) =>
    names.map((name) => ['src/sky/' + directory + '/' + name + '.mp3', owner] as const),
  ),
  ['src/sky/experience/experience.ts', 'experience'],
  ...['moonkeeper', 'moonkeeper-motion', 'moonkeeper-art'].map(
    (name) => ['src/sky/moonkeeper/' + name + '.ts', 'moonkeeper'] as const,
  ),
  ...['visitor', 'visitor-art', 'visitor-motion'].map(
    (name) => ['src/sky/visitor/' + name + '.ts', 'visitor'] as const,
  ),
  ...[
    'stories',
    'navigation',
    'painting',
    'fairy',
    'train',
    'railway',
    'timeline',
    'motion',
    'measurements',
  ].map((name) => ['src/engineering/' + name + '.ts', 'engineering'] as const),
  ...pageModules.map((id) => [id, 'page'] as const),
  ...nurseryModules.map((id) => [id, 'nursery'] as const),
]);

// Only authored evidence, the ordinary meteor and the masked Visitor sample may use inert templates.
// Review serialized content for each locale before updating these locks.
export const templates = {
  authored: {
    'index.html': 'fb3328d51f5a97bbcc58a5b0c12d715d3a5e2e77b05b8ba988ddf3884155b9a9',
    'id/index.html': 'e517f44004c682c0fd19c2bb305acbdb39b0bae0381e0084a6c3b6b44acd0765',
    'zh/index.html': '252e6febccd62490f057f14f1e8d7d690aa2920d509916726a079819a3e649f7',
  },
  fixture: {
    'index.html': 'a12f361021b74b7fa9f7a94c488ebed6b5ac5e3a770023fd0b596bb792aeffe6',
    'id/index.html': '340fb3fa344e11c148b38cb0876efe61a99dee1199d6fe328553615739186a8b',
    'zh/index.html': '0be3b836e21c656dd0eda89052d362c90b2a2237549d410fd14537e1e9b9e29d',
  },
};

export const publicFiles = [
  'apple-touch-icon.png',
  'favicon-32.png',
  'favicon.svg',
  'robots.txt',
  'sitemap.xml',
  'social-card.jpg',
  'social-card-id.jpg',
  'social-card-zh.jpg',
  ...[
    'hans-github-avatar.png',
    'manrope-OFL.txt',
    'noto-sans-sc-OFL.txt',
    'painting-depth.png',
    'painting-shader.glsl',
    'pangankita.webp',
    'technologies.svg',
    'starry-night.jpg',
    ...[768, 1080, 1440, 1879].map((w) => `starry-night-${w}.avif`),
  ].map((file) => 'media/' + file),
];

export const engineeringAssets = [
  /^_astro\/Engineering\.[\w-]{8}\.css$/,
  /^_astro\/Engineering\.astro_astro_type_script_index_0_lang\.[\w-]{8}\.js$/,
];

export const manrope = /^_astro\/manrope-variable\.[\w-]{8}\.woff2$/;

export const pageAssets = [
  /^_astro\/footer\.[\w-]{8}\.svg$/,
  /^_astro\/Portfolio\.[\w-]{8}\.css$/,
  /^_astro\/Portfolio\.astro_astro_type_script_index_0_lang\.[\w-]{8}\.js$/,
  manrope,
  /^_astro\/noto-sans-sc-portfolio\.[\w-]{8}\.woff2$/,
  /^_astro\/noto-sans-sc-details\.[\w-]{8}\.woff2$/,
  /^_astro\/night-currents\.[\w-]{8}\.webp$/,
];

export const sharedOwners = new Map([
  ['experience', experiences],
  ['sound', ['wind', 'train']],
  ['environment', ['wind-audio', 'train-audio']],
]);
