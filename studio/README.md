# Portfolio Studio

Portfolio Studio is the local Workbench for the [portfolio](../README.md). Try changes against the real site, inspect the proposed records and discard them when you're done. **There is no source writer or publish action.** The editor, draft bridge and cache stay outside public releases.

## Start from the repository root

Use a Git checkout, the Node 24 version in [the repository pin](../.nvmrc) and npm. Install once after cloning or updating the lockfile.

```sh
npm ci
npm run studio
```

In PowerShell use `npm.cmd` if the shell blocks npm's PowerShell shim. Wait for the printed Workbench and standalone URLs. Startup reserves two consecutive IPv4 loopback ports, prepares the portfolio in a private directory and checks the rendered routes before announcing readiness. The first choice is [127.0.0.1:4318](http://127.0.0.1:4318/). If occupied, Studio tries the next pairs up to 4336 and 4337. Pass `npm run studio -- --port 4330` to require a specific pair. Use the printed `/preview` URL for an independent preview of the current source, or open the separate preview from the Workbench toolbar to follow the active draft. Press Ctrl+C to stop both listeners.

## Try an edit

1. Open a project, change its description and watch the real Astro card. Use the language buttons or parallel translation fields. The saved view shows the original observation. Switch back to Draft to continue.
2. Open Media, choose one cover, adjust crop and focal point, then check the dimensions, encoded size, image budget and localized caption. Try an undo and a full revert. Local uploads never leave the machine. JPEG and lossy trial outputs are preview-only. Lossless WebP checks decoded pixels against the crop.
3. Use Arrange to change the visible order. Choose a hidden project and make it the flagship. Keep or replace the previous highlight. Check Recent Work separately. Removing a highlight leaves the catalog record and its evidence intact.
4. Search Contributions by repository, PR or title. Choose a story, reorder highlights or restore an earlier selection. Facts come from the current observation. Supply your own localized claims and pinned evidence for a new story. Previously retired stories are read from the [editorial archive](../docs/editorial/retired-stories.json). The source collection contains the selected stories. Unselected edits remain available in the temporary draft.
5. Use click-to-edit to select a field from the site. Turn it off for normal navigation, project dialogs, evidence panels, galleries of existing work and interactive experiences. Try tablet, phone, custom dimensions and fullscreen. The divider supports arrow keys.
6. Review shows proposed source values grouped by file and JSON pointer. Follow issues to the affected fields. Reset individual fields, use Ctrl/Cmd+Z and redo, or discard the draft. Validation is an editing aid. It cannot verify editorial claims, grant media rights or certify a release.

Direct entry points on the editor origin include `/#media`, `/#order`, `/#contributions`, `/#story`, `/#languages`, `/#profile`, `/#cv`, `/#mobile` and `/#home`.

## Ownership and lifetime

- [The portfolio](../portfolio/) owns its catalogs, translations, provenance, schemas, icons, GitHub synchronization, media policy, CV and rendering. [The Studio reader](src/editorial/data.js) returns a projection checked against those contracts. [Draft review](src/editorial/review.js) reconstructs complete proposed records and invokes the portfolio validator without writing them. This includes all locales and the existing screenshot inventory. Replacement bytes are inspected separately and remain blocked pending new provenance. The CV screen links the approved PDF. A prospective file is inspected by name and size only.
- The editor holds a working copy and bounded undo history in memory. Draft recovery saves an explicit checkpoint of up to 3 MiB including encoded images in this tab's session storage. A checkpoint is tied to the source revision and editorial inputs. It may survive a reload, and a browser can restore a closed session. It is unencrypted and local to that browser profile. Do not rely on it as long-term storage. Discard clears the current tab's checkpoint. Another origin or port has its own storage.
- [The supervisor](src/server/start.js) builds with installed Astro from tracked working files, including local edits to tracked files. Temporary build inputs under `studio/.cache/` are removed after each build. Source changes outside the editor require a restart. Preserve a draft before changing the checkout. A changed editorial base requires a new review.
- [The isolated preview](src/preview/render.js) asks Astro for all existing cards, evidence panels and supported icon markup. The read-only frame receives the draft through origin-, window-, document- and revision-checked messages. It updates bound content without rebuilding on keystrokes. Navigation and locale changes load actual pages. The site owns its scripts, artwork, dialogs and animations. The preview can show incomplete drafts. It is instrumented and does not replace a clean release build.
- Both servers bind to `127.0.0.1`. Editor operations require the editor origin and a per-process request token. The preview has no mutation endpoints. Keep the ports private. Do not use forwarding, shared tunnels, external hosting or an untrusted checkout. Loopback access does not isolate other software running as your user.

## GitHub observations

Startup uses the newest complete verified local observation or the portfolio's bundled history. `npm run studio -- --offline` forces history at startup. Highlights newer than that history stay editable with an availability warning. No automatic refresh runs. Use **Refresh from GitHub** with an authenticated GitHub CLI or the portfolio's usual local environment credentials. The portfolio synchronization code reads public data. No credential goes to the preview, editor or Astro subprocess.

The current archive, profile and activity remain together while a replacement is validated and rendered. On failure the last successful generation stays active. Missing upstream records remain flagged. The ignored `studio/.cache/observation.json` contains only the latest accepted public snapshot bundle. Drafts, unverified partial responses and GitHub credentials do not belong there.

## Verification and troubleshooting

Run `npm run studio:check` for formatting, lint, model, validation, server and isolation checks. With the repository Playwright browsers installed, run `npm run studio:e2e` for an offline integrated browser suite on ports 4340 and 4341. For the additional independent Astro comparison, run the following from the root with Chromium available.

```sh
node --import ./studio/src/server/register.js studio/tests/preview-parity.js
```

On Windows an installed Chrome executable can be selected locally with `PORTFOLIO_CHROME`. Hosted verification uses the pinned engines. If a port is unavailable, choose a different free pair. If startup fails, check Node, the root installation, Git checkout, valid catalogs, referenced images and approved PDF. Refresh failures can reflect connectivity, GitHub quota or invalid source identities. Retry once the cause clears. For unsupported image output choose PNG or lossless WebP. If the tab's storage quota is exhausted, reduce the proposed image size before checkpointing.

## Next stages

Phase 14C needs an explicit review and apply operation with source identity checks, conflict detection, interruption recovery and rollback. Phase 14D covers media provenance, durable optimized replacements and any future gallery schema. CV replacement requires independent publication and accessibility verification. Studio never commits drafts, changes hosting settings or deploys itself.

See [architecture](../docs/architecture/overview.md), [development](../docs/engineering/development.md), [license](../LICENSE), [notice](../NOTICE) and [licensing scope](../docs/licensing.md).
