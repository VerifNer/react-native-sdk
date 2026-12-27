// The shapes the client-token routes return, as documented in the VerifNer
// API reference (docs.verifner.com, `GET /openapi.json`).

export type Verdict = 'verified' | 'review' | 'rejected';

/** The verdict as the app receives it. Your server decides from the webhook, never from this. */
export interface VerificationResult {
  /** The verification's id (`vrf_…`), to look it up from your server. */
  id: string;
  verdict: Verdict;
  /** The weighted score of the checks, 0 to 1. */
  score: number;
  document_type: 'passport' | 'cni' | 'unknown';
  /** How long the API took, in milliseconds. */
  latency_ms: number;
  /** ISO 8601. */
  created_at: string;
}

/**
 * How the flow looks for an Entreprise application, sent by the API with the
 * session (set in the console, Personnalisation). Mirrors the API's `branding`
 * object. The app's own colours and fonts go in the `appearance` prop.
 */
export interface Branding {
  /** #RRGGBB: buttons, progress, selection, accents. */
  color?: string | undefined;
  radius?: 'pill' | 'soft' | 'square' | undefined;
  theme?: 'light' | 'dark' | undefined;
  /** Image URL or data URL, shown on the welcome screen. */
  logo?: string | null | undefined;
  /** Titles in `color`. */
  title_color?: boolean | undefined;
  show_welcome?: boolean | undefined;
  show_progress?: boolean | undefined;
  /** The "Sécurisé par VerifNer" line. */
  show_secured?: boolean | undefined;
  /** Public name, in the consent line and on the last screen. */
  app_name?: string | undefined;
  privacy_url?: string | undefined;
  texts?:
    | {
        welcome_title?: string | undefined;
        welcome_help?: string | undefined;
        start?: string | undefined;
      }
    | undefined;
}

/** `GET /v1/sessions/:id/client`: what the SDK checks before opening the camera. */
export interface ClientSession {
  id: string;
  mode: 'live' | 'test';
  status: 'pending' | 'completed' | 'expired';
  document_type: 'cni' | 'passport' | null;
  expires_at: string;
  /** The org lets VerifNer keep a pseudonymised copy of the document; the consent line says so. */
  training?: boolean;
  branding?: Branding | null;
}

export interface ApiError {
  code: string;
  message: string;
}

/**
 * The codes `onError` reports. Open-ended: an API error without a code of its
 * own comes as `http_<status>`, and new codes may be added.
 */
export type VerifNerErrorCode =
  | 'unreadable'
  | 'not_an_image'
  | 'extraction_failed'
  | 'session_expired'
  | 'session_completed'
  | 'session_invalid'
  | 'unauthorized'
  | 'insecure_api_url'
  | 'service_busy'
  | 'insufficient_balance'
  | 'business_verification_required'
  | 'network'
  | 'camera_denied'
  | 'camera_unavailable'
  | 'capture_failed'
  | 'file_unreadable'
  // Keeps editor suggestions for the codes above while accepting any string.
  | (string & {});

export type PrecheckIssue =
  | 'not_a_document'
  | 'wrong_side'
  | 'cut_off'
  | 'obstructed'
  | 'glare'
  | 'illegible';

/** A local image file, as a camera or a picker returns it. */
export interface ImageFile {
  uri: string;
  width: number;
  height: number;
  /**
   * Flipped left to right compared with the camera's photos: an adapter sets
   * it on a preview snapshot that copies a mirrored front-camera preview.
   */
  mirrored?: boolean | undefined;
}
