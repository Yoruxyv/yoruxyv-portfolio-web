// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import {
  modules,
  sharedOwners,
  musicTracks,
  recordings,
  markers,
  experiences,
  templates,
  publicFiles,
  pageAssets,
  engineeringAssets,
  manrope,
} from './performance-ownership';
import {
  checkEngineeringRoute,
  checkInvitation,
  engineeringBudgetIssues,
  sharedWithEngineering,
} from './engineering';
import { invitation, railwayLayers } from '@/engineering/build/media';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { projectSelections, projectScreenshot } from '@/projects/definition';
import { parse } from 'parse5';
import { z } from 'zod';
import { checkCvActions, verifyCv } from '@/profile/cv';
import {
  cvPath,
  localizedPages,
  missingPages,
  privacyPages,
  releaseBase,
} from '@/seo/site';
import { nodes } from '../build/check-links';
import { siteBase } from '../build/site-base';
import {
  graphPath,
  performanceAccounting,
  type Ownership,
} from './performance-accounting';
import { performanceReport } from './performance-report';

const manifest = z.object({
  files: z.array(z.tuple([z.string(), z.hash('sha256')])),
  graph: z.array(
    z.object({
      file: z.string(),
      imports: z.array(z.string()),
      dynamic: z.array(z.string()),
      modules: z.array(z.object({ id: z.string(), bytes: z.number().nonnegative() })),
    }),
  ),
});

type Report = ReturnType<typeof performanceReport>;
type Route = Report['routes'][number];
type Distribution = ReturnType<typeof performanceAccounting>['distribution'][number];

export const windTextureLimit = 256 * 1024;

export const htmlLimit = 29696;
const cssLimit = 17408;
const startupLimits = {
  linked: { js: 17408, decoded: 47104 },
  entrance: { js: 26624, decoded: 67584 },
  'eligible desktop': { js: 37888, decoded: 96256 },
};
type Phase = keyof typeof startupLimits;
type StartupRoute = Route & { phase?: Phase };

/** Matched desktop private-commit samples in MiB, with navigation-relative
 * times in ms. Only a normally completed, admitted film can use the grace
 * period. Abandonment, bypass and scene peaks keep their original limit. */
export function desktopPeakLimit(sample: {
  at: number;
  admitted: boolean;
  completedAt: number | null;
  selectedAt: number | null;
}) {
  const { at, admitted, completedAt, selectedAt } = sample;
  return admitted &&
    completedAt !== null &&
    Number.isFinite(completedAt) &&
    completedAt >= 0 &&
    at >= 0 &&
    at <= completedAt + 2000 &&
    (selectedAt === null || at < selectedAt)
    ? 112
    : 96;
}

// Charge the shared scene runtime in full on every cold activation.
function activationScriptLimit(owner: string) {
  if (owner === 'train') return 12800;
  if (owner === 'wind' || owner === 'visitor' || owner === 'moonkeeper') return 5376;
  return 5120;
}

/** Report automatic dynamic transfers alongside linked entry costs. Keep the
 * original Train activation fully charged as well. Its integrity preflight
 * and literal import use the same immutable response. */
export function startupCosts(report: Report): StartupRoute[] {
  const scripts = report.files.filter((f) =>
    /^_astro\/(?:stage|train)\.[\w-]{8}\.js$/.test(f.path),
  );
  const stage = scripts.find((f) => f.path.startsWith('_astro/stage.'));
  const train = scripts.find((f) => f.path.startsWith('_astro/train.'));
  if (!stage || !train || scripts.length !== 2)
    throw Error('Missing or ambiguous entrance dependency');
  return report.routes.flatMap((route) => {
    if (scripts.some((file) => route.entry.includes(file.path)))
      throw new Error('Entrance and Train must remain conditional');
    const extra = (phase: Exclude<Phase, 'linked'>, files: typeof scripts) => {
      const charge = (cost: Route['javascript']) => {
        const total = { ...cost };
        for (const file of files) {
          total.raw += file.raw;
          total.gzip += file.gzip;
          total.brotli += file.brotli;
        }
        return total;
      };
      return {
        ...route,
        phase,
        file: route.file + ' ' + phase,
        entry: [...route.entry, ...files.map((f) => f.path)],
        text: charge(route.text),
        javascript: charge(route.javascript),
      };
    };
    return [
      route,
      extra('entrance', [stage]),
      extra('eligible desktop', [stage, train]),
    ];
  });
}

