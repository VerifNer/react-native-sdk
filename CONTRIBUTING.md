# Contributing

Thank you for helping. Please read the [code of conduct](./CODE_OF_CONDUCT.md)
first; it applies to every interaction with the project.

## Protect private information

Treat this repository as public. Do not include customer, prospect,
organization, or contact names; email addresses; account, session,
verification or key identifiers; client tokens or API keys; private support
details; private tracker keys; or links to private repositories and internal
tools in issues, pull requests, comments, commits, screenshots, logs, fixtures,
or release notes. Never attach a photo of a real identity document or a real
face, or data read from one: use a synthetic image or the ICAO specimen.
Describe a report anonymously; if a maintainer needs more, they will ask for
it by e-mail.

Security issues follow [SECURITY.md](./SECURITY.md), never a public issue.

## Development workflow

This is a single TypeScript package, managed with npm:

- The library in `src/`: `core/` (pure logic: quality gates, crop geometry,
  the order of the screens, errors, theme), `api/` (the client-token calls),
  `camera/` (the camera interface and image processing), `ui/` (the screens),
  `adapters/` (camera libraries, one entry point each).
- Tests in `src/__tests__/`.
- The native code, in `android/` and `ios/`: the photo crop (`VerifNerImage`,
  always built) and the optional NFC chip reader, off unless the app turns it
  on ([docs/nfc.md](./docs/nfc.md)).
- An integration example in `example/` (see its README).
- `scripts/`: generators for files checked into `src/`
  (`facefinder.mjs` writes the face cascade module, `country-names.mjs` the
  country names). Each says how to run it at the top.

Only what `src/index.ts` exports is public; everything else may change in any
release. Adding an export is a promise to keep it: discuss it first.

To get started, make sure you have the correct version of [Node.js](https://nodejs.org/) installed. See the [`.nvmrc`](./.nvmrc) file for the version used in this project.

Install the dependencies:

```sh
npm install
```

Make sure your code passes TypeScript:

```sh
npm run typecheck
```

To check for linting errors, run the following:

```sh
npm run lint
```

To fix formatting errors, run the following:

```sh
npm run lint -- --fix
```

Remember to add tests for your change if possible. Run the unit tests by:

```sh
npm test
```

Build the package (`lib/module` and `lib/typescript`) with:

```sh
npm run build
```

To try a change in an app, run the example app and its server with a test
key; see [`example/README.md`](./example/README.md). The example runs the SDK
from `src/`, so a change shows on the next reload. Changes that
touch the camera or image processing must be tried on a physical Android and
iOS device: emulators do not exercise the crop or the quality gate.

### Staying in step with the web SDK

The quality thresholds (`src/core/quality.ts`), the copy (`src/i18n.ts`) and
the icons (`src/ui/icons.ts`) come from `@verifner/web`, so that a photo one
SDK accepts is one the other accepts and the person reads the same words.
French is the master copy. When you change one of them, say in the pull
request whether the web SDK needs the same change.

### Commit messages

A short first line saying what changes, in plain words, then the why when it
is not obvious.

### Publishing to npm

A pushed `v*` tag is the release. To publish a version:

1. Set `version` in `package.json` and in `src/version.ts` (a test checks they
   agree).
2. In `CHANGELOG.md`, rename `## [Unreleased]` to `## [<version>] - <date>`,
   start a new empty `## [Unreleased]`, and update the links at the bottom.
   Write for integrators, anonymously.
3. Merge, then tag the merge commit `v<version>` and push the tag.

`.github/workflows/release.yml` checks that the tag matches `package.json` and
that the changelog has a section for it, creates the GitHub Release from that
section (pre-releases such as `0.1.0-alpha.0` never take the Latest badge),
and publishes to npm through trusted publishing, with provenance:
pre-releases under the `next` dist-tag, the highest stable version under
`latest`. Until a stable version exists, the newest pre-release takes
`latest` instead, so a plain install never stays on an older alpha.

### Scripts

The `package.json` file contains various scripts for common tasks:

- `npm install`: setup project by installing dependencies.
- `npm run typecheck`: type-check files with TypeScript.
- `npm run lint`: lint files with [ESLint](https://eslint.org/) and [Prettier](https://prettier.io/).
- `npm test`: run unit tests with [Jest](https://jestjs.io/).
- `npm run build`: build the package with [react-native-builder-bob](https://github.com/callstack/react-native-builder-bob).

### Sending a pull request

- Keep it small and focused on one change.
- Make sure the type check, lint and tests pass.
- Update the README and `docs/` (both languages) and the `## Unreleased` section of
  `CHANGELOG.md` when the change is visible to integrators.
- Follow the pull request template.
- For a change to the public API or a new native dependency, open an issue
  first.
