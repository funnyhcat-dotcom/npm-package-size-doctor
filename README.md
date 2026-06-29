# npm-package-size-doctor

[![CI](https://github.com/funnyhcat-dotcom/npm-package-size-doctor/actions/workflows/ci.yml/badge.svg)](https://github.com/funnyhcat-dotcom/npm-package-size-doctor/actions/workflows/ci.yml)
[![runtime](https://img.shields.io/badge/runtime-node%2018%2B-brightgreen)](https://nodejs.org/)
[![license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

`npm-package-size-doctor` is a zero-dependency CLI that audits an npm package before publish.

It catches the mistakes that make packages heavy, leaky, or confusing:

- missing `files` allowlist
- oversized publishable files
- huge estimated package size or file count
- accidental `.env`, `.npmrc`, private keys, credentials, or secret-like tokens
- test folders, fixtures, coverage, screenshots, Playwright/Cypress reports
- source maps that may expose private source
- large media/archive files
- broken `main` or `bin` paths
- missing `README`, `LICENSE`, or `engines.node` in strict mode
- placeholder text in README

## Quick start

```bash
npx npm-package-size-doctor . --profile strict --fail-on-warning
```

Or from source:

```bash
npm install
npm run check
node bin/npm-package-size-doctor.js examples/good --profile strict
```

## CLI

```text
npm-package-size-doctor <package-dir> [options]

Options:
  --profile <basic|strict>       Audit profile (default: basic)
  --format <text|json|markdown>  Output format (default: text)
  --fail-on-error                Exit non-zero when errors are found
  --fail-on-warning              Exit non-zero on warnings or errors
```

## Why people use it

Before running `npm publish`, maintainers want confidence that the package only contains what users need. This tool gives a fast local or CI check without installing tarball analyzers or extra dependencies.

## Exit codes

- `0`: audit completed and passed selected failure mode
- `1`: audit completed but failed `--fail-on-error` or `--fail-on-warning`
- `2`: invalid CLI usage or unreadable directory