/** Collect byte-limit violations for the routes and one deferred distribution. */
export function budgetIssues(routes: StartupRoute[], owner: Distribution) {
  const issues: string[] = [];
  const check = (label: string, value: number, limit: number) => {
    if (!Number.isSafeInteger(value) || value < 0 || value > limit)
      issues.push(`${label} ${value} / ${limit} bytes`);
  };
  for (const r of routes) {
    // Every step is cumulative. The linked route is always checked separately.
    const limits = startupLimits[r.phase ?? 'linked'];
    check(r.file + ' initial text', r.text.brotli, htmlLimit + cssLimit + limits.js);
    check(r.file + ' HTML', r.html.brotli, htmlLimit);
    check(r.file + ' JS', r.javascript.brotli, limits.js);
    check(r.file + ' CSS', r.stylesheets.brotli, cssLimit);
    check(r.file + ' decoded JS', r.javascript.raw, limits.decoded);
    check(r.file + ' decoded CSS', r.stylesheets.raw, 84992);
  }
  const wind = owner.owner === 'wind',
    train = owner.owner === 'train';
  if (wind) check('Wind texture', owner.total.binary, windTextureLimit);
  for (const r of owner.routes) {
    check(r.file + ' activation JS', r.js, activationScriptLimit(owner.owner));
    check(r.file + ' decoded activation JS', r.decodedJs, train ? 30208 : 16384);
    check(r.file + ' activation CSS', r.css, 3072);
    check(r.file + ' localized data', r.data, 8192);
    check(r.file + ' activation text', r.text, train ? 17664 : 16384);
    check(r.file + ' activation total', r.brotli, wind ? 272 * 1024 : 81920);
  }
  check(owner.owner + ' distribution text', owner.total.text, 32768);
  return issues;
}

// One deferred procedural renderer. No fragment, font, audio or texture requests.
/** Check both the module count and compressed and decoded cost of lower-sky code. */
export function encounterIssues(
  cost: Pick<Distribution['total'], 'files' | 'js' | 'decodedJs'>,
) {
  if (
    cost.files !== 1 ||
    !Number.isSafeInteger(cost.js) ||
    !Number.isSafeInteger(cost.decodedJs) ||
    cost.js <= 0 ||
    cost.js > 20 * 1024 ||
    cost.decodedJs <= 0 ||
    cost.decodedJs > 48 * 1024
  )
    return ['Lower sky must fit one deferred module (20 KiB Brotli, 48 KiB decoded)'];
  return [];
}
/**
 * Check the scene and shared environment together. Pass raw recording byte
 * lengths excluding tide. Supplying tide separately in bytes selects the Train
 * limits. Omit it for Wind. An empty result means the costs fit.
 */
export function audioIssues(
  total: Pick<Distribution['total'], 'binary' | 'js' | 'decodedJs'>,
  lengths: number[],
  tide?: number,
) {
  const train = tide !== undefined;
  const valid = (n: number, max: number) =>
    Number.isSafeInteger(n) && n > 0 && n <= max;
  if (
    lengths.length !== (train ? 5 : 7) ||
    (train && !valid(tide, 164 * 1024)) ||
    lengths.some((n) => !valid(n, 160 * 1024)) ||
    !valid(total.binary, (train ? 744 : 840) * 1024) ||
    !valid(total.js, 3584) ||
    !valid(total.decodedJs, 8192)
  )
    return ['Deferred ' + (train ? 'Train' : 'Wind') + ' audio exceeds budget'];
  return [];
}
function one(paths: string[], rule: RegExp) {
  const matches = paths.filter((path) => rule.test(path));
  if (matches.length !== 1 || !matches[0])
    throw new Error('Expected one asset matching ' + String(rule));
  return matches[0];
}

function validateRoute(route: Route) {
  if (route.shells.length !== experiences.length)
    throw new Error('Unexpected scene count for ' + route.file);
  const font =
    route.file === 'zh/index.html' ? 'noto-sans-sc-portfolio' : 'manrope-variable';
  if (
    route.entry.length !== 3 ||
    !route.javascript.raw ||
    !route.stylesheets.raw ||
    route.preloads.length !== 2 ||
    route.preloads.some((p) => p.rel.join(' ') !== 'preload') ||
    route.hintedPaths.length !== 5 ||
    !route.hintedPaths.some((path) => path.startsWith('_astro/' + font + '.')) ||
    route.hintedPaths.filter((path) => path.startsWith('media/starry-night-'))
      .length !== 4
  )
    throw new Error('Unexpected entry or preload for ' + route.file);
}

