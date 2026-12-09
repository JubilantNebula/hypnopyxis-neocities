# HypnoPyxis — Project specification

## 1. Objective and scope

Maintain a functional static personal site for Neocities, primarily focused on roleplay. It should introduce the owner, what they are looking for, their preferences, tags, boundaries and links, with a secondary section about computing and competitive gaming. Do not invent personal information or preferences: use identifiable placeholders.

The GitHub repository must be suitable for public use and reuse without distributing third-party assets. Prioritize simple maintenance, centralized configuration and version control with Git. Do not publish or create remote repositories without authorization.

## 2. Stack

- Eleventy (11ty), Nunjucks, semantic HTML, native CSS and vanilla JavaScript.
- Node.js and npm for development and builds; Git for version control. Pin compatible versions and keep package-lock.json.
- No React, Tailwind, TypeScript, backend, database or unnecessary external services.
- Static output in `_site/`, compatible with Neocities and without server dependencies.
- A single page with visual states and navigable sections.

## 3. Visual identity

Inspiration: Neocities, old web/Y2K, chibi anime, retro interfaces and spirals. The owner's current direction is a restrained masculine profile with upright, firm typography, a graphite base and brass and green details tied to local assets. Preserve multicolor accents and the pendulum; avoid romantic italics, decorative hearts and excessive stars. Maintain readability and avoid clutter. Do not recolor private assets.

Three states:

1. `default`: a nearly black background, near-monochrome colors, low-contrast static spirals and normal characters. A restrained, silent warning.
2. `transitioning`: a metallic coin suspended from a chain, gentle swinging, a multicolor spiral and the gradual introduction of brass, green, pink, cyan, yellow and violet; optional sound.
3. `hypnotized`: the revealed profile, a dark base with multicolor borders and accents, and characters in their active state.

Do not use flashes, strobes, abrupt brightness changes or aggressive motion patterns. Colors must appear gradually. Mockups are composition references, not backgrounds that replace the interface.

## 4. Entry flow

The warning occupies at least the visible browser height. Keep it brief: the site name, an 18+ warning, a short summary about photosensitivity, motion, patterns and sound, and icons. Require adult confirmation and provide a single "Enter" button. Use accessible "Animation" and "Sound" controls; disabling animation opens the profile directly after confirmation. Do not display an informational disclaimer or a separate "Enter without effects" button. Exiting uses a configurable destination or a neutral screen. Adult confirmation is informational, not actual age verification or secure access control.

When accepted with motion enabled:

- Fade out the warning and display a central coin with a chain.
- Swing the coin like a pendulum for two or three cycles, with a soft metallic resonance if sound is enabled.
- Gradually introduce color and switch both characters to their active variants without abrupt position or size changes.
- Remove the coin and reveal the profile.
- Use a configurable initial duration of 4 seconds. Allow skipping the introduction at any time.

Implement the coin using original SVG and CSS, without downloading external artwork. Sound may be absent; it must never prevent entry. Do not use full-screen video. Never play audio on the warning screen; playback during the introduction requires an enabled sound preference. If the browser blocks playback, offer a button to enable sound at the elapsed scene time without restarting the animation.

Store acceptance in sessionStorage and sound/motion preferences in localStorage, handling unavailable storage. Reloading an accepted session replays the introduction when motion is enabled and the browser permits it; attempt audio only if sound is already enabled. Without effects or with reduced motion, open the final profile directly. Do not replay the introduction when navigating between sections.

## 5. Characters and local assets

Do not include character names, franchises, authors, original GIFs or third-party visual references in public code. Use generic identifiers `left` and `right`, and states `default` and `active`.

Local asset contract (configurable default paths):

```text
src/assets/local/
  characters/
    left-default.gif
    left-active.gif
    right-default.gif
    right-active.gif
    left-default.png
    left-active.png
    right-default.png
    right-active.png
  audio/pendulum.mp3
  images/avatar.png
```

PNGs are optional static alternatives. If they are absent, use original static placeholders or hide decoration. Do not play GIFs with reduced motion or before accepting the warning: use normal static frames on entry. Do not load active GIFs until appropriate and only when motion is allowed. If the user changes the preference, immediately replace GIFs with static images.

Do not redraw, recolor, distort or otherwise alter original assets. Preserve transparency, proportions and framing. Preload allowed assets without blocking navigation. Handle missing or corrupt files and audio failures. Avoid predictable 404 requests by checking existence at build time or using a generated manifest. Placeholders must be simple original SVGs, not imitations of third-party characters.

