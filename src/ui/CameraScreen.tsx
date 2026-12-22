// The camera: a 3:4 stage with the guide drawn over the preview, live hints
// under it and the shutter. As on the web, frames under the guide are scored
// a few times a second; the shutter lights up once the view is clean and
// steady and unlocks after 8 s whatever the checks say, so a phone the checks
// do not get along with never blocks anyone.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { Ellipse, Path, Rect, Svg as SvgCanvas } from 'react-native-svg';
import type { ImageFile } from '../api/types';
import type { Doc, Kind } from '../core/flow';
import { GUIDES, guideRect, type Guide, type Size } from '../core/guides';
import { Stability } from '../core/quality';
import type { Key } from '../i18n';
import type { CameraAdapter, CameraHandle } from '../camera/types';
import { prepareUpload, probeQuality } from '../camera/process';
import { I } from './icons';
import { IconButton, Txt, useFlow } from './kit';
import { Svg } from './Svg';

/** Before this the shutter waits for the checks; after it, it works regardless. */
export const UNLOCK_AFTER_MS = 8000;
/** Pause between two probes; a probe itself takes 100–300 ms on a phone. */
const PROBE_GAP_MS = 150;
/** Probes in a row that could not be read before the gate gives up and unlocks. */
const PROBE_FAILURES = 3;

interface Props {
  camera: CameraAdapter;
  kind: Kind;
  doc: Doc;
  autoCapture: boolean;
  /** Offer the gallery (documents only). */
  onGallery?: (() => void) | undefined;
  onBack: () => void;
  onCaptured: (image: ImageFile) => void;
  onError: (
    code: 'camera_unavailable' | 'camera_denied' | 'capture_failed'
  ) => void;
}

type Tone = '' | 'warn' | 'ok';

export function guideFor(kind: Kind, doc: Doc): Guide {
  return kind === 'selfie' ? GUIDES.selfie : GUIDES[doc];
}

function texts(kind: Kind, doc: Doc): { title: Key; instruction: Key } {
  if (kind === 'selfie')
    return { title: 'camSelfie', instruction: 'placeFace' };
  if (kind === 'back') return { title: 'camBack', instruction: 'placeBack' };
  if (doc === 'passport')
    return { title: 'camPassport', instruction: 'placePassport' };
  if (doc === 'cni_old') return { title: 'camOld', instruction: 'placeOld' };
  return { title: 'camFront', instruction: 'placeCard' };
}