type BuiltModule = Report['modules'][number];

function checkEngineeringImport(module: BuiltModule) {
  // Direct document links are checked against the two fingerprinted entries.
  if (module.dynamic.length || (module.eager.length && !module.path.endsWith('.html')))
    throw new Error('Unexpected Engineering import ' + module.path);
}

function checkHomepageImports(
  module: BuiltModule,
  files: Ownership['files'],
  isEntry: (path: string) => boolean,
  scripts: Set<string>,
  delayed: Set<string>,
) {
  const from = files.get(module.path)?.owner ?? '';
  for (const to of module.dynamic) {
    const target = files.get(to)?.owner ?? '';
    // Consume each allowed dependency exactly once, including deferred audio.
    const valid = isEntry(module.path)
      ? scripts.delete(to)
      : delayed.delete(from + ':' + target);
    if (!valid) throw new Error('Unexpected dynamic import ' + to);
  }
  if (module.eager.some((path) => !isEntry(path)))
    throw new Error('Unexpected static dependency ' + module.path);
}

function checkImports(report: Report, scripts: Set<string>, files: Ownership['files']) {
  const delayed = new Set([
    'train:train-audio',
    'wind:wind-audio',
    'sound:environment',
    'soundscape:music',
    'keepsake:chimes',
  ]);
  const isEntry = (path: string) => report.routes.every((r) => r.entry.includes(path));
  for (const module of report.modules) {
    if (files.get(module.path)?.owner === 'engineering') checkEngineeringImport(module);
    else checkHomepageImports(module, files, isEntry, scripts, delayed);
  }
  if (scripts.size || delayed.size) throw new Error('Missing activation module');
}
function assignAudio(paths: string[], assign: (path: string, owner: string) => void) {
  assign(one(paths, /^_astro\/sound\.[\w-]{8}\.js$/), 'sound');
  assign(one(paths, /^_astro\/music\.[\w-]{8}\.js$/), 'music');
  for (const name of musicTracks)
    assign(one(paths, new RegExp('^_astro/' + name + '\\.[\\w-]{8}\\.ogg$')), 'music');
  for (const [owner, { names }] of recordings) {
    assign(one(paths, new RegExp('^_astro/' + owner + '\\.[\\w-]{8}\\.js$')), owner);
    for (const name of names)
      assign(one(paths, new RegExp('^_astro/' + name + '\\.[\\w-]{8}\\.mp3$')), owner);
  }
}

function validateResources(
  shell: Route['shells'][number],
  name: string,
  texture: string | undefined,
  digests: Map<string, string>,
  base: string,
) {
  const control = name === 'train' || name === 'wind';
  if (
    shell['data-sound'] !== (control ? 'true' : undefined) ||
    shell['data-texture'] !== (texture && base + texture) ||
    shell['data-digest'] !==
      (texture &&
        'sha256-' + Buffer.from(digests.get(texture) ?? '', 'hex').toString('base64'))
  )
    throw new Error('Invalid activation resources for ' + name);
}

function validatePreparation(
  shell: Route['shells'][number],
  name: string,
  trainScript: string,
  digests: Map<string, string>,
  base: string,
) {
  const prepare = name === 'train' ? trainScript : undefined;
  if (
    shell['data-prepare'] !== (prepare && base + prepare) ||
    shell['data-prepare-integrity'] !==
      (prepare &&
        'sha256-' + Buffer.from(digests.get(prepare) ?? '', 'hex').toString('base64'))
  )
    throw new Error('Invalid preparation metadata for ' + name);
}

function checkStandalonePage(report: Report, file: string) {
  const missing = missingPages.some((page) => page.file === file);
  const limit = missing ? 5120 : 8192;
  const doc = report.files.find((entry) => entry.path === file);
  const edges = report.modules.find((entry) => entry.path === file);
  if (
    !doc ||
    doc.brotli > limit ||
    !edges ||
    edges.eager.length ||
    edges.dynamic.length
  )
    throw new Error(`${file} must remain standalone and within ${limit} Brotli bytes.`);
}

function screenshotFiles(fixture: boolean) {
  // The frozen visual build uses its own catalog and original media.
  if (fixture)
    return ['repoditor.png', 'semantix.png', 'tachyron.png', 'pangankita.webp'];
  return Array.from(projectSelections.screenshots, (name) => {
    const image = projectScreenshot(name);
    if (!image) throw new Error('Missing selected screenshot ' + name);
    return image.file;
  });
}

