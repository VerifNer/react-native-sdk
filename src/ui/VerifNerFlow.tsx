// <VerifNerFlow>: the capture flow an app drops into a screen. The app never
// holds a secret: its server opened a session with the secret key and passed
// the app `{ id, client_token }`; everything here uploads with that alone.
//
//   <VerifNerFlow sessionId={id} clientToken={token} apiUrl="https://api.verifner.com"
//     camera={visionCamera} onComplete={(r) => …} onExit={() => navigation.goBack()} />
//
// The screens follow @verifner/web: welcome, document, how
// to prepare it, the camera, a check of each photo, the selfie, then sending.
// Every screen says what to do in one sentence, and every error says what to
// do next.
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  BackHandler,
  Image,
  Linking,
  Pressable,
  StyleSheet,
  useColorScheme,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { createClient, NetworkError, VerifNerApiError } from '../api/client';
import type {
  Branding,
  ImageFile,
  PrecheckIssue,
  VerificationResult,
  VerifNerErrorCode,
} from '../api/types';
import type { CameraAdapter } from '../camera/types';
import { precheckCopy, prepareUpload } from '../camera/process';
import {
  afterChip,
  exitsFromHere,
  firstScreen,
  nextAfter,
  nfcPolicy,
  share as shareOf,
  wantsChipStep,
  type Doc,
  type DocumentType,
  type Kind,
  type NfcPolicy,
  type NfcState,
  type ScreenKey,
  type Step,
} from '../core/flow';
import {
  allowedCountries,
  cardOf,
  countryName,
  countryOf,
  hasPaperCard,
  type CardKind,
} from '../core/countries';
import { BUILTIN_FACE_MODEL } from '../core/face';
import type { LivenessBurst } from '../core/liveness';
import { failureFor, precheckMessage, type Failure } from '../core/outcome';
import { liveDiscarder, Scratch, type RemoveFile } from '../files';
import {
  embeddedFonts,
  palette as makePalette,
  resolveFonts,
  type Appearance,
  type AppearanceFonts,
} from '../core/theme';
import { t, type Key, type Lang } from '../i18n';
import { nfcAvailability, type ChipData } from '../nfc/reader';
import { CameraScreen } from './CameraScreen';
import { CountryPicker, DEFAULT_FLAGS_URL, Flag } from './Country';
import { ChipStep } from './ChipStep';
import {
  FLIP_ILLUSTRATION,
  I,
  SELFIE_ILLUSTRATION,
  documentIllustration,
} from './icons';
import {
  Button,
  Disc,
  FlowContext,
  Illustration,
  Label,
  Logo,
  Page,
  Privacy,
  s,
  Spinner,
  Tips,
  Txt,
  useFlow,
} from './kit';
import { Svg } from './Svg';

export interface VerifNerFlowProps {
  /**
   * The session your server opened (`POST /v1/sessions`), `ses_…`. The flow
   * reads it once: for another session, mount a new flow, e.g. with
   * `key={sessionId}`.
   */
  sessionId: string;
  /** The session's client token (`vn_ct_…`), never your secret key. */
  clientToken: string;
  /** Origin of the VerifNer API, e.g. https://api.verifner.com */
  apiUrl: string;
  /** The camera library, e.g. `visionCamera` from `@verifner/react-native/vision-camera`. */
  camera: CameraAdapter;
  /**
   * The language shown first. The person can switch between French and
   * English in the flow; a new value from the app switches it too.
   * @defaultValue `'fr'`
   */
  lang?: Lang;
  /** Skip the document picker. */
  documentType?: DocumentType;
  /**
   * Ask for a selfie, compared with the document's portrait.
   * @defaultValue `true`
   */
  selfie?: boolean;
  /**
   * `'auto'` follows the phone's setting.
   * @defaultValue `'auto'`
   */
  theme?: 'light' | 'dark' | 'auto';
  /**
   * A font family registered in the app. Shorthand for
   * `appearance.fonts.regular`. Without either, the flow uses Figtree when the
   * app embeds it (the Expo plugin does), else the system font.
   */
  fontFamily?: string;
  /**
   * The flow in the app's colours and fonts: `colors` (and `darkColors` for
   * the dark theme) and `fonts` by weight, or `'figtree'`. Free on every
   * plan. The logo, texts and button shape come from the console's branding
   * (Entreprise).
   */
  appearance?: Appearance;
  /** Show the person the verdict at the end, without its reasons. Default false: they see "verification sent" and your server decides what comes next. */
  showVerdict?: boolean;
  /** Documents take themselves once the view is sharp and steady. Default false: the person taps the shutter, which lights up when the view is right. */
  autoCapture?: boolean;
  /** Check each document photo with VerifNer's vision model and say what to fix before confirming. Advice only. Default true. */
  precheck?: boolean;
  /**
   * After the selfie, ask the person to turn their head left and right in a
   * random order and send the small frames taken meanwhile, so the API adds
   * its liveness check (a printed photo or a screen cannot follow). About six
   * seconds. Default true; needs the selfie and a camera adapter with
   * `takeSnapshot`.
   */
  liveness?: boolean;
  /**
   * The selfie's face detector: the camera asks for one face, near enough and
   * centred in the oval. Default `'builtin'`, the cascade in the package (no
   * download); a URL loads another one (given up after 10 s, tried again on
   * the next selfie); `false` keeps only the sharpness and light checks. A
   * cascade that cannot load just drops the face checks.
   */
  faceModel?: string | false;
  /**
   * The issuing country picked at first, alpha-3 (`'SEN'`) or alpha-2.
   * Default Niger when offered, else the first of `countries`.
   */
  country?: string;
  /**
   * The countries the person may choose from, alpha-3 or alpha-2. Default
   * every country. A passport is offered for each; an identity card only
   * where VerifNer reads it. With one country the picker is not shown.
   */
  countries?: string[];
  /** Base URL of the round flags (`<url>/sn.svg`), or false for the country code instead. */
  flags?: string | false;
  /**
   * After the document photos, read the document's chip over NFC and send it
   * with them. Needs the app built with the NFC reader (docs/nfc.md).
   *
   * - `'optional'` (or `true`): the step shows when the phone has a reader;
   *   NFC turned off gets a screen to turn it on; the person can always go
   *   on without the chip.
   * - `'required'`: no way round it. A phone without a reader stops at a
   *   screen saying so (with a close button when `onExit` is given).
   *
   * Default `'off'` (or `false`).
   */
  nfc?: boolean | NfcPolicy;
  /**
   * @deprecated Use `appearance`. Only its `color` (the accent) and `theme`
   * still apply; the logo, texts and button shape come from the console's
   * branding, sent with the session.
   */
  branding?: Pick<Branding, 'color' | 'theme'>;
  /**
   * Offer photos from the gallery for the document (never the selfie), e.g.
   * with react-native-image-picker. Resolve null when the person cancels.
   */
  pickImage?: () => Promise<ImageFile | null>;
  /**
   * Deletes a local file. The flow writes photos of the document and the face
   * to the app's cache (camera shots, the quality gate's snapshots, the
   * uploads) and, with this, deletes each one as soon as it is done with it:
   * strongly recommended. One line with your file library, e.g.
   * `(uri) => RNFS.unlink(uri.replace('file://', ''))`. Never called on a
   * picture from `pickImage`, only on the copies the flow made of it.
   */
  removeFile?: RemoveFile;
  /**
   * The photos are in. `result` is null in one case: a try failed on the
   * network, and the next found the session already completed, so the first
   * went through but its answer was lost. Your server has the verdict either
   * way (webhook, `GET /v1/sessions/:id`).
   */
  onComplete?: (result: VerificationResult | null) => void;
  /**
   * An error screen was shown: `code` says why (see the error table in
   * docs/reference.md), `message` is what the person read. The flow stays mounted and
   * offers what can be done next.
   */
  onError?: (error: { code: VerifNerErrorCode; message: string }) => void;
  /** Fires on each step change, for analytics. */
  onStep?: (step: Step) => void;
  /** Leave the flow: shows a close button on the first screen, the last screen and errors, and handles Android's back on the first screen. */
  onExit?: () => void;
  /** The flow fills its parent (`flex: 1`); this adds to that. */
  style?: StyleProp<ViewStyle>;
}

