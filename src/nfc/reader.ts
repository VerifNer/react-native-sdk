// Reads the chip of a passport or of an ID card with a chip over NFC and
// hands back the raw files (EF.SOD, EF.DG1, EF.DG2) for the VerifNer API to
// authenticate. The phone decides nothing: a modified app cannot vouch for a
// document. The paper Nigerien CNI has no chip.
//
// The native reader is only compiled when the app turns it on (see
// docs/nfc.md); without it every call answers "unavailable".
import { NativeEventEmitter, NativeModules } from 'react-native';
import { checkMrzKey, type MrzKey } from './mrzKey';

/** The files as read, each in base64: the `chip` object of the verify route. */
export interface ChipData {
  /** EF.SOD: the signed hashes of every data group. */
  sod: string;
  /** EF.DG1: the chip's copy of the MRZ. */
  dg1: string;
  /** EF.DG2: the encoded portrait (JPEG or JPEG 2000). */
  dg2?: string | undefined;
  /** How the chip was opened, for logs and support. Not reported on iOS. */
  accessProtocol?: 'PACE' | 'BAC' | undefined;
}

/**
 * ready: NFC is there and on. disabled: it is there but off (Android): send
 * the person to the settings. unavailable: no NFC, or the app was built
 * without the reader.
 */
export type NfcAvailability = 'ready' | 'disabled' | 'unavailable';

export type ChipReadStep =
  'waiting' | 'access' | 'sod' | 'dg1' | 'dg2' | 'done';

export interface ChipReadProgress {
  step: ChipReadStep;
  /** 0..1 within the step. */
  fraction: number;
}

/**
 * tagLost: the phone moved, worth another try. accessDenied: the chip refused
 * the MRZ key (a misread or mistyped number or date). notADocumentChip: a
 * bank or transit card. cancelled: the person closed the reading, or the iOS
 * sheet timed out. busy: another reading is in progress.
 */
export type ChipReadErrorCode =
  | 'tagLost'
  | 'accessDenied'
  | 'notADocumentChip'
  | 'cancelled'
  | 'unavailable'
  | 'busy'
  | 'failed';

const CODES: ChipReadErrorCode[] = [
  'tagLost',
  'accessDenied',
  'notADocumentChip',
  'cancelled',
  'unavailable',
  'busy',
  'failed',
];

export class ChipReadError extends Error {
  constructor(
    readonly code: ChipReadErrorCode,
    message: string
  ) {
    super(message);
    this.name = 'ChipReadError';
  }
}

export interface ChipReadOptions {
  /**
   * Also read DG2, the portrait (15–30 KB, a few seconds more), so the
   * selfie is compared with the portrait the issuing state signed. Default true.
   */
  readPortrait?: boolean;
  onProgress?: (progress: ChipReadProgress) => void;
}

interface NativeReader {
  availability(): Promise<string>;
  read(options: {
    documentNumber: string;
    dateOfBirth: string;
    dateOfExpiry: string;
    readPortrait: boolean;
  }): Promise<{
    sod?: string;
    dg1?: string;
    dg2?: string | null;
    accessProtocol?: string | null;
  }>;
  cancel(): Promise<void>;
}

const PROGRESS_EVENT = 'VerifNerNfcProgress';

const native = (): NativeReader | null =>
  (NativeModules.VerifNerNfc as NativeReader | undefined) ?? null;

export async function nfcAvailability(): Promise<NfcAvailability> {
  const reader = native();
  if (!reader) return 'unavailable';
  const v = await reader.availability();
  return v === 'ready' || v === 'disabled' ? v : 'unavailable';
}

/**
 * Waits for the document, opens its chip with `key` (PACE when the chip
 * offers it, else BAC) and reads it. Rejects with a ChipReadError.
 *
 * Android waits silently: show a "hold the phone on the document" screen and
 * call `cancelChipRead()` to stop. iOS shows its own sheet.
 */
export async function readChip(
  key: MrzKey,
  options: ChipReadOptions = {}
): Promise<ChipData> {
  checkMrzKey(key);
  const reader = native();
  if (!reader)
    throw new ChipReadError(
      'unavailable',
      'The NFC reader is not part of this build'
    );
  const { onProgress } = options;
  const subscription = onProgress
    ? new NativeEventEmitter(NativeModules.VerifNerNfc).addListener(
        PROGRESS_EVENT,
        (e: { step?: string; fraction?: number }) =>
          onProgress({
            step: (e.step ?? 'waiting') as ChipReadStep,
            fraction: typeof e.fraction === 'number' ? e.fraction : 0,
          })
      )
    : null;
  try {
    const r = await reader.read({
      documentNumber: key.documentNumber,
      dateOfBirth: key.dateOfBirth,
      dateOfExpiry: key.dateOfExpiry,
      readPortrait: options.readPortrait ?? true,
    });
    if (!r.sod || !r.dg1)
      throw new ChipReadError(
        'failed',
        'The chip did not return EF.SOD and EF.DG1'
      );
    return {
      sod: r.sod,
      dg1: r.dg1,
      ...(r.dg2 ? { dg2: r.dg2 } : {}),
      ...(r.accessProtocol === 'PACE' || r.accessProtocol === 'BAC'
        ? { accessProtocol: r.accessProtocol }
        : {}),
    };
  } catch (e) {
    if (e instanceof ChipReadError) throw e;
    const { code, message } = e as { code?: string; message?: string };
    throw new ChipReadError(
      CODES.includes(code as ChipReadErrorCode)
        ? (code as ChipReadErrorCode)
        : 'failed',
      message ?? String(e)
    );
  } finally {
    subscription?.remove();
  }
}

/** Stops a reading in progress (Android); its `readChip` then rejects with `cancelled`. */
export async function cancelChipRead(): Promise<void> {
  await native()?.cancel();
}
