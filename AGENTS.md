# react-native-sdk

`@verifner/react-native`: guided document and selfie capture for the VerifNer
verification API. The React Native counterpart of `@verifner/web`.

## Public repository privacy gate

Treat this repository as public. Every pull request title and body, issue,
comment, review, commit message, branch name, changelog, release note,
screenshot, log, fixture, and test output must be safe for anyone on the
internet to read.

- Never publish customer or prospect names, organization names, contact names,
  email addresses, account, session (`ses_…`), verification (`vrf_…`) or key
  identifiers, client tokens or API keys (`vn_test_…`, `vn_live_…`,
  `vn_ct_…`), private support details, private tracker keys, or links to
  private repositories and internal tools.
- Never commit identity data: no photo of a real ID document or a real face,
  no MRZ, name, date of birth or document number read from one, in fixtures,
  tests, screenshots or logs. Use synthetic images or the ICAO specimen.
- Describe reports generically, for example "a physical-device report" or "an
  integrator", and keep anything that identifies the source out of the
  repository.
- Before posting or pushing, review the full text and every attached artifact.
  If any detail might identify a customer, person, account, or private system,
  stop and sanitize it first.
- Public GitHub content is permanent disclosure even when later edited. Treat
  this as a hard pre-publication gate, not a cleanup task.

## Engineering rules

- Read the relevant source and tests before editing.
- Ship the smallest change that fully solves the task.
- The secret key never reaches the app: the SDK only ever holds a session id
  and its client token. Never add an option that takes a secret key.
- The verdict in the app is for display; integrators decide from the webhook
  or `GET /v1/sessions/:id`. Keep the docs saying so.
- Stay in step with `@verifner/web`: the quality thresholds
  (`src/core/quality.ts`), the copy (`src/i18n.ts`, French is the master) and
  the icons (`src/ui/icons.ts`) come from it. A change there usually belongs
  here too, and the reverse.
- Pure logic lives in `src/core/` and `src/api/` with tests in
  `src/__tests__/`; native work goes through the peer dependencies, with two
  exceptions in `android/` and `ios/`: the photo crop (`VerifNerImage`, which
  writes only to the app's private cache) and the NFC chip reader
  (`docs/nfc.md`), which must stay off by default. Never add other native
  code without a discussion first.
- Run `npm run typecheck`, `npm run lint` and `npm test` before opening a pull
  request.
