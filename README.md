# HypnoPyxis

A customizable, single-page roleplay profile built with Eleventy, Nunjucks, CSS and vanilla JavaScript for Neocities.

**Website:** [hypnopyxis.neocities.org](https://hypnopyxis.neocities.org/)

> **Note:** The site is primarily designed for Spanish-language use. Codex is the main development assistant for implementing features, fixing bugs and maintaining the project.

## Requirements

- Node.js 26.14.0 (`.nvmrc`) and npm 11.21.3.

## Development

```sh
npm ci
npm run dev
```

Open [localhost:8080](http://localhost:8080).

Optional: run `npm run setup` to create `config/*.local.json` files for customization. Existing files are preserved; without local overrides, the site uses `config/*.example.json`.

## Build

```sh
npm run build
```

Generates the site in `_site/`, including configured local assets when available.

```sh
npm run build:public
```

Generates the same output using only example configuration and public placeholders, excluding local overrides and private assets. Each build replaces `_site/`.

Run `npm test` to check the project. See [HYPNO_PROJECT.md](HYPNO_PROJECT.md) for the specification and [AGENTS.md](AGENTS.md) for contributor rules.

Sound is hidden and excluded from builds by default for Neocities free accounts. Set `soundAvailable` to `true` in an effects override only on hosting that accepts audio; playback remains opt-in.

## Optional Neocities deployment

After successful public checks, the workflow can build with JSON from GitHub Secrets and authorized images from a private Cloudflare R2 bucket. It uses an isolated temporary workspace, uploads only changed site files, verifies their remote hashes and retains unrelated files. No build artifacts are uploaded to GitHub.

Start with the manual workflow's **dry_run** option. Automatic deployment after merges to protected `main` requires `NEOCITIES_DEPLOY_ENABLED=true`. See [deployment setup and testing](docs/deployment.md) for all Secret names, R2 paths and activation steps. `npm run deploy:check` validates the personalized pipeline without publishing; `npm run deploy` publishes with the same environment settings. Neither command changes your local configuration, private assets or `_site/`.

Commit messages use English and Conventional Commits; see [CONTRIBUTING.md](CONTRIBUTING.md).
