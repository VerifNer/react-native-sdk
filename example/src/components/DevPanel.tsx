// What a developer wants to see during a demo: where the verification is,
// what the server received, and a way to try each outcome.
import type { NfcPolicy } from '@verifner/react-native';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  SERVER_URL,
  type LogEntry,
  type Scenario,
  type ServerState,
} from '../api';
import { C, F } from '../theme';
import { Button, Icon, T } from './ui';

interface Props {
  visible: boolean;
  onClose: () => void;
  online: boolean;
  api: string | null;
  webhook: ServerState['webhook'] | null;
  log: LogEntry[];
  scenario: Scenario | null;
  onScenario: (s: Scenario | null) => void;
  nfc: NfcPolicy;
  onNfc: (n: NfcPolicy) => void;
  onReset: () => void;
}

const SCENARIOS: { code: Scenario | null; label: string }[] = [
  { code: null, label: 'Photos réelles' },
  { code: 'verified', label: 'Vérifiée' },
  { code: 'review', label: 'En revue' },
  { code: 'rejected', label: 'Refusée' },
  { code: 'expired', label: 'Pièce expirée' },
  { code: 'face_mismatch', label: 'Autre visage' },
];

const NFC: { code: NfcPolicy; label: string }[] = [
  { code: 'off', label: 'Désactivée' },
  { code: 'optional', label: 'Optionnelle' },
  { code: 'required', label: 'Obligatoire' },
];

const ACTOR = {
  server: { label: 'Serveur', color: C.accent },
  app: { label: 'App', color: C.info },
  verifner: { label: 'VerifNer', color: C.ok },
} as const;

const time = (iso: string) => new Date(iso).toTimeString().slice(0, 8);

/** Where the latest attempt is, read from the timeline since its session opened. */
function progress(log: LogEntry[]) {
  const sorted = [...log].sort((a, b) => a.at.localeCompare(b.at));
  let from = -1;
  sorted.forEach((e, i) => {
    if (e.title === 'Session ouverte') from = i;
  });
  const since = from < 0 ? [] : sorted.slice(from);
  const has = (test: (e: LogEntry) => boolean) => since.some(test);
  const hook = has((e) => e.actor === 'verifner' && e.title.endsWith('reçu'));
  const updated = has((e) => e.title.startsWith('Compte mis à jour'));
  return {
    app: has(
      (e) => e.title === 'Photos envoyées' || e.title === 'Parcours terminé'
    ),
    verifner: hook || updated,
    webhook: hook,
    account: updated,
  };
}

export function DevPanel(p: Props) {
  const insets = useSafeAreaInsets();
  const done = progress(p.log);
  const newest = [...p.log].sort((a, b) => b.at.localeCompare(a.at));
  const lastEvent = newest.find((e) => e.json);
  return (
    <Modal
      visible={p.visible}
      animationType="slide"
      transparent
      onRequestClose={p.onClose}
    >
      <Pressable
        style={s.backdrop}
        onPress={p.onClose}
        accessibilityLabel="Fermer le panneau"
      />
      <View style={[s.sheet, { paddingBottom: insets.bottom + 12 }]}>
        <View style={s.handle} />
        <View style={s.head}>
          <T style={s.title}>Panneau développeur</T>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fermer"
            onPress={p.onClose}
            style={s.close}
          >
            <Icon name="close" color={C.mid} size={20} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={s.body}>
          <View style={s.pipeline}>
            <Node icon="phone" label="App" on={done.app} />
            <Node icon="shield" label="VerifNer" on={done.verifner} />
            <Node icon="arrow" label="Webhook" on={done.webhook} />
            <Node icon="user" label="Compte" on={done.account} />
          </View>

          <View style={s.box}>
            <Line
              k="Serveur"
              v={`${SERVER_URL} · ${p.online ? 'connecté' : 'injoignable'}`}
              ok={p.online}
            />
            <Line k="API" v={p.api ?? '…'} />
            <Line
              k="Webhooks"
              v={
                p.webhook?.mode === 'registered'
                  ? `endpoint enregistré : ${p.webhook.url}`
                  : p.webhook?.mode === 'forward'
                    ? 'renvoyés par la CLI (verifner listen --forward)'
                    : 'aucun : lancez verifner listen --forward (voir le README)'
              }
              ok={p.webhook ? p.webhook.mode !== 'none' : undefined}
            />
          </View>

          <T style={s.label}>Scénario de la prochaine vérification</T>
          <View style={s.chips}>
            {SCENARIOS.map((sc) => {
              const on = p.scenario === sc.code;
              return (
                <Pressable
                  key={sc.label}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  onPress={() => p.onScenario(sc.code)}
                  style={[s.chip, on && s.chipOn]}
                >
                  <T style={[s.chipText, on && s.chipTextOn]}>{sc.label}</T>
                </Pressable>
              );
            })}
          </View>
          <T style={s.hint}>
            {p.scenario
              ? 'Clé de test : n’importe quelle photo suffit, le verdict est fixé par le scénario.'
              : 'Les photos sont vraiment analysées. Utilisez un spécimen, jamais la pièce d’une vraie personne.'}
          </T>

          <T style={s.label}>Lecture de la puce (NFC)</T>
          <View style={s.chips}>
            {NFC.map((n) => {
              const on = p.nfc === n.code;
              return (
                <Pressable
                  key={n.code}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  onPress={() => p.onNfc(n.code)}
                  style={[s.chip, on && s.chipOn]}
                >
                  <T style={[s.chipText, on && s.chipTextOn]}>{n.label}</T>
                </Pressable>
              );
            })}
          </View>
          <T style={s.hint}>
            {p.nfc === 'required'
              ? 'Pas de puce, pas de vérification : un téléphone sans NFC s’arrête.'
              : p.nfc === 'optional'
                ? 'Passeport et carte biométrique : la puce est lue si le téléphone peut, sinon on continue sans.'
                : 'Photos seulement.'}
          </T>

          <T style={s.label}>Ce qui s’est passé</T>
          <View style={s.timeline}>
            {newest.length === 0 ? (
              <T style={s.hint}>Rien pour l’instant.</T>
            ) : null}
            {newest.slice(0, 30).map((e) => (
              <View key={`${e.actor}${e.seq}`} style={s.entry}>
                <T style={s.time}>{time(e.at)}</T>
                <View
                  style={[
                    s.actorDot,
                    { backgroundColor: ACTOR[e.actor].color },
                  ]}
                />
                <View style={s.flex}>
                  <T style={s.entryTitle}>
                    <T style={[s.actor, { color: ACTOR[e.actor].color }]}>
                      {ACTOR[e.actor].label}{' '}
                    </T>
                    {e.title}
                  </T>
                  {e.detail ? <T style={s.entryDetail}>{e.detail}</T> : null}
                </View>
              </View>
            ))}
          </View>

          {lastEvent ? (
            <>
              <T style={s.label}>Dernier événement reçu</T>
              <ScrollView horizontal style={s.code}>
                <T style={s.json}>{JSON.stringify(lastEvent.json, null, 2)}</T>
              </ScrollView>
            </>
          ) : null}

          <Button
            label="Remettre le compte à zéro"
            kind="outline"
            onPress={p.onReset}
            style={s.reset}
          />
        </ScrollView>
      </View>
    </Modal>
  );
}