The entire local folder is excluded from Git. Do not copy third-party assets into other tracked folders, documentation, tests, screenshots, history or public artifacts. Private references are also excluded. The local build may include local assets; the public build must work without them. Publishing assets on Neocities requires permission regardless of their exclusion from GitHub.

## 6. Profile and responsive layout

Desktop: three columns, with a left character, priority central content and a right character. Keep characters visible with sticky positioning only when space permits; never cover controls or text.

Tablet: reduce side columns and move characters into the header when space is limited.

Mobile: hide characters on the warning screen. During the introduction, place them at the sides, allowing wider images and overlap behind the pendulum, which stays in front. Align images toward their outer edge when space is limited. In the profile, frame both characters beside the centered name. Always display complete images with `object-fit: contain`. Give characters wide side columns, use the margins and allow extra presentation height while keeping the name readable and controls clear. Keep sizes and vertical adjustment configurable in theme. Use a single content column and stacked sections without horizontal scrolling; adapt the pendulum and controls for touch.

Apply initial character positions and sizes before enabling CSS transitions so they do not grow or move from zero dimensions. Skip animated position and size changes with reduced motion.

Use a single set of anchor navigation links in a fixed desktop header and a fixed bottom bar on mobile. Include original icons, configurable labels and an accessible active section indicator using `aria-current="location"`. Reserve space for the bar and offset the header when navigating. Keep keyboard focus visible and move it to the destination. Do not use tab roles for single-page anchors.

Configurable sections:

- About me: a short introduction and optional avatar.
- Looking for: roleplay style and what the owner is seeking.
- Interests & Tags: editable categories and lists.
- Boundaries: limits and conditions.
- Beyond Roleplay: computing, competitive gaming and other interests.
- Contact & Links: optional links; hide empty entries.
- Credits: resource, source, optional link and note for each asset.

The initial site language remains Spanish, with editable labels to allow switching to English. Translating repository documentation does not change the site's content language. Do not implement a complex translation system for the MVP.

## 7. Configuration without code changes

Use JSON for structured data and `.env` exclusively for secrets or operational variables. Frontend values are public, even when sourced from ignored files: never insert tokens or secrets into compiled HTML, JS or JSON. `.env` is not loaded automatically.

Keep five tracked `*.example.json` files and five corresponding ignored `*.local.json` overrides in `config/`. The build uses examples when local overrides are absent. Overrides are optional: merge objects recursively, replace entire arrays and substitute scalar values. Validate configuration and issue clear errors without printing secrets. Do not duplicate sources of truth. Use the tracked examples as the reference for the supported schema.

| Base file | Responsibility |
| --- | --- |
| profile | Name, avatar, bio, preferences, categorized tags, boundaries, interests, links and resource credits |
| site | Language, warning text, navigation, section order and visibility |
| theme | State palettes, typography, widths, character sizes and framing, decoration |
| effects | Duration, cycles, amplitude, volume, sound and motion settings |
| assets | Generic paths, static alternatives and fallbacks |

Example profile override:

```json
{
  "displayName": "[Your name]",
  "bio": "[Complete your introduction]",
  "lookingFor": "[Complete your preferences]",
  "tags": [{ "label": "Primary", "items": ["[Your tag]"] }],
  "boundaries": [],
  "hobbies": [
    { "label": "[Your interest]", "icon": "code" },
    "[Another interest]"
  ],
  "links": [],
  "credits": [
    {
      "resource": "[Resource used]",
      "source": "[Author or source]",
      "url": "https://example.com/resource",
      "note": "[Optional detail]"
    }
  ]
}
```

Interests support plain text and `{label, icon}` objects, including mixed lists. Preserve compatibility with plain text. Supported icon keys are `code`, `rhythm`, `gaming`, `anime`, `music`, `sleep` and `interest`; an empty icon key selects the generic icon. Validate keys and use original decorative SVGs without external dependencies or changes to the owner's text.

Credits contain text fields `resource`, `source`, `url` and `note`; an empty string omits the optional link or note. Hide entries without a resource or source, and show `site.ui.creditsEmpty` when no entries remain. The source label is configurable through `site.ui.creditSource`. Validate links and escape text. Actual third-party names and links belong only in the ignored local override; examples, documentation and tests use generic data.

Example effects override:

```json
{
  "durationMs": 4000,
  "dockDurationMs": 900,
  "pendulumCycles": 2,
  "swingDegrees": 25,
  "mobileSwingDegrees": 12,
  "soundAvailable": false,
  "soundEnabledByDefault": false,
  "motionEnabledByDefault": true,
  "volume": 0.25,
  "allowSkip": true
}
```

Example asset paths:

```json
{
  "left": {
    "default": "assets/local/characters/left-default.gif",
    "active": "assets/local/characters/left-active.gif",
    "defaultStill": "assets/local/characters/left-default.png",
    "activeStill": "assets/local/characters/left-active.png"
  },
  "right": {
    "default": "assets/local/characters/right-default.gif",
    "active": "assets/local/characters/right-active.gif",
    "defaultStill": "assets/local/characters/right-default.png",
    "activeStill": "assets/local/characters/right-active.png"
  },
  "sound": "assets/local/audio/pendulum.mp3",
  "avatar": "assets/local/images/avatar.png"
}
```

Generate CSS Custom Properties from theme and expose only necessary options to the browser. Escape text and validate links and paths; do not allow HTML injection from configuration. Include `npm run setup` to create local files from examples without overwriting existing files. Setup must not be required to build a clean checkout.

## 8. Architecture

```text
HypnoPyxis/
  config/
    profile.example.json
    site.example.json
    theme.example.json
    effects.example.json
    assets.example.json
  scripts/
    config.mjs          # Configuration, validation, manifest and theme tokens
    setup.mjs
    build-public.mjs
  src/
    _includes/          # Nunjucks layout and components
    assets/
      css/              # Layout, components, animations and responsive styles
      js/               # States, transitions and preferences
      placeholders/     # Original generic assets
      local/            # Ignored by Git
    index.njk
  test/
  references/           # Ignored by Git
  _site/                # Generated, ignored by Git
  .github/workflows/ci.yml
  .env.example
  .gitignore
  .nvmrc
  eleventy.config.js
  package.json
  package-lock.json
  AGENTS.md
  HYPNO_PROJECT.md
  README.md
```

Keep the architecture simple. Configure passthrough copying and paths compatible with static hosting; do not depend on source files at runtime. Avoid copying entire private configuration files into the output.

## 9. GitHub and privacy

Maintain `.gitignore` before adding files to Git:

```gitignore
node_modules/
_site/
.env
.env.*
!.env.example
/config/*.local.json
/src/assets/local/
/references/
/private-checks/
.DS_Store
*.log
```

`.env.example` contains only variable names and empty or fictional values; no credentials are required for the MVP. Check `git status`, `git diff`, `git ls-files` and `git check-ignore` before any commit. Report private files already tracked; do not assume .gitignore removes them from history. Do not rewrite history or force push without authorization.

Keep GitHub Actions CI running `npm ci`, `npm test`, `npm run build` and `npm run build:public` with public example configuration and no private assets. Use minimal read permissions. Do not upload build artifacts. The owner has authorized automatic Neocities deployment after integration into protected `main` and successful public checks: retrieve configuration from GitHub Secrets and authorized images from a private R2 bucket in an isolated temporary workspace. Keep deployment credentials out of pull-request checks, compiled output, caches and logs. Deploy without a separate approval and retain the manual dry run. See [deployment setup](docs/deployment.md). Do not choose a license for third-party resources or the project without consulting the owner.

Workflow: local changes -> git diff review -> tests and builds -> commit public code/configuration -> authorized push. Local overrides and assets are not versioned: keep a separate private backup. To publish on Neocities, build locally and upload only authorized files from `_site/`, or use the documented Secrets/R2 workflow. Never upload `.env`, private source files or references. The private deployment must provide a dry run without Neocities uploads, preserve existing local files, reject audio for free accounts and verify the uploaded output. Branch rules require a PR and successful checks before merge; a sole maintainer reviews and merges without requiring another reviewer. The workflow triggers after checks on `main` succeed.

## 10. Accessibility and robustness

Respect prefers-reduced-motion from the first render, with static alternatives and explicit controls. Sound is off by default and opt-in, with volume and mute controls. Avoid unnecessary persistent motion. Offer accessible controls to pause or disable character animations. Maintain keyboard navigation, visible focus, sufficient contrast, accessible labels and semantic content. Manage focus when switching screens. If JS fails, offer a static reading path with a warning and no effects. Do not present the age gate as actual content protection.

## 11. Operation and documentation

Commands:

```sh
npm ci
npm run setup
npm run dev
npm test
npm run build
npm run build:public
```

Use `npm install` only to initialize or intentionally update dependencies. `setup` is optional, idempotent and non-destructive. `dev` starts the local server at `http://localhost:8080`; `build` generates `_site/` with configured local assets when available. `build:public` forces examples and original placeholders, excluding local overrides and private assets. Both builds replace the same output directory; do not run them simultaneously. Run `npm run build` again to restore personalized output after a public build.

