// The order of the screens, kept apart from the UI so it can be tested: the
// same path as @verifner/web (welcome, document, prepare, front, flip + back
// for a CNI, selfie tips + selfie, sending).

export type DocumentType = 'cni' | 'passport';
/** What the person holds: the public `DocumentType` plus the paper CNI, which the API treats as a `cni`. */
export type Doc = DocumentType | 'cni_old';
export type Kind = 'front' | 'back' | 'selfie';

/** Steps reported to `onStep`, the same names as the web SDK. */
export type Step =
  | 'intro'
  | 'document'
  | 'prepare'
  | 'front'
  | 'back'
  | 'chip'
  | 'selfie'
  | 'review'
  | 'uploading'
  | 'result'
  | 'error';

export type ScreenKey =
  | 'welcome'
  | 'document'
  | 'prepare'
  | 'front'
  | 'flip'
  | 'back'
  | 'chip'
  | 'selfiePrep'
  | 'selfie'
  | 'sending';

export interface PathOptions {
  showWelcome: boolean;
  /** The document the session or the options fixed, if any. */
  documentType?: DocumentType | undefined;
  /** The document the person picked. */
  doc: Doc;
  selfie: boolean;
  /** The chip is read over NFC after the document photos. */
  chip?: boolean | undefined;
}

/** The paper CNI has no chip. */
export const hasChip = (doc: Doc) => doc !== 'cni_old';

export function path(o: PathOptions): ScreenKey[] {
  const p: ScreenKey[] = o.showWelcome ? ['welcome'] : [];
  if (o.documentType !== 'passport') p.push('document');
  p.push('prepare', 'front');
  if (o.doc === 'cni') p.push('flip', 'back');
  if (o.chip && hasChip(o.doc)) p.push('chip');
  if (o.selfie) p.push('selfiePrep', 'selfie');
  p.push('sending');
  return p;
}

/** Share of the path done when `key` shows, 0 to 100. */
export function share(o: PathOptions, key: ScreenKey): number {
  const p = path(o);
  const i = Math.max(0, p.indexOf(key));
  return Math.round((i / (p.length - 1)) * 100);
}

/** The screen after the welcome: the document picker, or the passport tips when a passport is asked for. */
export function firstScreen(
  documentType: DocumentType | undefined
): 'document' | 'prepare' {
  return documentType === 'passport' ? 'prepare' : 'document';
}

/**
 * The page shown is the first (no screen over it, nothing to go back to) and
 * the app can take the person back (`onExit`): it shows a close button where
 * later pages have back.
 */
export function exitsFromHere(o: {
  overlay: boolean;
  history: number;
  onExit: boolean;
}): boolean {
  return !o.overlay && o.history === 0 && o.onExit;
}

/** Where a confirmed photo leads. */
export function nextAfter(
  kind: Kind,
  doc: Doc,
  selfie: boolean,
  chip = false
): 'flip' | 'chip' | 'selfiePrep' | 'send' {
  if (kind === 'front' && doc === 'cni') return 'flip';
  if (kind !== 'selfie' && chip && hasChip(doc)) return 'chip';
  if (kind !== 'selfie' && selfie) return 'selfiePrep';
  return 'send';
}

/** Where the chip step leads, read or skipped. */
export function afterChip(selfie: boolean): 'selfiePrep' | 'send' {
  return selfie ? 'selfiePrep' : 'send';
}

// ── NFC ────────────────────────────────────────────────────────────────────

/**
 * off: no chip step. optional: the chip is read when the phone can, and the
 * person may go on without it. required: no way round it; a phone that
 * cannot read a chip cannot finish.
 */
export type NfcPolicy = 'off' | 'optional' | 'required';

/** What the phone said: NFC on, NFC turned off (Android), or no reader. */
export type NfcState = 'ready' | 'disabled' | 'unavailable';

/** `nfc` as the app gives it: `true` is the default policy, `optional`. */
export function nfcPolicy(nfc: boolean | NfcPolicy | undefined): NfcPolicy {
  if (nfc === true) return 'optional';
  if (nfc === false || nfc === undefined) return 'off';
  return nfc;
}

/**
 * Whether the chip step is on the path. A phone known to have no reader
 * skips it, unless the chip is required: then the step says why the
 * verification cannot go on. Before the phone answers (`null`), it is kept.
 */
export function wantsChipStep(
  policy: NfcPolicy,
  state: NfcState | null
): boolean {
  if (policy === 'off') return false;
  return policy === 'required' || state !== 'unavailable';
}

/** The chip step's first screen. */
export function chipEntry(
  policy: NfcPolicy,
  state: NfcState
): 'read' | 'enable' | 'blocked' | 'skip' {
  if (policy === 'off') return 'skip';
  if (state === 'ready') return 'read';
  if (state === 'disabled') return 'enable';
  return policy === 'required' ? 'blocked' : 'skip';
}

/** Failed readings after which going on without the chip is offered first. */
export const CHIP_TRIES = 3;
