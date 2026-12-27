# Contributing

Contributions are always welcome, no matter how large or small!

We want this community to be friendly and respectful to each other. Please follow it in all your interactions with the project. Before contributing, please read the [code of conduct](./CODE_OF_CONDUCT.md).

## Protect private information

Treat this repository as public. Do not include customer, prospect,
organization, or contact names; email addresses; account, session,
verification or key identifiers; client tokens or API keys; private support
details; private tracker keys; or links to private repositories and internal
tools in issues, pull requests, comments, commits, screenshots, logs, fixtures,
or release notes. Never attach a photo of a real identity document or a real
face, or data read from one. Describe a report anonymously and share
identifying context with maintainers only through an approved private channel.

Security issues follow [SECURITY.md](./SECURITY.md), never a public issue.

## Development workflow

This is a single TypeScript package, managed with npm:

- The library in `src/`: `core/` (pure logic: quality gates, crop geometry,
  the order of the screens, errors, theme), `api/` (the client-token calls),
  `camera/` (the camera interface and image processing), `ui/` (the screens),
  `adapters/` (camera libraries, one entry point each).
- Tests in `src/__tests__/`.
- An integration example in `example/` (see its README).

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

### Commit message convention

We follow the [conventional commits specification](https://www.conventionalcommits.org/en) for our commit messages:

- `fix`: bug fixes, e.g. fix the crop on landscape photos.
- `feat`: new features, e.g. add a camera adapter.
- `refactor`: code refactor, e.g. move the gate into a hook.
- `docs`: changes into documentation, e.g. add usage example for the module.
- `test`: adding or updating tests, e.g. cover the retry schedule.
- `chore`: tooling changes, e.g. change CI config.

### Publishing to npm

A pushed `v*` tag is the release. To publish a version:

1. Set `version` in `package.json`.
2. Write `release-notes/<version>.md` (or a `## <version>` section in
   `CHANGELOG.md`), describing the change for integrators, anonymously.
3. Merge, then tag the merge commit `v<version>` and push the tag.

`.github/workflows/release.yml` checks that the tag matches `package.json` and
that release notes exist, creates the GitHub Release (pre-releases such as
`0.1.0-alpha.0` never take the Latest badge), and publishes to npm through
trusted publishing once it is enabled: pre-releases under the `next`
dist-tag, the highest stable version under `latest`. Until a stable version
exists, the newest pre-release also takes `latest`, so a plain install never
stays on an older alpha.

### Scripts

The `package.json` file contains various scripts for common tasks:

- `npm install`: setup project by installing dependencies.
- `npm run typecheck`: type-check files with TypeScript.
- `npm run lint`: lint files with [ESLint](https://eslint.org/) and [Prettier](https://prettier.io/).
- `npm test`: run unit tests with [Jest](https://jestjs.io/).
- `npm run build`: build the package with [react-native-builder-bob](https://github.com/callstack/react-native-builder-bob).

### Sending a pull request

> **Working on your first pull request?** You can learn how from this _free_ series: [How to Contribute to an Open Source Project on GitHub](https://app.egghead.io/playlists/how-to-contribute-to-an-open-source-project-on-github).

When you're sending a pull request:

- Prefer small pull requests focused on one change.
- Verify that linters and tests are passing.
- Review the documentation to make sure it looks good.
- Follow the pull request template when opening a pull request.
- For pull requests that change the API or implementation, discuss with maintainers first by opening an issue.