export function CameraScreen({
  camera,
  kind,
  doc,
  autoCapture,
  onGallery,
  onBack,
  onCaptured,
  onError,
}: Props) {
  const { palette, T, discard } = useFlow();
  const guide = guideFor(kind, doc);
  const { title, instruction } = texts(kind, doc);
  const ref = useRef<CameraHandle>(null);
  const [stage, setStage] = useState<Size | null>(null);
  const stageRef = useRef<Size | null>(null);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<{ text: Key; tone: Tone }>({
    text: 'starting',
    tone: '',
  });
  const [frame, setFrame] = useState<'good' | 'bad' | null>(null);
  const [lit, setLit] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  /** The photo is in hand: release the camera while it is cropped and compressed. */
  const [taken, setTaken] = useState(false);
  const firing = useRef(false);
  const alive = useRef(true);
  // The latest callbacks, so a parent re-render never restarts the gate.
  const cb = useRef({ onCaptured, onError });
  cb.current = { onCaptured, onError };

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    stageRef.current = { width, height };
    setStage({ width, height });
  };

  const snap = useCallback(async () => {
    if (firing.current || !ref.current) return;
    firing.current = true;
    setBusy(true);
    try {
      const photo = await ref.current.takePhoto();
      if (alive.current) setTaken(true);
      const st = stageRef.current;
      // Documents are cropped to the guide; the selfie keeps the whole frame.
      const out = await prepareUpload(
        photo,
        kind !== 'selfie' && st ? { stage: st, guide } : undefined,
        { discard, ownSource: true }
      );
      if (alive.current) cb.current.onCaptured(out);
    } catch {
      if (alive.current) cb.current.onError('capture_failed');
    }
  }, [kind, guide, discard]);

  // The shutter works after a while whatever the checks say.
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(
      () => alive.current && setUnlocked(true),
      UNLOCK_AFTER_MS
    );
    return () => clearTimeout(t);
  }, [ready]);

  // The live gate: snapshot, crop to the guide, score, repeat.
  useEffect(() => {
    if (!ready) return;
    setStatus({ text: instruction, tone: '' });
    const handle = ref.current;
    if (!handle?.takeSnapshot) {
      // No frames to score: the person decides.
      setUnlocked(true);
      return;
    }
    let stop = false;
    const stability = new Stability();
    let failures = 0;
    void (async () => {
      while (!stop && alive.current && !firing.current) {
        const st = stageRef.current;
        if (st) {
          let q = null;
          try {
            const shot = await handle.takeSnapshot!();
            q = await probeQuality(shot, st, guide, discard);
          } catch {
            q = null;
          }
          if (stop || !alive.current || firing.current) break;
          if (!q) {
            if (++failures >= PROBE_FAILURES) {
              setUnlocked(true);
              setFrame(null);
              setStatus({ text: instruction, tone: '' });
              break;
            }
          } else {
            failures = 0;
            const steady = stability.push(q);
            const streak = stability.count;
            const problem = q.problem;
            setFrame(problem === null ? 'good' : 'bad');
            const isReady = problem === null && (steady || streak >= 2);
            setLit(isReady);
            if (problem) setStatus({ text: problem, tone: 'warn' });
            else if (kind === 'selfie')
              setStatus({ text: isReady ? 'selfieReady' : 'hold', tone: 'ok' });
            else if (autoCapture) {
              if (steady) {
                setStatus({ text: 'autoShot', tone: 'ok' });
                void snap();
                break;
              }
              setStatus(
                streak > 1
                  ? { text: 'hold', tone: 'ok' }
                  : { text: instruction, tone: '' }
              );
            } else
              setStatus({ text: isReady ? 'readyShoot' : 'hold', tone: 'ok' });
          }
        }
        await new Promise<void>((r) => setTimeout(r, PROBE_GAP_MS));
      }
    })();
    return () => {
      stop = true;
    };
  }, [ready, kind, guide, autoCapture, snap, instruction, discard]);

  const enabled = ready && !busy && (lit || unlocked);
  const cut = stage ? guideRect(stage, guide) : null;
  const stroke =
    frame === 'good'
      ? palette.okDot
      : frame === 'bad'
        ? '#f5a524'
        : 'rgba(255,255,255,0.65)';
  const statusColor =
    status.tone === 'warn'
      ? '#ffcf7a'
      : status.tone === 'ok'
        ? '#7ee0a5'
        : '#ffffff';
  const View_ = camera.View;

  return (
    <View style={c.root}>
      <View style={c.top}>
        <View style={c.slot}>
          <IconButton
            xml={I.back}
            label={T('back')}
            onPress={onBack}
            color="#ffffff"
          />
        </View>
        <Txt style={c.title}>{T(title)}</Txt>
        <View style={c.slot} />
      </View>
      <View style={c.body}>
        <View style={c.stage} onLayout={onLayout}>
          <View_
            ref={ref}
            facing={kind === 'selfie' ? 'front' : 'back'}
            active={!taken}
            style={StyleSheet.absoluteFill}
            onReady={() => setReady(true)}
            onError={(code) => cb.current.onError(code)}
          />
          {stage && cut ? (
            <SvgCanvas
              style={StyleSheet.absoluteFill}
              width={stage.width}
              height={stage.height}
              pointerEvents="none"
            >
              <Path
                d={maskPath(stage, cut, guide.oval)}
                fill="rgba(7,5,6,0.62)"
                fillRule="evenodd"
              />
              {guide.oval ? (
                <Ellipse
                  cx={cut.x + cut.width / 2}
                  cy={cut.y + cut.height / 2}
                  rx={cut.width / 2}
                  ry={cut.height / 2}
                  stroke={stroke}
                  strokeWidth={5}
                  fill="none"
                />
              ) : (
                <Rect
                  x={cut.x}
                  y={cut.y}
                  width={cut.width}
                  height={cut.height}
                  rx={16}
                  stroke={stroke}
                  strokeWidth={3}
                  fill="none"
                />
              )}
            </SvgCanvas>
          ) : null}
          {busy ? (
            <View style={[StyleSheet.absoluteFill, c.busy]}>
              <ActivityIndicator size="large" color="#ffffff" />
            </View>
          ) : null}
        </View>
        <Txt style={[c.status, { color: statusColor }]}>{T(status.text)}</Txt>
        <View style={c.controls}>
          {onGallery && kind !== 'selfie' ? (
            <Pressable
              accessibilityRole="button"
              onPress={onGallery}
              style={c.side}
            >
              <View style={c.sideIcon}>
                <Svg
                  xml={I.image}
                  palette={palette}
                  color="#ffffff"
                  width={22}
                />
              </View>
              <Txt style={c.sideText}>{T('gallery')}</Txt>
            </Pressable>
          ) : (
            <View style={c.side} />
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={T('shutter')}
            accessibilityState={{ disabled: !enabled }}
            disabled={!enabled}
            onPress={() => void snap()}
            style={({ pressed }) => [
              c.shutter,
              lit && { borderColor: palette.okDot },
              !enabled && { opacity: 0.4 },
              pressed && { transform: [{ scale: 0.94 }] },
            ]}
          >
            <Svg xml={I.scan} palette={palette} color="#0a0a0a" width={28} />
          </Pressable>
          <View style={c.side} />
        </View>
      </View>
    </View>
  );
}

/** The dimmed area around the cut-out: the stage minus a rounded rectangle or an ellipse. */
export function maskPath(
  stage: Size,
  cut: { x: number; y: number; width: number; height: number },
  oval: boolean
): string {
  const outer = `M0 0H${stage.width}V${stage.height}H0Z`;
  const { x, y, width: w, height: h } = cut;
  if (oval) {
    const rx = w / 2;
    const ry = h / 2;
    const cx = x + rx;
    return `${outer}M${cx - rx} ${y + ry}a${rx} ${ry} 0 1 0 ${w} 0a${rx} ${ry} 0 1 0 ${-w} 0Z`;
  }
  const r = Math.min(16, w / 2, h / 2);
  return `${outer}M${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}H${x + r}Q${x} ${y + h} ${x} ${y + h - r}V${y + r}Q${x} ${y} ${x + r} ${y}Z`;
}

const c = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#070506' },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    height: 60,
    paddingHorizontal: 16,
  },
  slot: { width: 44, height: 44, justifyContent: 'center' },
  title: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.85)',
  },
  body: { flex: 1, alignItems: 'center', paddingHorizontal: 16 },
  stage: {
    width: '100%',
    maxWidth: 440,
    aspectRatio: 3 / 4,
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: '#000',
  },
  busy: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  status: {
    marginTop: 16,
    minHeight: 52,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '600',
    lineHeight: 24,
    maxWidth: 360,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 360,
    paddingTop: 14,
    paddingHorizontal: 8,
    paddingBottom: 26,
  },
  side: { width: 56, alignItems: 'center', gap: 4 },
  sideIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sideText: { fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.7)' },
  shutter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: 'rgba(255,255,255,0.35)',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
