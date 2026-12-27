// @verifner/react-native: guided document and selfie capture for the
// VerifNer verification API, the React Native counterpart of @verifner/web.
export { VerifNerFlow, type VerifNerFlowProps } from './ui/VerifNerFlow';
export {
  createClient,
  NetworkError,
  PRECHECK_TIMEOUT_MS,
  type Client,
  type ClientOptions,
  type PrecheckOptions,
  type UploadFiles,
  type UploadOptions,
  type VerifyOutcome,
} from './api/client';
export type {
  ApiError,
  Branding,
  ClientSession,
  ImageFile,
  PrecheckIssue,
  Verdict,
  VerificationResult,
} from './api/types';
export type {
  CameraAdapter,
  CameraHandle,
  CameraViewProps,
  Facing,
} from './camera/types';
export {
  prepareUpload,
  probeQuality,
  MAX_EDGE,
  TARGET_BYTES,
} from './camera/process';
export type { DocumentType, NfcPolicy, Step } from './core/flow';
export type {
  Appearance,
  AppearanceColors,
  AppearanceFonts,
} from './core/theme';
export {
  assess,
  sharpness,
  glare,
  brightness,
  toGray,
  Stability,
  QUALITY,
  type FrameQuality,
} from './core/quality';
export {
  GUIDES,
  CROP_MARGIN,
  cropRegion,
  guideRect,
  type Guide,
} from './core/guides';
export { t, type Lang } from './i18n';
export {
  BUILTIN_FACE_MODEL,
  DEFAULT_FACE_MODEL_URL,
  FACE_MODEL_URL,
  faceProblem,
  loadFaceFinder,
  type FaceFinder,
  type FaceProblem,
} from './core/face';
export {
  pickChallenge,
  Burst,
  type Direction,
  type LivenessBurst,
} from './core/liveness';
export type { RemoveFile } from './files';
export {
  COUNTRY_CODES,
  allowedCountries,
  cardOf,
  countryName,
  countryOf,
  searchCountries,
  type Country,
} from './core/countries';
export { DEFAULT_FLAGS_URL } from './ui/Country';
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

export const version = '0.1.0-alpha.1';
