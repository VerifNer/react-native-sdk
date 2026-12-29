// The chip step: check that the phone can read (NFC on, or a way to turn it
// on), find the key that opens the chip (read from the photo by the API,
// else typed), then read the chip while the person holds the phone on the
// document. With the `optional` policy the person can always go on without
// it; with `required` there is no way round, and a phone without a reader
// says so.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform, TextInput, View } from 'react-native';
import type { ImageFile } from '../api/types';
import { CHIP_TRIES, chipEntry, type Doc, type NfcState } from '../core/flow';
import { fontFor } from '../core/theme';
import type { Key } from '../i18n';
import { checkMrzKey, type MrzKey } from '../nfc/mrzKey';
import {
  cancelChipRead,
  ChipReadError,
  nfcAvailability,
  readChip,
  type ChipData,
  type ChipReadProgress,
} from '../nfc/reader';
import { chipIllustration, I } from './icons';
import {
  Button,
  Disc,
  Illustration,
  Page,
  s,
  Spinner,
  Txt,
  useFlow,
} from './kit';

/** How far a reading is, 0 to 1: the portrait (DG2) is nearly all of it. */
export function chipProgress(p: ChipReadProgress | null): number {
  if (!p) return 0;
  const f = Math.max(0, Math.min(1, p.fraction));
  switch (p.step) {
    case 'waiting':
      return 0;
    case 'access':
      return 0.05 * f;
    case 'sod':
      return 0.05 + 0.1 * f;
    case 'dg1':
      return 0.15 + 0.05 * f;
    case 'dg2':
      return 0.2 + 0.8 * f;
    case 'done':
      return 1;
  }
}

/** What to tell the person after a failed reading, and whether the key is in doubt. */
export function chipFailure(code: ChipReadError['code']): {
  text: Key | null;
  askKey: boolean;
} {
  switch (code) {
    case 'cancelled':
      return { text: null, askKey: false };
    case 'accessDenied':
      return { text: 'chipDenied', askKey: true };
    case 'tagLost':
      return { text: 'chipLost', askKey: false };
    case 'notADocumentChip':
      return { text: 'chipNotDoc', askKey: false };
    default:
      return { text: 'chipFailed', askKey: false };
  }
}

type Phase =
  'checking' | 'enable' | 'blocked' | 'finding' | 'form' | 'ready' | 'reading';

/** Android's NFC settings, else the app's own settings page. */
function openNfcSettings() {
  Linking.sendIntent('android.settings.NFC_SETTINGS').catch(() =>
    Linking.openSettings().catch(() => {})
  );
}