function assignPages(
  report: Report,
  paths: string[],
  base: string,
  fixture: boolean,
  assign: (path: string, owner?: string, route?: string) => void,
) {
  for (const path of publicFiles) assign(path);
  for (const { file } of [...privacyPages, ...missingPages]) {
    checkStandalonePage(report, file);
    assign(file, 'page', file);
  }
  for (const file of screenshotFiles(fixture)) assign('media/' + file);
  assign('media/' + invitation.file);
  for (const { file } of railwayLayers) assign('media/' + file, 'engineering');
  for (const pattern of engineeringAssets) assign(one(paths, pattern), 'engineering');
  for (const route of report.engineering) {
    assign(route.file, 'engineering', route.file);
    checkEngineeringRoute(route, base);
  }
  for (const pattern of pageAssets) assign(one(paths, pattern));
  const avatar = /^profile\/[a-f0-9]{64}\.webp$/;
  if (paths.some((path) => avatar.test(path))) assign(one(paths, avatar));

  for (const route of report.routes) {
    assign(route.file, 'page', route.file);
    validateRoute(route);
    checkInvitation(route, base);
  }
}

function ownership(
  report: Report,
  digests: Map<string, string>,
  base: string,
  fixture: boolean,
): Ownership {
  const paths = [...digests.keys()];
  const files = new Map<
    string,
    { owner: string; sha256: string; route?: string; consumers?: readonly string[] }
  >();
  const assign = (path: string, owner = 'page', route?: string) => {
    const sha256 = digests.get(path);
    if (!sha256 || files.has(path))
      throw new Error('Missing or repeated asset assignment ' + path);
    const consumers = sharedWithEngineering(path)
      ? ['engineering']
      : sharedOwners.get(owner);
    files.set(path, {
      owner,
      sha256,
      ...(consumers ? { consumers } : {}),
      ...(route ? { route } : {}),
    });
  };
  assignPages(report, paths, base, fixture, assign);
  const textures = new Map([
    ['moonkeeper', one(paths, /^_astro\/moonkeeper\.[\w-]{8}\.webp$/)],
    ['wind', one(paths, /^_astro\/wind\.[\w-]{8}\.webp$/)],
  ]);
  textures.forEach((path, name) => {
    assign(path, name);
  });
  const common = one(paths, /^_astro\/experience\.[\w-]{8}\.js$/);
  assign(common, 'experience');
  const encounters = one(paths, /^_astro\/encounters\.[\w-]{8}\.js$/);
  assign(encounters, 'encounters');
  const soundscape = one(paths, /^_astro\/soundscape\.[\w-]{8}\.js$/);
  assign(soundscape, 'soundscape');
  assign(one(paths, /^_astro\/kitten\.[\w-]{8}\.wav$/), 'soundscape');
  const keepsake = one(paths, /^_astro\/keepsake\.[\w-]{8}\.js$/);
  assign(keepsake, 'keepsake');
  assign(one(paths, /^_astro\/gathering\.[\w-]{8}\.css$/), 'keepsake');
  assign(one(paths, /^_astro\/chimes\.[\w-]{8}\.js$/), 'chimes');
  const colophon = one(paths, /^_astro\/colophon\.[\w-]{8}\.js$/);
  assign(colophon, 'colophon');
  const stage = one(paths, /^_astro\/stage\.[\w-]{8}\.js$/);
  assign(stage);
  const scripts = new Set([
    stage,
    colophon,
    keepsake,
    soundscape,
    common,
    encounters,
    one(paths, /^_astro\/sound\.[\w-]{8}\.js$/),
  ]);
  const trainScript = one(paths, /^_astro\/train\.[\w-]{8}\.js$/);
  for (const name of experiences) {
    const stylesheet = one(
      paths,
      new RegExp('^_astro/' + name + '\\.[\\w-]{8}\\.css$'),
    );
    const script = one(paths, new RegExp('^_astro/' + name + '\\.[\\w-]{8}\\.js$'));
    assign(stylesheet, name);
    assign(script, name);
    scripts.add(script);
    for (const route of report.routes) {
      const shell = route.shells.find((entry) => entry.id === name + '-dialog');
      const scene = paths.find((path) => base + path === shell?.['data-scene']);
      if (!scene || !shell) throw new Error('Missing ' + name + ' for ' + route.file);
      validateResources(shell, name, textures.get(name), digests, base);
      validatePreparation(shell, name, trainScript, digests, base);
      const hash = Buffer.from(digests.get(scene) ?? '', 'hex');
      if (
        shell['data-stylesheet'] !== base + stylesheet ||
        shell['data-integrity'] !== 'sha256-' + hash.toString('base64') ||
        scene !==
          '_astro/' + name + '.' + hash.toString('base64url').slice(0, 8) + '.txt'
      )
        throw new Error('Invalid ' + name + ' fingerprint for ' + route.file);
      assign(scene, name, route.file);
    }
  }
  assign(cvPath, 'cv');
  assignAudio(paths, assign);
  checkImports(report, scripts, files);
  return {
    files,
    trainScript,
    modules,
    templates: new Map(
      Object.entries(fixture ? templates.fixture : templates.authored),
    ),
  };
}

