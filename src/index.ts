// @verifner/react-native: guided document and selfie capture for the
// VerifNer verification API, the React Native counterpart of @verifner/web.
//
// Everything exported here is the supported API. The rest of the package
// (quality gates, crop geometry, copy, face detector) is internal and may
// change in any release.

// The flow
export { VerifNerFlow, type VerifNerFlowProps } from './ui/VerifNerFlow';
export type { DocumentType, NfcPolicy, Step } from './core/flow';
export type {
  Appearance,
  AppearanceColors,
  AppearanceFonts,
} from './core/theme';
export type { Lang } from './i18n';
export type { RemoveFile } from './files';

// The API client, for use without the flow
export {
  createClient,
  NetworkError,
  VerifNerApiError,
  type Client,
  type ClientOptions,
  type PrecheckOptions,
  type UploadFiles,
  type UploadOptions,
  type VerifyOutcome,
} from './api/client';
export type { RetryReason } from './core/retry';
export type { LivenessBurst, Direction } from './core/liveness';
export type {
  ApiError,
  Branding,
  ClientSession,
  ImageFile,
  PrecheckIssue,
  Verdict,
  VerificationResult,
  VerifNerErrorCode,
} from './api/types';

// Camera adapters, for a camera library other than vision-camera
export type {
  CameraAdapter,
  CameraHandle,
  CameraViewProps,
  Facing,
} from './camera/types';

// NFC chip reading (docs/nfc.md)
export { checkMrzKey, mrzKeyFromMrz, type MrzKey } from './nfc/mrzKey';
export {
  nfcAvailability,
  readChip,
  cancelChipRead,
  ChipReadError,
  type ChipData,
  type ChipReadErrorCode,
  type ChipReadOptions,
  type ChipReadProgress,
  type ChipReadStep,
  type NfcAvailability,
} from './nfc/reader';

export { version } from './version';
