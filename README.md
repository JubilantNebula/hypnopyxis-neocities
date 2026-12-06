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

Commit messages use English and Conventional Commits; see [CONTRIBUTING.md](CONTRIBUTING.md).