function checkCss(
  body: string,
  base: string,
  path: string,
  review: Ownership,
  owner: string,
) {
  for (const match of body.matchAll(/url\(\s*['"]?([^'")\s]+)/gi)) {
    const url = match[1] ?? '';
    const target = url.slice(base.length);
    const asset = review.files.get(target);
    const allowed =
      owner === 'engineering'
        ? manrope.test(target) && asset?.owner === 'page'
        : asset?.owner === owner && target !== 'media/' + invitation.file;
    if (!url.startsWith(base) || !allowed)
      throw new Error('Unexpected CSS dependency in ' + path);
  }
}

const forbiddenFragmentContent = [
  /\son\w+=/i,
  /<(?:script|iframe|object|img|image|style|link|embed|foreignObject)\b/i,
  /\s(?:src|srcset)=/i,
  /\s(?:xlink:)?href\s*=\s*(?!["']#)/i,
  /url\(\s*(?!#)/i,
];

/** Require the scene marker and reject active content and external resources. */
export function checkFragment(body: string, path: string, owner: string) {
  const marker = markers.get(owner);
  if (
    marker &&
    path.endsWith('.txt') &&
    (!body.includes('data-' + owner) ||
      !body.includes(marker) ||
      forbiddenFragmentContent.some((pattern) => pattern.test(body)))
  )
    throw new Error('Invalid localized fragment ' + path);
}

function expectedMediaCount(owner: string) {
  if (owner === 'music') return musicTracks.length;
  if (owner === 'soundscape') return 1;
  return recordings.get(owner)?.names.length ?? 0;
}

function checkTexture(
  report: Report,
  review: Ownership,
  path: string,
  body: string,
  owner: string,
) {
  const media = report.modules.find((m) => m.path === path)?.media ?? [];
  if (
    new Set(media).size !== media.length ||
    media.length !== expectedMediaCount(owner)
  )
    throw new Error('Missing ' + owner + ' media');
  for (const url of media) {
    const asset = review.files.get(url);
    if (
      asset?.owner !== owner ||
      !body.includes('sha256-' + Buffer.from(asset.sha256, 'hex').toString('base64'))
    )
      throw new Error('Invalid ' + owner + ' media integrity');
  }
}

function checkSceneOwnership(body: string, path: string, owner: string) {
  if (owner !== 'engineering' && railwayLayers.some(({ file }) => body.includes(file)))
    throw new Error('Engineering media leaked into ' + path);
  if (
    owner !== 'atlas' &&
    /data-atlas[ =>]|fa-(?:book|cover|orbit|leaf|icon)/.test(body)
  )
    throw new Error('Atlas content leaked into ' + path);
  if (
    owner !== 'train' &&
    /data-train[ =>]|train-(?:card|field|motion|story|ticket)/.test(body)
  )
    throw new Error('Train content leaked into ' + path);
  if (owner !== 'wind' && /data-wind[ =>]|wind-(?:card|field|motion|story)/.test(body))
    throw new Error('Wind content leaked into ' + path);
  if (
    owner !== 'moonkeeper' &&
    /data-moonkeeper|moonkeeper-(?:field|caption|motion)|data-(?:shore|rays|loops)=/.test(
      body,
    )
  )
    throw new Error('Moonkeeper content leaked into ' + path);
  if (
    owner !== 'visitor' &&
    /data-visitor|visitor-(?:field|room|motion)|mv-(?:kitten|moth)/.test(body)
  )
    throw new Error('Visitor content leaked into ' + path);
  if (
    owner !== 'nursery' &&
    /data-nursery(?:[=>\s]|$)|nursery-(?:scene|guide|field|depth|shape|release)|id="(?:ascent|thread|creation)-(?!meteor)|painted-creation|@keyframes drift/.test(
      body,
    )
  )
    throw new Error('Nursery content leaked into ' + path);
}

function checkSources(
  directory: string,
  report: Report,
  review: Ownership,
  base: string,
) {
  for (const { path } of report.files) {
    const asset = review.files.get(path);
    if (!asset || !/\.(?:css|js|html|txt)$/.test(path)) continue;
    const body = readFileSync(join(directory, path), 'utf8');
    const home = localizedPages.find((page) => page.file === path);
    if (home) checkCvActions(nodes(parse(body)), base, home.locale);
    checkSceneOwnership(body, path, asset.owner);
    if (path.endsWith('.js')) checkTexture(report, review, path, body, asset.owner);
    if (path.endsWith('.css')) checkCss(body, base, path, review, asset.owner);
    checkFragment(body, path, asset.owner);
  }
}

/**
 * Inspect a complete build, retaining delivery diagnostics for browser checks.
 * @param prefix - Deployment base used when resolving emitted URLs.
 * @param fixture - Select visual fixture locks only for the matching build.
 * @throws On graph, inventory or source violations.
 */
export function inspectPerformance(
  directory = 'dist',
  prefix = releaseBase(),
  fixture = process.env.PORTFOLIO_VISUAL_CONTENT === '1',
) {
  const base = siteBase(prefix);
  const cv = verifyCv(directory);
  const built = manifest.parse(JSON.parse(readFileSync(graphPath(directory), 'utf8')));
  const report = performanceReport(directory, base);
  const digests = new Map(built.files);
  if (digests.get(cvPath) !== cv.sha256)
    throw new Error('The build manifest must include the verified public CV.');
  const review = ownership(report, digests, base, fixture);
  const { issues, distribution } = performanceAccounting(report, built.graph, review);
  if (issues.length) throw new Error(issues.join('\n'));
  checkSources(directory, report, review, base);
  function audioCost(owner: string) {
    const audio = distribution.find((item) => item.owner === owner);
    if (!audio) throw new Error('Missing ' + owner);
    const files = report.files.filter(
      (f) =>
        f.path.endsWith('.mp3') &&
        [owner, 'environment'].includes(review.files.get(f.path)?.owner ?? ''),
    );
    const tide = files.find((f) => f.path.startsWith('_astro/tide.'));
    issues.push(
      ...audioIssues(
        audio.total,
        files.filter((f) => f !== tide).map((f) => f.raw),
        tide?.raw,
      ),
    );
    return audio.total;
  }
  const audio = audioCost('wind-audio'),
    trainAudio = audioCost('train-audio');
  const sky = distribution.find((item) => item.owner === 'encounters');
  const effects = distribution.find((item) => item.owner === 'soundscape')?.total;
  const music = distribution.find((item) => item.owner === 'music')?.total;
  if (
    !music ||
    music.files !== 4 ||
    music.js > 2048 ||
    music.decodedJs > 5120 ||
    music.binary > 6656 * 1024 ||
    report.files.some((file) => file.path.endsWith('.ogg') && file.raw > 2350 * 1024)
  )
    issues.push('Deferred music exceeds budget');
  if (
    !effects ||
    effects.files !== 2 ||
    effects.js > 3584 ||
    effects.decodedJs > 8192 ||
    effects.binary > 160 * 1024
  )
    issues.push('Deferred soundscape exceeds budget');
  if (!sky) throw new Error('Missing lower-sky encounters');
  issues.push(...encounterIssues(sky.total));
  const startup = startupCosts(report);
  issues.push(...engineeringBudgetIssues(report.engineering));
  const activations = [...experiences, 'colophon', 'keepsake', 'chimes'].map((name) => {
    const owner = distribution.find((item) => item.owner === name);
    if (!owner) throw new Error('Missing ' + name + ' distribution');
    issues.push(...budgetIssues(name === experiences[0] ? startup : [], owner));
    return owner;
  });
  return {
    issues,
    report,
    cv,
    activations,
    startup,
    review,
    audio,
    trainAudio,
    effects,
    music,
    encounters: sky.total,
  };
}

/** Enforce every delivery limit before a build may pass the release gate. */
export function checkPerformance(
  directory = 'dist',
  prefix = releaseBase(),
  fixture = process.env.PORTFOLIO_VISUAL_CONTENT === '1',
) {
  return enforcePerformance(inspectPerformance(directory, prefix, fixture));
}

/** The asset checker can record diagnostics before rejecting an over-budget build. */
export function enforcePerformance(inspection: ReturnType<typeof inspectPerformance>) {
  const { issues, ...result } = inspection;
  if (issues.length) throw new Error(issues.join('\n'));
  return result;
}
