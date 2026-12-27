// What the person sees for an error code and a photo-check issue. Same table
// as @verifner/web: every error says what to do next, and a 422 leaves the
// session usable so the person can retake the photos.
import type { Key } from '../i18n';
import type { PrecheckIssue } from '../api/types';

export interface Failure {
  code: string;
  title: Key;
  text: Key;
  /**
   * What the retry button does; none when the person cannot fix it here.
   * `retake`: back to the document tips; `camera`: the camera again;
   * `send`: upload the same photos again; `page`: the screen they were on;
   * `session`: check the session again.
   */
  retry: 'retake' | 'send' | 'camera' | 'page' | 'session' | null;
}

export function failureFor(code: string): Failure {
  if (
    code === 'unreadable' ||
    code === 'not_an_image' ||
    code === 'extraction_failed'
  )
    return {
      code,
      title: 'errUnreadableTitle',
      text: 'errUnreadable',
      retry: 'retake',
    };
  // insecure_api_url: an http:// apiUrl in a release build, nothing was sent.
  if (
    code.startsWith('session_') ||
    code === 'unauthorized' ||
    code === 'insecure_api_url'
  )
    return { code, title: 'errExpiredTitle', text: 'errExpired', retry: null };
  // Still busy after about 30 s of waiting: the session is open, the photos kept.
  if (code === 'service_busy')
    return {
      code,
      title: 'errUnavailableTitle',
      text: 'errBusy',
      retry: 'send',
    };
  if (
    code === 'insufficient_balance' ||
    code === 'business_verification_required'
  )
    return {
      code,
      title: 'errUnavailableTitle',
      text: 'errUnavailable',
      retry: 'send',
    };
  if (code === 'network')
    return {
      code,
      title: 'errNetworkTitle',
      text: 'errNetwork',
      retry: 'send',
    };
  if (code === 'camera_denied' || code === 'camera_unavailable')
    return {
      code,
      title: 'errCameraTitle',
      text: 'errCamera',
      retry: 'camera',
    };
  if (code === 'capture_failed')
    return {
      code,
      title: 'errFailedTitle',
      text: 'errUnreadable',
      retry: 'camera',
    };
  if (code === 'file_unreadable')
    return { code, title: 'errFileTitle', text: 'errFile', retry: 'page' };
  return { code, title: 'errFailedTitle', text: 'errNetwork', retry: 'send' };
}

/** The message for a photo-check issue; the wrong side reads differently for each side. */
export function precheckMessage(
  issue: PrecheckIssue,
  side: 'front' | 'back'
): Key {
  if (issue === 'wrong_side')
    return side === 'front' ? 'pcWrongFront' : 'pcWrongBack';
  const keys: Record<Exclude<PrecheckIssue, 'wrong_side'>, Key> = {
    not_a_document: 'pcNotDocument',
    cut_off: 'pcCutOff',
    obstructed: 'pcObstructed',
    glare: 'pcGlare',
    illegible: 'pcIllegible',
  };
  return keys[issue];
}
