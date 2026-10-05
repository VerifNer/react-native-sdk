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