Keep README concise and in English: project name, a short description, the hosted site at https://hypnopyxis.neocities.org/, Node.js/npm requirements, installation, development and build commands. Include a brief optional setup note and links to this specification and AGENTS.md. Keep detailed requirements here rather than expanding README into a full manual.

Maintain AGENTS.md with permanent rules: preserve the stack, separation of responsibilities, centralized configuration, visual states, asset privacy, accessibility and responsive layouts; do not invent information, add dependencies without justification or publish without authorization; verify builds and document relevant changes. Do not alter the user's local files or overwrite existing configuration without permission.

## 12. Acceptance criteria

- A clean checkout installs and builds without GIFs, sound, overrides or credentials.
- Setup creates local examples without overwriting them on subsequent runs.
- Changing text, tags, colors, duration or paths through configuration changes the result without editing templates.
- The initial warning is dark, without audio or intense animation, and confirmation works.
- Normal entry includes the pendulum, color progression, character state changes and profile reveal.
- Reduced entry skips animated GIFs, the pendulum and audio, opening the profile directly.
- Reloading an accepted session replays the introduction only when motion is allowed; anchor navigation never replays it.
- Asset, audio and storage failures do not prevent access.
- Check desktop, tablet and mobile widths (1440, 768 and 375 px), keyboard access and the absence of horizontal overflow.
- Characters remain fully visible without covering text or controls; mobile navigation leaves adequate content space.
- Verify that local assets and secrets are not tracked; public CI builds only with examples.
- Do not deploy or push without authorization.

## 13. Working instructions

Inspect the existing directory first and preserve previous work. Present a brief plan, identify missing resources and implement the requested changes within their scope. Use original placeholders when assets are absent. Run appropriate checks and builds; behavior or configuration changes require `npm test`, `npm run build` and `npm run build:public`. If visual browser verification is unavailable, state that explicitly when relevant. Report changed files, assumptions, checks and material limitations.

The project is named HypnoPyxis; the site examples initially use Spanish and the display name Hypno. The baseline is a golden coin with a multicolor spiral, a four-second transition, a single page, a repository suitable for public sharing and manual publication. Keep these choices easy to revise. Do not assume final audio, personal information or publication rights for third-party assets have been supplied.

## 14. Optional private archive integration

The owner has authorized a separate Django/SQLite archive hosted on PythonAnywhere. The Neocities repository remains a static Eleventy site; section 2's exclusion of a backend applies to this repository. The optional `site.community` widget reads aggregate metrics and authorized profiles from the external `/api/v1/public/` endpoint. It uses vanilla JavaScript, requests no credentials, validates payloads and inserts names/messages as text. It must preserve the entry states, local assets and no-JavaScript reading flow. Requests start when the section becomes visible. An unavailable API shows a short retry message and keeps the profile usable. Avatar URLs must belong to the configured API origin and its public-avatar route; anonymous cards never load a photo. Account creation, tokens, passwords, private notes and uploads stay in the Django application.

Centralize the public API origins and all widget copy in `site.community`. Localhost uses `localBaseUrl`; hosted builds use `baseUrl`. Local overrides merge normally and never contain credentials for the widget. The section has a descriptive heading and status announcements; its controls must remain keyboard-accessible and responsive at 1440, 768 and 375 px. The no-JavaScript fallback is the descriptive copy and portal link. Do not add a second anchor navigation system or publish either repository as part of local integration.

### Archive presentation

Place the three aggregate metrics (people, ongoing encounters and completed encounters) immediately after the visible About section, or first when About is absent. Place comments immediately before Credits, or last when Credits is absent. Both are full categories in the same desktop header/mobile bottom navigation and in the content order. Use a single derived visible-section list so active-section tracking and anchor focus work for both. Keep short labels configurable in site.community; do not rewrite saved local section arrays. Remove the separate comments jump link from the metrics. With nine categories, use a three-column mobile navigation and reserve its measured height and safe area. Render only published nonempty messages, retaining the API's completed-role/interaction ranking and paginated loading. Metrics include all aggregate encounters, including interactions and people who keep their identity private. Use a small heart solely as the owner-requested trust indicator, with an accessible name and description; this is an explicit exception to the decorative-heart restriction. Preserve anonymous identities and avatar consent.

Metrics and comments load independently on visibility and share the first API response. Failures show configurable copy matching the archive tone and a retry action in the affected region; retry must recover after network failure. A later comment-page failure preserves earlier comments and metrics. Empty comment pages keep pagination available. Keep all new copy in `site.community`, preserve local overrides and verify the two regions at 1440, 768 and 375 px.