type PageScreen =
  | 'welcome'
  | 'document'
  | 'country'
  | 'prepare'
  | 'flip'
  | 'chip'
  | 'selfiePrep';
type Overlay =
  | { name: 'camera'; kind: Kind }
  | { name: 'review'; kind: Kind; image: ImageFile }
  | { name: 'processing' }
  | { name: 'sending' }
  | { name: 'result'; result: VerificationResult | null }
  | { name: 'error'; failure: Failure };

export function VerifNerFlow(props: VerifNerFlowProps) {
  const {
    sessionId,
    clientToken,
    apiUrl,
    camera,
    documentType,
    selfie = true,
    theme = props.branding?.theme ?? 'auto',
    showVerdict = false,
    autoCapture = false,
    precheck = true,
    liveness = true,
    faceModel = BUILTIN_FACE_MODEL,
    flags = DEFAULT_FLAGS_URL,
    nfc = false,
    pickImage,
  } = props;
  const client = useMemo(
    () => createClient({ apiUrl, sessionId, clientToken }),
    [apiUrl, sessionId, clientToken]
  );
  const systemDark = useColorScheme() === 'dark';

  const [lang, setLang] = useState<Lang>(props.lang ?? 'fr');
  useEffect(() => {
    if (props.lang) setLang(props.lang);
  }, [props.lang]);
  // The console's branding, sent with the session (Entreprise).
  const [brand, setBrand] = useState<Branding | null>(null);
  const [mode, setMode] = useState<'live' | 'test' | null>(null);
  const [training, setTraining] = useState(false);
  const countries = useMemo(
    () => allowedCountries(props.countries, documentType === 'cni'),
    // A new array from the parent on every render must not reset the choice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [(props.countries ?? []).join(','), documentType]
  );
  /** The issuing country, alpha-3: it decides which documents are offered. */
  const [country, setCountry] = useState<string>(() => {
    const asked = countryOf(props.country)?.code;
    return asked && countries.includes(asked)
      ? asked
      : countries.includes('NER')
        ? 'NER'
        : countries[0]!;
  });
  /** What the picker offers for a country, in the order shown. */
  const docsFor = useCallback(
    (code: string): Doc[] => {
      const card = cardOf(code);
      const list: Doc[] = [];
      if (card && documentType !== 'passport') list.push('cni');
      if (card && hasPaperCard(code) && documentType !== 'passport')
        list.push('cni_old');
      if (documentType !== 'cni') list.push('passport');
      return list;
    },
    [documentType]
  );
  const [doc, setDoc] = useState<Doc>(() => {
    const offered = docsFor(country);
    const want = documentType ?? 'cni';
    return offered.includes(want) ? want : (offered[0] ?? 'passport');
  });
  const [page, setPage] = useState<PageScreen>('welcome');
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const history = useRef<PageScreen[]>([]);
  const shots = useRef<Partial<Record<Kind, ImageFile>>>({});
  // Read at deletion time: an inline `removeFile` is a new function on every
  // render, and rebuilding the scratch on it deleted the photos before they
  // were sent.
  const removeFile = useRef(props.removeFile);
  removeFile.current = props.removeFile;
  const discard = useMemo(() => liveDiscarder(() => removeFile.current), []);
  useEffect(() => {
    if (__DEV__ && !props.removeFile)
      console.warn(
        '[VerifNer] No removeFile prop: photos of the document and the face stay in the app cache. See the removeFile prop in the README.'
      );
    // Once, at mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /** The photos waiting to be sent, deleted once sent or abandoned. */
  const scratch = useMemo(() => new Scratch(discard), [discard]);
  useEffect(() => () => scratch.clear(), [scratch]);
  /** Forget the photos taken so far, and their files. */
  const dropShots = useCallback(() => {
    for (const f of Object.values(shots.current)) scratch.drop(f?.uri);
    shots.current = {};
    burst.current = {};
  }, [scratch]);
  const chip = useRef<ChipData | null>(null);
  /** The liveness frames of the selfie under review, then of the one confirmed. */
  const burst = useRef<{
    review?: LivenessBurst | undefined;
    kept?: LivenessBurst | undefined;
  }>({});
  // The chip step: on the path unless the phone has no reader and the chip
  // is only optional. The step itself checks again and handles NFC off.
  const policy = nfcPolicy(nfc);
  const [nfcState, setNfcState] = useState<NfcState | null>(null);
  useEffect(() => {
    if (policy === 'off') return;
    let on = true;
    nfcAvailability()
      .then((a) => on && setNfcState(a))
      .catch(() => on && setNfcState('unavailable'));
    return () => {
      on = false;
    };
  }, [policy]);
  const chipReady = wantsChipStep(policy, nfcState);
  const alive = useRef(true);
  /** The upload in progress, stopped if the flow goes away. */
  const upload = useRef<AbortController | null>(null);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      upload.current?.abort();
    };
  }, []);

  // The latest callbacks, without making every handler depend on them.
  const cb = useRef(props);
  cb.current = props;

  // The deprecated `branding` prop's colour, under the app's own appearance.
  const legacyAccent = props.branding?.color;
  const appearanceKey = JSON.stringify(props.appearance ?? null);
  const appearance = useMemo<Appearance | null>(() => {
    const a: Appearance | null = props.appearance ?? null;
    if (!legacyAccent) return a;
    return {
      ...a,
      colors: { accent: legacyAccent, ...a?.colors },
      darkColors: a?.darkColors
        ? { accent: legacyAccent, ...a.darkColors }
        : undefined,
    };
    // The key stands for the object, which may be rebuilt on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appearanceKey, legacyAccent]);
  // Read once: the fonts built into the app do not change while it runs.
  const embedded = useMemo(() => embeddedFonts(), []);
  const fonts = useMemo<AppearanceFonts | undefined>(
    () => resolveFonts(appearance?.fonts, props.fontFamily, embedded),
    [appearance, props.fontFamily, embedded]
  );

  const pal = useMemo(
    () => makePalette(theme, systemDark, brand, appearance),
    [theme, systemDark, brand, appearance]
  );
  const T = useCallback((k: Key) => t(lang, k), [lang]);
  const pathOpts = {
    showWelcome: brand?.show_welcome !== false,
    documentType,
    doc,
    selfie,
    chip: chipReady,
  };
  const share = (k: ScreenKey) => shareOf(pathOpts, k);

  // ── Navigation ──────────────────────────────────────────────────────────
  // The page on screen, readable synchronously (updaters must stay pure).
  const pageRef = useRef(page);
  pageRef.current = page;
  const show = useCallback((next: PageScreen, remember = true) => {
    if (remember) history.current.push(pageRef.current);
    setPage(next);
    setOverlay(null);
  }, []);

  const goBack = useCallback(() => {
    const prev = history.current.pop();
    if (prev) {
      setPage(prev);
      setOverlay(null);
      return true;
    }
    return false;
  }, []);

  const fail = useCallback(
    (f: Failure) => {
      setOverlay({ name: 'error', failure: f });
      cb.current.onError?.({ code: f.code, message: T(f.text) });
    },
    [T]
  );
  // Read by the session check, which must not run again on a language switch.
  const failLatest = useRef(fail);
  failLatest.current = fail;

  // ── The session check ─────────────────────────────────────────────────
  const preflight = useCallback(async () => {
    try {
      const sess = await client.session();
      if (!alive.current) return;
      setMode(sess.mode);
      setTraining(sess.training === true);
      if (sess.branding) {
        setBrand(sess.branding);
        if (sess.branding.show_welcome === false)
          setPage((cur) =>
            cur === 'welcome' ? firstScreen(documentType) : cur
          );
      }
      if (sess.status !== 'pending')
        failLatest.current(failureFor(`session_${sess.status}`));
    } catch (e) {
      if (!alive.current) return;
      if (e instanceof NetworkError)
        failLatest.current({ ...failureFor('network'), retry: 'session' });
      else
        failLatest.current(
          failureFor(
            e instanceof VerifNerApiError &&
              (e.code.startsWith('session_') || e.code === 'insecure_api_url')
              ? e.code
              : 'session_invalid'
          )
        );
    }
  }, [client, documentType]);

  useEffect(() => {
    void preflight();
  }, [preflight]);

  // ── Steps reported to the app ─────────────────────────────────────────
  const step: Step = overlay
    ? overlay.name === 'camera'
      ? overlay.kind
      : overlay.name === 'review' || overlay.name === 'processing'
        ? 'review'
        : overlay.name === 'sending'
          ? 'uploading'
          : overlay.name
    : page === 'welcome'
      ? 'intro'
      : page === 'document' || page === 'country'
        ? 'document'
        : page === 'chip'
          ? 'chip'
          : 'prepare';
  useEffect(() => {
    cb.current.onStep?.(step);
  }, [step]);

  // ── Camera, gallery, review ───────────────────────────────────────────
  /** The photo being taken, for a retry from an error screen. */
  const lastKind = useRef<Kind>('front');
  const openCamera = useCallback(
    async (kind: Kind) => {
      lastKind.current = kind;
      const ok = await camera.requestPermission().catch(() => false);
      if (!alive.current) return;
      if (!ok) return fail(failureFor('camera_denied'));
      setOverlay({ name: 'camera', kind });
    },
    [camera, fail]
  );

  const fromGallery = useCallback(
    async (kind: Kind) => {
      if (!pickImage || kind === 'selfie') return;
      lastKind.current = kind;
      let picked: ImageFile | null;
      try {
        picked = await pickImage();
      } catch {
        picked = null;
      }
      if (!picked || !alive.current) return;
      setOverlay({ name: 'processing' });
      try {
        const image = await prepareUpload(picked, undefined, { discard });
        scratch.keep(image.uri);
        if (alive.current) setOverlay({ name: 'review', kind, image });
        else scratch.drop(image.uri);
      } catch {
        if (alive.current) fail(failureFor('file_unreadable'));
      }
    },
    [pickImage, fail, discard, scratch]
  );

  // ── The photo check ───────────────────────────────────────────────────
  // Advice only. It gets a lighter copy (the API gives the model 1024 px anyway),
  // and once one check has timed out the link is known to be slow: the next
  // ones are skipped rather than slow down the upload that matters.
  const slowLink = useRef(false);
  const checkPhoto = useCallback(
    async (
      image: ImageFile,
      side: 'front' | 'back'
    ): Promise<PrecheckIssue | 'ok' | null> => {
      if (slowLink.current) return null;
      const copy = await precheckCopy(image);
      try {
        return await client.precheck(copy ?? image, doc, side, {
          onTimeout: () => {
            slowLink.current = true;
          },
        });
      } finally {
        if (copy) discard(copy.uri);
      }
    },
    [client, doc, discard]
  );

  // ── Sending ───────────────────────────────────────────────────────────
  const [progress, setProgress] = useState(0);
  const [retrying, setRetrying] = useState<'busy' | 'network' | null>(null);
  const send = useCallback(async () => {
    // A double tap, or Retry while a send is on its way, starts nothing more.
    if (upload.current) return;
    const ctl = new AbortController();
    upload.current = ctl;
    history.current = [];
    setProgress(0);
    setRetrying(null);
    setOverlay({ name: 'sending' });
    const { front, back, selfie: face } = shots.current;
    if (!front) {
      upload.current = null;
      return fail(failureFor('unreadable'));
    }
    try {
      const out = await client.verify(
        {
          front,
          back,
          selfie: face,
          chip: chip.current ?? undefined,
          liveness: face ? burst.current.kept : undefined,
        },
        {
          onProgress: (f) => {
            if (!alive.current) return;
            setProgress(f);
            if (f >= 1) setRetrying(null);
          },
          onRetry: (_, reason) => alive.current && setRetrying(reason),
          signal: ctl.signal,
        }
      );
      if (!alive.current) return;
      if (out.ok) {
        dropShots();
        setOverlay({ name: 'result', result: out.result });
        cb.current.onComplete?.(out.result);
        return;
      }
      const f = failureFor(out.error.code);
      // Photos that can no longer be sent go now; a retake replaces them anyway.
      if (f.retry !== 'send') dropShots();
      fail(f);
    } catch {
      if (alive.current && !ctl.signal.aborted) fail(failureFor('network'));
    } finally {
      if (upload.current === ctl) upload.current = null;
    }
  }, [client, fail, dropShots]);

  const confirm = useCallback(
    (kind: Kind, image: ImageFile) => {
      const old = shots.current[kind];
      if (old && old.uri !== image.uri) scratch.drop(old.uri);
      shots.current[kind] = image;
      if (kind === 'selfie') burst.current.kept = burst.current.review;
      const n = nextAfter(kind, doc, selfie, chipReady);
      if (n === 'send') void send();
      else show(n);
    },
    [doc, selfie, chipReady, send, show, scratch]
  );

  /** The chip step is over, with a chip or without. */
  const leaveChip = useCallback(
    (read: ChipData | null) => {
      chip.current = read;
      if (afterChip(selfie) === 'send') void send();
      else show('selfiePrep');
    },
    [selfie, send, show]
  );

  const retry = useCallback(
    (f: Failure) => {
      switch (f.retry) {
        case 'retake':
          dropShots();
          chip.current = null;
          history.current = [];
          return show('prepare', false);
        case 'camera':
          return void openCamera(lastKind.current);
        case 'send':
          return void send();
        case 'page':
          return setOverlay(null);
        case 'session':
          setOverlay(null);
          return void preflight();
      }
    },
    [openCamera, preflight, send, show, dropShots]
  );

  // ── Android back ──────────────────────────────────────────────────────
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (overlay) {
        if (overlay.name === 'camera' || overlay.name === 'review') {
          if (overlay.name === 'review') scratch.drop(overlay.image.uri);
          setOverlay(null);
          return true;
        }
        if (overlay.name === 'sending' || overlay.name === 'processing')
          return true;
        if (cb.current.onExit) cb.current.onExit();
        return true;
      }
      if (goBack()) return true;
      if (cb.current.onExit) {
        cb.current.onExit();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [overlay, goBack, scratch]);

  // ── Render ────────────────────────────────────────────────────────────
  // The first page offers a close button where later pages have back.
  const exitHere = exitsFromHere({
    overlay: overlay !== null,
    history: history.current.length,
    onExit: !!props.onExit,
  });
  const exit = useCallback(() => cb.current.onExit?.(), []);
  const ctx = useMemo(
    () => ({
      palette: pal,
      lang,
      fonts,
      showSecured: brand?.show_secured !== false,
      showProgress: brand?.show_progress !== false,
      branded: !!brand,
      discard,
      exit: exitHere ? exit : undefined,
    }),
    [pal, lang, fonts, brand, discard, exitHere, exit]
  );
  const back = history.current.length > 0 ? () => void goBack() : undefined;
  const closeButton = props.onExit ? (
    <Button label={T('close')} onPress={props.onExit} primary={false} />
  ) : null;

  let body: ReactNode;
  if (overlay?.name === 'camera') {
    body = (
      <CameraScreen
        camera={camera}
        kind={overlay.kind}
        doc={overlay.kind === 'back' ? 'cni' : doc}
        autoCapture={autoCapture}
        liveness={liveness && overlay.kind === 'selfie'}
        faceModel={faceModel}
        onGallery={
          pickImage && overlay.kind !== 'selfie'
            ? () => void fromGallery(overlay.kind)
            : undefined
        }
        onBack={() => setOverlay(null)}
        onCaptured={(image, frames) => {
          scratch.keep(image.uri);
          if (overlay.kind === 'selfie') burst.current.review = frames;
          setOverlay({ name: 'review', kind: overlay.kind, image });
        }}
        onError={(code) => fail(failureFor(code))}
      />
    );
  } else if (overlay?.name === 'review') {
    body = (
      <Review
        key={overlay.image.uri}
        kind={overlay.kind}
        image={overlay.image}
        moved={overlay.kind === 'selfie' && !!burst.current.review}
        share={share(overlay.kind === 'selfie' ? 'selfie' : overlay.kind)}
        precheck={
          precheck && overlay.kind !== 'selfie'
            ? (side) => checkPhoto(overlay.image, side)
            : null
        }
        onRetake={() => {
          scratch.drop(overlay.image.uri);
          if (overlay.kind === 'selfie') burst.current.review = undefined;
          void openCamera(overlay.kind);
        }}
        onConfirm={() => confirm(overlay.kind, overlay.image)}
      />
    );
  } else if (overlay?.name === 'processing') {
    body = (
      <Page share={share('front')} middle>
        <Spinner />
      </Page>
    );
  } else if (overlay?.name === 'sending') {
    body = <Sending progress={progress} retrying={retrying} />;
  } else if (overlay?.name === 'result') {
    body = (
      <Result
        result={overlay.result}
        showVerdict={showVerdict}
        appName={brand?.app_name}
        foot={closeButton}
      />
    );
  } else if (overlay?.name === 'error') {
    const f = overlay.failure;
    body = (
      <Page
        share={0}
        hideBar
        middle
        foot={
          <>
            {f.retry ? (
              <Button
                label={T('retry')}
                icon={I.retry}
                onPress={() => retry(f)}
              />
            ) : null}
            {f.code === 'camera_denied' ? (
              <Button
                label={T('openSettings')}
                primary={false}
                onPress={() => void Linking.openSettings()}
              />
            ) : null}
            {closeButton}
          </>
        }
      >
        <Disc xml={f.retry ? I.retry : I.alert} tone="bad" />
        <Txt
          style={[s.title, { color: pal.titleColor, textAlign: 'center' }]}
          accessibilityRole="header"
        >
          {T(f.title)}
        </Txt>
        <Txt style={[s.help, { color: pal.mid, textAlign: 'center' }]}>
          {T(f.text)}
        </Txt>
      </Page>
    );
  } else if (page === 'welcome') {
    body = (
      <Welcome
        mode={mode}
        training={training}
        brand={brand}
        selfie={selfie}
        onLang={() => setLang((l) => (l === 'fr' ? 'en' : 'fr'))}
        onStart={() => show(firstScreen(documentType))}
      />
    );
  } else if (page === 'document') {
    body = (
      <ChooseDocument
        share={share('document')}
        onBack={back}
        doc={doc}
        docs={docsFor(country)}
        country={country}
        flags={flags}
        onCountry={countries.length > 1 ? () => show('country') : undefined}
        passportOnly={!cardOf(country) && documentType !== 'passport'}
        training={training}
        onPick={setDoc}
        onContinue={() => show('prepare')}
      />
    );
  } else if (page === 'country') {
    body = (
      <CountryPicker
        share={share('document')}
        onBack={back}
        countries={countries}
        current={country}
        flags={flags}
        onPick={(code) => {
          setCountry(code);
          // Keep the chosen document if the country offers it, else take its first.
          const offered = docsFor(code);
          if (!offered.includes(doc)) setDoc(offered[0] ?? 'passport');
          void goBack();
        }}
      />
    );
  } else if (page === 'prepare') {
    body = (
      <Prepare
        share={share('prepare')}
        onBack={back}
        doc={doc}
        country={documentType === 'passport' ? null : country}
        flags={flags}
        onShoot={() => void openCamera('front')}
        onUpload={pickImage ? () => void fromGallery('front') : undefined}
      />
    );
  } else if (page === 'chip') {
    body = (
      <ChipStep
        share={share('chip')}
        onBack={back}
        // The MRZ is on the passport's data page, and on the back of a card.
        photo={shots.current.back ?? shots.current.front}
        doc={doc}
        policy={policy === 'required' ? 'required' : 'optional'}
        findKey={(photo) => client.mrzKey(photo)}
        onDone={(read) => leaveChip(read)}
        onSkip={() => leaveChip(null)}
        onExit={props.onExit}
      />
    );
  } else if (page === 'flip') {
    body = (
      <Page
        share={share('flip')}
        onBack={back}
        title={T('flipTitle')}
        help={T('flipHelp')}
        foot={
          <Button
            label={T('shootBack')}
            icon={I.camera}
            onPress={() => void openCamera('back')}
          />
        }
      >
        <Illustration xml={FLIP_ILLUSTRATION} />
        <Illustration xml={documentIllustration('back')} />
        {pickImage ? (
          <UploadTile onPress={() => void fromGallery('back')} />
        ) : null}
      </Page>
    );
  } else {
    body = (
      <Page
        share={share('selfiePrep')}
        onBack={back}
        title={T('selfieTitle')}
        help={T('selfieHelp')}
        foot={
          <>
            <Privacy training={training} />
            <Button
              label={T('takeSelfie')}
              icon={I.camera}
              onPress={() => void openCamera('selfie')}
            />
          </>
        }
      >
        <Illustration xml={SELFIE_ILLUSTRATION} />
        <Tips
          items={[
            [I.sun, 'tipFaceLight'],
            [I.glasses, 'tipNoGlasses'],
            [I.user, 'tipAlone'],
            [I.eye, 'tipLook'],
          ]}
        />
      </Page>
    );
  }

  return (
    <FlowContext.Provider value={ctx}>
      <View
        style={[
          {
            flex: 1,
            backgroundColor: overlay?.name === 'camera' ? '#070506' : pal.bg,
          },
          props.style,
        ]}
      >
        {body}
      </View>
    </FlowContext.Provider>
  );
}

// ── 1. Welcome ────────────────────────────────────────────────────────────
function Welcome({
  mode,
  training,
  brand,
  selfie,
  onLang,
  onStart,
}: {
  mode: 'live' | 'test' | null;
  training: boolean;
  brand: Branding | null;
  selfie: boolean;
  onLang: () => void;
  onStart: () => void;
}) {
  const { palette, T, lang } = useFlow();
  const tx = brand?.texts;
  const end = (
    <>
      {mode === 'test' ? (
        <View style={[w.chip, { backgroundColor: palette.warnTint }]}>
          <Txt style={[w.chipText, { color: palette.warn }]}>
            {T('testMode').toUpperCase()}
          </Txt>
        </View>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={lang === 'fr' ? 'English' : 'Français'}
        onPress={onLang}
        style={[
          w.lang,
          { borderColor: palette.border, backgroundColor: palette.bg },
        ]}
      >
        <Svg xml={I.globe} palette={palette} width={17} />
        <Txt style={w.langText}>{lang === 'fr' ? 'FR' : 'EN'}</Txt>
      </Pressable>
    </>
  );
  const step = (icon: string, title: Key, sub: Key, last: boolean) => (
    <View style={[w.stepRow, last && { paddingBottom: 0 }]}>
      {!last ? (
        <View style={[w.stepLine, { backgroundColor: palette.border }]} />
      ) : null}
      <View style={[w.stepIcon, { backgroundColor: palette.accTint }]}>
        <Svg xml={icon} palette={palette} color={palette.acc} width={24} />
      </View>
      <View style={{ flex: 1 }}>
        <Txt style={w.stepTitle}>{T(title)}</Txt>
        <Txt style={[w.stepSub, { color: palette.mid }]}>{T(sub)}</Txt>
      </View>
    </View>
  );
  return (
    <Page
      share={0}
      end={end}
      center
      foot={
        <>
          <Consent training={training} brand={brand} />
          <Button label={tx?.start || T('start')} onPress={onStart} />
        </>
      }
    >
      <Logo uri={brand?.logo} name={brand?.app_name} />
      <Txt
        style={[s.title, { color: palette.titleColor, textAlign: 'center' }]}
        accessibilityRole="header"
      >
        {tx?.welcome_title || T('welcomeTitle')}
      </Txt>
      <Txt style={[s.help, { color: palette.mid, textAlign: 'center' }]}>
        {tx?.welcome_help || T('welcomeHelp')}
      </Txt>
      <View style={[w.pill, { borderColor: palette.border }]}>
        <Svg xml={I.clock} palette={palette} color={palette.mid} width={17} />
        <Txt style={[w.pillText, { color: palette.mid }]}>{T('duration')}</Txt>
      </View>
      <View style={w.steps}>
        {step(I.card, 'stepDoc', 'stepDocSub', !selfie)}
        {selfie ? step(I.face, 'stepSelfie', 'stepSelfieSub', true) : null}
      </View>
    </Page>
  );
}

function Consent({
  training,
  brand,
}: {
  training: boolean;
  brand: Branding | null;
}) {
  const { palette, T } = useFlow();
  const app = brand?.app_name?.trim();
  const text = app
    ? T('consentBrand').replace('{app}', app) +
      (training ? ` ${T('trainingExtra')}` : '')
    : T(training ? 'consentTraining' : 'consent');
  // A branded flow links the organisation's policy; VerifNer's own explains the training copy.
  // Only an https:// link is opened: the URL comes from the network, and
  // another scheme could open another app.
  const url = app
    ? brand?.privacy_url && /^https:\/\//i.test(brand.privacy_url)
      ? brand.privacy_url
      : null
    : training
      ? 'https://docs.verifner.com/reference/data-retention'
      : null;
  return (
    <Txt style={[w.consent, { color: palette.mid }]}>
      {text}
      {url ? ' ' : null}
      {url ? (
        <Txt
          style={{
            color: palette.acc,
            fontWeight: '400',
            textDecorationLine: 'underline',
          }}
          accessibilityRole="link"
          onPress={() => void Linking.openURL(url)}
        >
          {app ? T('privacyPolicy') : T('learnMore')}
        </Txt>
      ) : null}
    </Txt>
  );
}

// ── 2. Which document ─────────────────────────────────────────────────────
/** The card's description: what this country's card is called, and that both sides are photographed. */
const CARD_SUB: Record<CardKind, Key> = {
  ner: 'cniSub',
  aes: 'cniSubAes',
  ecowas: 'cniSubEcowas',
  ghana: 'cniSubGhana',
};

function ChooseDocument({
  share,
  onBack,
  doc,
  docs,
  country,
  flags,
  onCountry,
  passportOnly,
  training,
  onPick,
  onContinue,
}: {
  share: number;
  onBack?: (() => void) | undefined;
  doc: Doc;
  /** The documents offered for the country, in order. */
  docs: Doc[];
  country: string;
  flags: string | false;
  /** Opens the country list; undefined when there is only one country. */
  onCountry?: (() => void) | undefined;
  /** The country's card is not read yet: say so. */
  passportOnly: boolean;
  training: boolean;
  onPick: (d: Doc) => void;
  onContinue: () => void;
}) {
  const { palette, lang, T } = useFlow();
  const card = cardOf(country);
  const name = countryName(country, lang);
  const option = (dt: Doc, icon: string, title: Key, sub: Key) => {
    const on = doc === dt;
    return (
      <Pressable
        key={dt}
        accessibilityRole="radio"
        accessibilityState={{ checked: on }}
        onPress={() => onPick(dt)}
        style={[
          w.option,
          {
            backgroundColor: on ? palette.accTint : palette.surface,
            borderColor: on ? palette.acc : 'transparent',
            borderRadius: palette.radius === 4 ? 4 : 14,
          },
        ]}
      >
        <Svg xml={icon} palette={palette} width={24} />
        <View style={{ flex: 1 }}>
          <Txt style={w.optTitle}>{T(title)}</Txt>
          <Txt style={[w.optSub, { color: palette.mid }]}>{T(sub)}</Txt>
        </View>
        <View
          style={[w.radio, { borderColor: on ? palette.acc : palette.soft }]}
        >
          {on ? (
            <View style={[w.radioDot, { backgroundColor: palette.acc }]} />
          ) : null}
        </View>
      </Pressable>
    );
  };
  const countryRow = (
    <>
      <Flag code={country} base={flags} size={28} />
      <Txt style={[w.optTitle, { flex: 1 }]} numberOfLines={1}>
        {name}
      </Txt>
      {onCountry ? (
        <Txt style={[w.change, { color: palette.acc }]}>
          {T('countryChange')}
        </Txt>
      ) : null}
    </>
  );
  const rowStyle = [
    w.option,
    {
      backgroundColor: palette.surface,
      borderRadius: palette.radius === 4 ? 4 : 14,
    },
  ];
  return (
    <Page
      share={share}
      onBack={onBack}
      title={T('docTitle')}
      help={T('docHelp')}
      foot={
        <>
          <Privacy training={training} />
          <Button label={T('continue')} onPress={onContinue} />
        </>
      }
    >
      <Label>{T('countryLabel')}</Label>
      {onCountry ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${T('countryLabel')} : ${name}. ${T('countryChange')}`}
          onPress={onCountry}
          style={({ pressed }) => [rowStyle, pressed && { opacity: 0.8 }]}
        >
          {countryRow}
        </Pressable>
      ) : (
        <View style={rowStyle}>{countryRow}</View>
      )}
      <Label>{T('typeLabel')}</Label>
      <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
        {docs.map((dt) =>
          dt === 'cni'
            ? option('cni', I.card, 'cni', CARD_SUB[card ?? 'ner'])
            : dt === 'cni_old'
              ? option('cni_old', I.passport, 'cniOld', 'cniOldSub')
              : option('passport', I.passport, 'passport', 'passportSub')
        )}
      </View>
      {passportOnly ? (
        <Txt style={[w.note, { color: palette.mid }]}>{T('passportOnly')}</Txt>
      ) : null}
    </Page>
  );
}

// ── 3. How to prepare the document ────────────────────────────────────────
function Prepare({
  share,
  onBack,
  doc,
  country,
  flags,
  onShoot,
  onUpload,
}: {
  share: number;
  onBack?: (() => void) | undefined;
  doc: Doc;
  /** The country chosen; null when a passport was asked for and no country shown. */
  country: string | null;
  flags: string | false;
  onShoot: () => void;
  onUpload?: (() => void) | undefined;
}) {
  const { palette, lang, T } = useFlow();
  const passport = doc === 'passport';
  const old = doc === 'cni_old';
  const pill = (icon: ReactNode, label: string) => (
    <View
      style={[
        w.summary,
        {
          backgroundColor: palette.surface,
          borderRadius: palette.radius === 4 ? 4 : 12,
        },
      ]}
    >
      {icon}
      <Txt style={w.summaryText} numberOfLines={1}>
        {label}
      </Txt>
    </View>
  );
  return (
    <Page
      share={share}
      onBack={onBack}
      title={T('prepTitle')}
      help={T(
        passport ? 'prepHelpPassport' : old ? 'prepHelpOld' : 'prepHelpCni'
      )}
      foot={
        <Button
          label={T(
            passport ? 'shootPassport' : old ? 'shootOld' : 'shootFront'
          )}
          icon={I.camera}
          onPress={onShoot}
        />
      }
    >
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 22 }}>
        {country
          ? pill(
              <Flag code={country} base={flags} size={22} />,
              countryName(country, lang)
            )
          : null}
        {pill(
          <Svg
            xml={passport || old ? I.passport : I.card}
            palette={palette}
            width={22}
          />,
          T(passport ? 'passport' : old ? 'cniOld' : 'cni')
        )}
      </View>
      <Illustration xml={documentIllustration(doc)} />
      <Tips
        items={[
          [I.sun, 'tipLight'],
          // A passport or the paper card folds and is held in the hand.
          [I.flat, passport || old ? 'tipHold' : 'tipFlat'],
          [I.corners, 'tipCorners'],
          [I.sparkle, 'tipGlare'],
        ]}
      />
      {onUpload ? <UploadTile onPress={onUpload} /> : null}
    </Page>
  );
}

function UploadTile({ onPress }: { onPress: () => void }) {
  const { palette, T } = useFlow();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[
        w.tile,
        {
          borderColor: palette.dark ? '#4a505b' : '#b7b7b7',
          borderRadius: palette.radius === 4 ? 4 : 14,
        },
      ]}
    >
      <View style={[w.tileIcon, { backgroundColor: palette.surface }]}>
        <Svg xml={I.upload} palette={palette} width={22} />
      </View>
      <View style={{ flex: 1 }}>
        <Txt style={w.optTitle}>{T('uploadTile')}</Txt>
        <Txt style={[w.optSub, { color: palette.mid }]}>{T('uploadSub')}</Txt>
      </View>
    </Pressable>
  );
}

// ── 5. Check the photo ────────────────────────────────────────────────────
function Review({
  kind,
  image,
  share,
  precheck,
  moved,
  onRetake,
  onConfirm,
}: {
  kind: Kind;
  image: ImageFile;
  share: number;
  /** The selfie came with the head-turn challenge. */
  moved: boolean;
  precheck:
    ((side: 'front' | 'back') => Promise<PrecheckIssue | 'ok' | null>) | null;
  onRetake: () => void;
  onConfirm: () => void;
}) {
  const { palette, T } = useFlow();
  const side = kind === 'selfie' ? null : kind;
  // undefined: waiting; null: no answer to give.
  const [check, setCheck] = useState<PrecheckIssue | 'ok' | null | undefined>(
    precheck && side ? undefined : null
  );
  // Once per photo: the screen is keyed by the image, and the parent hands a new function on every render.
  const run = useRef(precheck);
  useEffect(() => {
    if (!run.current || !side) return;
    let live = true;
    void run.current(side).then((r) => live && setCheck(r));
    return () => {
      live = false;
    };
  }, [side]);
  const warn = check !== undefined && check !== null && check !== 'ok';
  const checks: [string, Key][] =
    kind === 'selfie'
      ? [
          [I.check, 'chkFace'],
          [I.check, 'chkAlone'],
          ...(moved ? [[I.check, 'chkMoved'] as [string, Key]] : []),
        ]
      : [
          [I.check, 'chkSharp'],
          [I.check, 'chkCorners'],
          [I.check, 'chkGlare'],
        ];
  return (
    <Page
      share={share}
      title={T('reviewTitle')}
      help={T('reviewHelp')}
      foot={
        <View style={s.btns}>
          {/* A warning makes retaking the suggested action; confirming still works. */}
          <Button
            label={T('retake')}
            onPress={onRetake}
            primary={warn}
            style={s.btnInRow}
          />
          <Button
            label={T('confirm')}
            onPress={onConfirm}
            primary={!warn}
            style={s.btnInRow}
          />
        </View>
      }
    >
      <View style={[w.shot, { borderRadius: palette.radius === 4 ? 4 : 16 }]}>
        <Image
          source={{ uri: image.uri }}
          style={{
            width: '100%',
            aspectRatio: image.width / image.height,
            maxHeight: 300,
          }}
          resizeMode="contain"
        />
      </View>
      {check === undefined ? (
        <View style={[w.pc, { backgroundColor: palette.surface }]}>
          <Spinner />
          <Txt style={[w.pcText, { color: palette.mid }]}>
            {T('pcChecking')}
          </Txt>
        </View>
      ) : check !== null && side ? (
        <View
          style={[
            w.pc,
            {
              backgroundColor:
                check === 'ok' ? palette.okTint : palette.warnTint,
            },
          ]}
        >
          <View
            style={[
              w.pcIcon,
              { backgroundColor: check === 'ok' ? palette.ok : palette.warn },
            ]}
          >
            <Svg
              xml={check === 'ok' ? I.check : I.alert}
              palette={palette}
              color="#ffffff"
              width={16}
            />
          </View>
          <Txt
            style={[
              w.pcText,
              { color: check === 'ok' ? palette.ok : palette.warn },
            ]}
          >
            {T(check === 'ok' ? 'pcOk' : precheckMessage(check, side))}
          </Txt>
        </View>
      ) : null}
      <Tips items={checks} variant="remind" />
    </Page>
  );
}

// ── 8. Sending ────────────────────────────────────────────────────────────
function Sending({
  progress,
  retrying,
}: {
  progress: number;
  retrying: 'busy' | 'network' | null;
}) {
  const { palette, T } = useFlow();
  const sent = progress >= 1;
  const row = (label: Key, state: 'done' | 'now' | 'todo') => (
    <View style={w.todoRow}>
      <View
        style={[
          w.todoDot,
          {
            backgroundColor: state === 'done' ? palette.ok : 'transparent',
            borderColor:
              state === 'todo'
                ? palette.border
                : state === 'now'
                  ? palette.acc
                  : palette.ok,
          },
        ]}
      >
        {state === 'done' ? (
          <Svg xml={I.check} palette={palette} color="#ffffff" width={14} />
        ) : null}
      </View>
      <Txt
        style={[
          w.todoText,
          { color: state === 'todo' ? palette.soft : palette.text },
        ]}
      >
        {T(label)}
      </Txt>
    </View>
  );
  return (
    <Page share={100} hideBar middle>
      <Spinner />
      <Txt
        style={[
          s.title,
          { color: palette.titleColor, textAlign: 'center', marginTop: 24 },
        ]}
        accessibilityRole="header"
      >
        {T('sending')}
      </Txt>
      <Txt style={[s.help, { color: palette.mid, textAlign: 'center' }]}>
        {T('sendingHelp')}
      </Txt>
      <View style={[w.progress, { backgroundColor: palette.border }]}>
        <View
          style={{
            width: `${Math.round(progress * 100)}%`,
            height: '100%',
            backgroundColor: palette.acc,
            borderRadius: 999,
          }}
        />
      </View>
      <View style={w.todo}>
        {row('sendPhotos', sent ? 'done' : 'now')}
        {row('analyse', sent ? 'now' : 'todo')}
      </View>
      {retrying ? (
        <Txt style={[w.note, { color: palette.warn }]}>{T(retrying)}</Txt>
      ) : null}
    </Page>
  );
}

// ── 9. Result ─────────────────────────────────────────────────────────────
function Result({
  result,
  showVerdict,
  appName,
  foot,
}: {
  result: VerificationResult | null;
  showVerdict: boolean;
  appName?: string | undefined;
  foot: ReactNode;
}) {
  const { palette, T } = useFlow();
  const [tone, icon, title, help]: ['ok' | 'warn' | 'bad', string, Key, Key] =
    // Without the answer there is no verdict to show, only that it was sent.
    !showVerdict || !result
      ? ['ok', I.check, 'doneTitle', 'doneHelp']
      : result.verdict === 'verified'
        ? ['ok', I.check, 'verified', 'verifiedHelp']
        : result.verdict === 'review'
          ? ['warn', I.hourglass, 'review', 'reviewHint']
          : ['bad', I.alert, 'rejected', 'rejectedHelp'];
  const app = appName?.trim();
  const helpText =
    help === 'doneHelp' && app
      ? T('doneHelpApp').replace('{app}', app)
      : T(help);
  return (
    <Page share={100} hideBar middle foot={foot}>
      <Disc xml={icon} tone={tone} />
      <Txt
        style={[s.title, { color: palette.titleColor, textAlign: 'center' }]}
        accessibilityRole="header"
      >
        {T(title)}
      </Txt>
      <Txt style={[s.help, { color: palette.mid, textAlign: 'center' }]}>
        {helpText}
      </Txt>
    </Page>
  );
}

const w = StyleSheet.create({
  chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  chipText: { fontSize: 12, fontWeight: '500', letterSpacing: 0.7 },
  lang: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 999,
  },
  langText: { fontSize: 14, fontWeight: '400' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    marginTop: 18,
  },
  pillText: { fontSize: 15, fontWeight: '400' },
  steps: { marginTop: 28, width: '100%' },
  stepRow: {
    flexDirection: 'row',
    gap: 16,
    alignItems: 'flex-start',
    paddingBottom: 22,
  },
  stepLine: {
    position: 'absolute',
    left: 23,
    top: 50,
    bottom: 4,
    width: 2,
    borderRadius: 2,
  },
  stepIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepTitle: { fontSize: 18, fontWeight: '500', marginTop: 2 },
  stepSub: { fontSize: 15.5, marginTop: 2 },
  consent: { fontSize: 14, textAlign: 'center', lineHeight: 20 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 64,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  optTitle: { fontSize: 17, fontWeight: '500' },
  optSub: { fontSize: 14.5, marginTop: 1 },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 12, height: 12, borderRadius: 6 },
  summary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  summaryText: { fontSize: 15.5, fontWeight: '400', flexShrink: 1 },
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
  tileIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shot: {
    marginTop: 20,
    overflow: 'hidden',
    backgroundColor: '#000',
    alignItems: 'center',
  },
  pc: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
  },
  pcIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pcText: { fontSize: 15.5, fontWeight: '400', lineHeight: 21, flexShrink: 1 },
  progress: {
    width: '100%',
    maxWidth: 320,
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
    marginTop: 28,
  },
  todo: { marginTop: 24, gap: 14, alignSelf: 'center' },
  todoRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  todoDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todoText: { fontSize: 16, fontWeight: '400' },
  note: { marginTop: 18, fontSize: 15, textAlign: 'center' },
  change: { fontSize: 15, fontWeight: '400' },
});