export function ChipStep({
  share,
  onBack,
  photo,
  doc,
  policy,
  findKey,
  onDone,
  onSkip,
  onExit,
}: {
  share: number;
  onBack?: (() => void) | undefined;
  /** The photo that shows the MRZ: the passport page, the back of a card. */
  photo: ImageFile | undefined;
  /** Where the chip is: a passport's cover, a card's centre. */
  doc: Doc;
  policy: 'optional' | 'required';
  findKey: (photo: ImageFile) => Promise<MrzKey | null>;
  onDone: (chip: ChipData) => void;
  onSkip: () => void;
  /** Leave the flow, from the dead end of a required chip on a phone without a reader. */
  onExit?: (() => void) | undefined;
}) {
  const { palette, T, fonts } = useFlow();
  const [phase, setPhaseState] = useState<Phase>('checking');
  const phaseNow = useRef<Phase>('checking');
  const setPhase = (p: Phase) => {
    phaseNow.current = p;
    setPhaseState(p);
  };
  const [key, setKey] = useState<MrzKey | null>(null);
  const [form, setForm] = useState({ number: '', birth: '', expiry: '' });
  const [note, setNote] = useState<Key | null>(null);
  const [progress, setProgress] = useState<ChipReadProgress | null>(null);
  const [fails, setFails] = useState(0);
  const alive = useRef(true);
  const skipNow = useRef(onSkip);
  skipNow.current = onSkip;
  const optional = policy === 'optional';

  useEffect(() => {
    alive.current = true;
    let keyAsked = false;
    const askKey = async () => {
      if (keyAsked) return;
      keyAsked = true;
      setPhase('finding');
      const found = photo ? await findKey(photo) : null;
      if (!alive.current) return;
      if (found) {
        setKey(found);
        setForm({
          number: found.documentNumber,
          birth: found.dateOfBirth,
          expiry: found.dateOfExpiry,
        });
        setPhase('ready');
      } else setPhase('form');
    };
    const check = async () => {
      const state: NfcState = await nfcAvailability().catch(
        () => 'unavailable' as const
      );
      if (!alive.current) return;
      switch (chipEntry(policy, state)) {
        case 'skip':
          return skipNow.current();
        case 'blocked':
          return setPhase('blocked');
        case 'enable':
          return setPhase('enable');
        case 'read':
          return void askKey();
      }
    };
    void check();
    // Back from the settings: NFC may be on now.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && phaseNow.current === 'enable') void check();
    });
    return () => {
      alive.current = false;
      sub.remove();
      void cancelChipRead().catch(() => {});
    };
    // Once per mount: the photo, the policy and the lookup do not change while the step shows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const read = useCallback(async () => {
    if (!key) return;
    setNote(null);
    setProgress({ step: 'waiting', fraction: 0 });
    setPhase('reading');
    try {
      const chip = await readChip(key, {
        onProgress: (p) => alive.current && setProgress(p),
      });
      if (alive.current) onDone(chip);
    } catch (e) {
      if (!alive.current) return;
      const code = e instanceof ChipReadError ? e.code : 'failed';
      if (code === 'unavailable')
        return optional ? onSkip() : setPhase('blocked');
      const f = chipFailure(code);
      const n = code === 'cancelled' ? fails : fails + 1;
      setFails(n);
      setNote(
        n >= CHIP_TRIES && !f.askKey
          ? optional
            ? 'chipGiveUp'
            : 'chipGiveUpRequired'
          : f.text
      );
      setPhase(f.askKey ? 'form' : 'ready');
    }
  }, [key, onDone, onSkip, optional, fails]);

  const submit = () => {
    try {
      setKey(
        checkMrzKey({
          documentNumber: form.number.trim().toUpperCase(),
          dateOfBirth: form.birth.trim(),
          dateOfExpiry: form.expiry.trim(),
        })
      );
      setNote(null);
      setPhase('ready');
    } catch {
      setNote('chipKeyBad');
    }
  };

  const giveUp = optional && fails >= CHIP_TRIES;
  const skip = optional ? (
    <Button label={T('chipSkip')} primary={giveUp} onPress={onSkip} />
  ) : null;
  const centred = { color: palette.mid, textAlign: 'center' as const };
  const noteLine = note ? (
    <Txt style={[s.help, { color: palette.bad }]}>{T(note)}</Txt>
  ) : null;

  if (phase === 'checking' || phase === 'finding') {
    return (
      <Page share={share} onBack={onBack} middle>
        <Spinner />
        <Txt style={[s.help, centred]}>{T('chipFinding')}</Txt>
      </Page>
    );
  }

  if (phase === 'enable') {
    return (
      <Page
        share={share}
        onBack={onBack}
        title={T('nfcOffTitle')}
        help={T('nfcOffHelp')}
        middle
        foot={
          <>
            <Button label={T('nfcOpenSettings')} onPress={openNfcSettings} />
            {skip}
          </>
        }
      >
        <Disc xml={I.scan} tone="warn" />
      </Page>
    );
  }

  if (phase === 'blocked') {
    return (
      <Page
        share={share}
        onBack={onBack}
        title={T('nfcBlockedTitle')}
        help={T('nfcBlockedHelp')}
        middle
        foot={
          onExit ? (
            <Button label={T('close')} primary={false} onPress={onExit} />
          ) : null
        }
      >
        <Disc xml={I.alert} tone="bad" />
      </Page>
    );
  }

  if (phase === 'form') {
    const field = (
      label: Key,
      value: string,
      set: (v: string) => void,
      digits: boolean
    ) => (
      <View style={{ marginTop: 18 }}>
        <Txt style={[s.small, { color: palette.mid }]}>{T(label)}</Txt>
        <TextInput
          value={value}
          onChangeText={set}
          autoCapitalize="characters"
          autoCorrect={false}
          keyboardType={digits ? 'number-pad' : 'default'}
          maxLength={digits ? 6 : 24}
          accessibilityLabel={T(label)}
          style={[
            {
              marginTop: 6,
              paddingVertical: 12,
              paddingHorizontal: 14,
              borderWidth: 1,
              borderColor: palette.border,
              borderRadius: 12,
              backgroundColor: palette.surface,
              color: palette.text,
              fontSize: 18,
              letterSpacing: 1,
            },
            fontFor(fonts, '400', false),
          ]}
        />
      </View>
    );
    return (
      <Page
        share={share}
        onBack={onBack}
        title={T('chipKeyTitle')}
        help={T('chipKeyHelp')}
        foot={
          <>
            <Button label={T('chipContinue')} onPress={submit} />
            {skip}
          </>
        }
      >
        {noteLine}
        {field(
          'chipNumber',
          form.number,
          (number) => setForm((f) => ({ ...f, number })),
          false
        )}
        {field(
          'chipBirth',
          form.birth,
          (birth) => setForm((f) => ({ ...f, birth })),
          true
        )}
        {field(
          'chipExpiry',
          form.expiry,
          (expiry) => setForm((f) => ({ ...f, expiry })),
          true
        )}
      </Page>
    );
  }

  const reading = phase === 'reading';
  const waiting = reading && (progress?.step ?? 'waiting') === 'waiting';
  return (
    <Page
      share={share}
      onBack={reading ? undefined : onBack}
      title={T('chipTitle')}
      help={T('chipHelp')}
      middle
      foot={
        reading ? (
          // iOS shows its own sheet, with its own Cancel.
          Platform.OS === 'android' ? (
            <Button
              label={T('chipCancel')}
              primary={false}
              onPress={() => void cancelChipRead()}
            />
          ) : null
        ) : (
          <>
            {giveUp ? skip : null}
            <Button
              label={T(note ? 'retry' : 'chipStart')}
              icon={I.scan}
              primary={!giveUp}
              onPress={() => void read()}
            />
            {giveUp ? null : skip}
          </>
        )
      }
    >
      <Illustration
        xml={chipIllustration(
          Platform.OS === 'ios' ? 'ios' : 'android',
          doc === 'passport' ? 'passport' : 'card'
        )}
      />
      <Txt style={[s.small, centred, { marginTop: 14 }]}>
        {T(Platform.OS === 'ios' ? 'chipWhereIos' : 'chipWhereAndroid')}{' '}
        {T(doc === 'passport' ? 'chipWherePassport' : 'chipWhereCard')}
      </Txt>
      {reading ? (
        <>
          <Txt style={[s.help, { color: palette.mid, textAlign: 'center' }]}>
            {T(waiting ? 'chipWaiting' : 'chipReading')}
          </Txt>
          <View
            accessibilityRole="progressbar"
            style={{
              alignSelf: 'stretch',
              height: 6,
              borderRadius: 3,
              marginTop: 20,
              backgroundColor: palette.border,
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                width: `${Math.round(chipProgress(progress) * 100)}%`,
                height: 6,
                backgroundColor: palette.acc,
              }}
            />
          </View>
        </>
      ) : (
        noteLine
      )}
    </Page>
  );
}