function Node({
  icon,
  label,
  on,
}: {
  icon: 'phone' | 'shield' | 'arrow' | 'user';
  label: string;
  on: boolean;
}) {
  return (
    <View
      style={s.node}
      accessible
      accessibilityLabel={`${label} : ${on ? 'fait' : 'en attente'}`}
    >
      <View style={[s.nodeIcon, { backgroundColor: on ? C.okBg : C.surface }]}>
        <Icon name={icon} color={on ? C.ok : C.soft} size={18} />
      </View>
      <T style={[s.nodeLabel, { color: on ? C.text : C.soft }]}>{label}</T>
    </View>
  );
}

function Line({
  k,
  v,
  ok,
}: {
  k: string;
  v: string;
  ok?: boolean | undefined;
}) {
  return (
    <View style={s.line}>
      <T style={s.lineKey}>{k}</T>
      <T style={[s.lineVal, ok === false && { color: C.bad }]}>{v}</T>
    </View>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: {
    maxHeight: '88%',
    backgroundColor: C.surface2,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderColor: C.border,
    borderWidth: 1,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#39424c',
    marginTop: 10,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 6,
  },
  title: { fontFamily: F.display, fontSize: 18 },
  close: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { paddingHorizontal: 18, paddingBottom: 12, gap: 12 },
  pipeline: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  node: { alignItems: 'center', gap: 6, flex: 1 },
  nodeIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nodeLabel: { fontSize: 12, fontFamily: F.medium },
  box: { backgroundColor: C.bg, borderRadius: 12, padding: 12, gap: 8 },
  line: { gap: 2 },
  lineKey: {
    fontSize: 11,
    color: C.soft,
    fontFamily: F.medium,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  lineVal: { fontSize: 13, color: C.mid },
  label: { fontFamily: F.medium, fontSize: 13, color: C.mid, marginTop: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: '#333842',
    borderRadius: 999,
    paddingHorizontal: 12,
    minHeight: 36,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: C.accent, borderColor: C.accent },
  chipText: { fontSize: 13, fontFamily: F.medium },
  chipTextOn: { color: C.onAccent },
  hint: { fontSize: 12, color: C.soft, lineHeight: 17 },
  timeline: { gap: 10 },
  entry: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  time: {
    fontFamily: F.mono,
    fontSize: 11,
    color: C.soft,
    width: 58,
    marginTop: 2,
  },
  actorDot: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
  flex: { flex: 1 },
  entryTitle: { fontSize: 13 },
  actor: { fontFamily: F.medium, fontSize: 13 },
  entryDetail: { fontSize: 12, color: C.soft, marginTop: 2 },
  code: {
    backgroundColor: C.code,
    borderRadius: 12,
    padding: 12,
    maxHeight: 260,
  },
  json: { fontFamily: F.mono, fontSize: 11.5, lineHeight: 17, color: C.mid },
  reset: { marginTop: 8 },
});
