// The account screen. Everything on it comes from the server: the app never
// decides that someone is verified.
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SERVER_URL, type AccountStatus } from '../api';
import { Button, Icon, StatusBadge, T } from '../components/ui';
import { C, F } from '../theme';

interface Props {
  status: AccountStatus | null;
  online: boolean;
  starting: boolean;
  error: string | null;
  onVerify: () => void;
  onOpenDev: () => void;
}

export function Home({
  status,
  online,
  starting,
  error,
  onVerify,
  onOpenDev,
}: Props) {
  const verified = status === 'verified';
  const canStart = status === 'unverified' || status === 'rejected';
  return (
    <View style={s.root}>
      <ScrollView contentContainerStyle={s.scroll}>
        <View style={s.header}>
          <T style={s.logo}>
            nafa<T style={[s.logo, { color: C.accent }]}>.</T>
          </T>
          {status ? <StatusBadge status={status} /> : null}
        </View>

        <View style={s.card}>
          <View style={s.cardTop}>
            <T style={s.muted}>Solde</T>
            {!verified ? <T style={s.limited}>Compte limité</T> : null}
          </View>
          <T style={s.balance}>
            125 000 <T style={s.currency}>FCFA</T>
          </T>
          {verified ? (
            <View style={s.actions}>
              <Button label="Envoyer" onPress={() => {}} style={s.flex} />
              <Button
                label="Retirer"
                kind="outline"
                onPress={() => {}}
                style={s.flex}
              />
            </View>
          ) : null}
        </View>

        {verified ? (
          <View style={s.section}>
            <T style={s.h1}>Tout est débloqué</T>
            <Row
              icon="send"
              title="Virements"
              sub="Vers un compte ou un numéro"
            />
            <Row
              icon="cash"
              title="Retrait en agence"
              sub="Avec votre pièce d’identité"
            />
            <Row
              icon="card"
              title="Carte virtuelle"
              sub="Pour payer en ligne"
            />
          </View>
        ) : (
          <View style={s.section}>
            <T style={s.h1}>Activez votre compte</T>
            <Step state="done" title="Numéro de téléphone confirmé" />
            <Step
              state={
                status === 'pending' || status === 'review'
                  ? 'busy'
                  : status === 'rejected'
                    ? 'failed'
                    : 'current'
              }
              number={2}
              title="Vérifier votre identité"
              sub={
                status === 'pending'
                  ? 'Envoyée. Votre compte se met à jour dès que la réponse arrive.'
                  : status === 'review'
                    ? 'Un membre de l’équipe examine vos documents.'
                    : status === 'rejected'
                      ? 'Nous n’avons pas pu confirmer votre identité. Vous pouvez réessayer.'
                      : 'Une pièce d’identité et un selfie'
              }
            />
            <Step
              state="todo"
              number={3}
              title="Virements et carte débloqués"
            />
          </View>
        )}
      </ScrollView>

      <View style={s.foot}>
        {!online ? (
          <View style={s.offline}>
            <Icon name="alert" color={C.bad} size={16} />
            <T style={s.offlineText}>
              Serveur de démo injoignable : {SERVER_URL}
            </T>
          </View>
        ) : null}
        {error ? <T style={s.error}>{error}</T> : null}
        {canStart ? (
          <Button
            label={
              status === 'rejected' ? 'Réessayer' : 'Vérifier mon identité'
            }
            onPress={onVerify}
            busy={starting}
            disabled={!online}
          />
        ) : null}
        <Button
          label="Mode test · Panneau développeur"
          kind="ghost"
          onPress={onOpenDev}
        />
      </View>
    </View>
  );
}

function Step({
  state,
  number,
  title,
  sub,
}: {
  state: 'done' | 'current' | 'busy' | 'failed' | 'todo';
  number?: number;
  title: string;
  sub?: string;
}) {
  return (
    <View style={s.step}>
      {state === 'done' ? (
        <View style={[s.dot, { backgroundColor: C.okBg }]}>
          <Icon name="check" color={C.ok} size={16} />
        </View>
      ) : state === 'busy' ? (
        <View style={[s.dot, { backgroundColor: C.infoBg }]}>
          <ActivityIndicator size="small" color={C.info} />
        </View>
      ) : state === 'failed' ? (
        <View style={[s.dot, { backgroundColor: C.badBg }]}>
          <Icon name="close" color={C.bad} size={15} />
        </View>
      ) : (
        <View
          style={[
            s.dot,
            s.ring,
            { borderColor: state === 'current' ? C.accent : '#333842' },
          ]}
        >
          <T
            style={[s.num, { color: state === 'current' ? C.accent : C.soft }]}
          >
            {number}
          </T>
        </View>
      )}
      <View style={s.flex}>
        <T
          style={[
            s.stepTitle,
            state === 'done' && {
              color: C.mid,
              textDecorationLine: 'line-through',
            },
            state === 'todo' && { color: C.soft, fontFamily: F.regular },
          ]}
        >
          {title}
        </T>
        {sub ? <T style={s.sub}>{sub}</T> : null}
      </View>
    </View>
  );
}

function Row({
  icon,
  title,
  sub,
}: {
  icon: 'send' | 'cash' | 'card';
  title: string;
  sub: string;
}) {
  return (
    <View style={s.step}>
      <View style={[s.dot, { backgroundColor: C.surface, borderRadius: 10 }]}>
        <Icon name={icon} color={C.accent} size={16} />
      </View>
      <View style={s.flex}>
        <T style={s.stepTitle}>{title}</T>
        <T style={s.sub}>{sub}</T>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  scroll: { padding: 20, paddingTop: 12, gap: 22 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  logo: { fontFamily: F.display, fontSize: 24, letterSpacing: -0.4 },
  card: {
    backgroundColor: C.surface,
    borderColor: C.border,
    borderWidth: 1,
    borderRadius: 20,
    padding: 20,
    gap: 14,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  muted: { color: C.mid, fontSize: 13 },
  limited: {
    color: C.accent,
    borderColor: C.accent,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    fontSize: 12,
    fontFamily: F.medium,
  },
  balance: { fontFamily: F.display, fontSize: 36, letterSpacing: -1 },
  currency: { fontFamily: F.displayMedium, fontSize: 18, color: C.mid },
  actions: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  section: { gap: 4 },
  h1: {
    fontFamily: F.display,
    fontSize: 22,
    letterSpacing: -0.3,
    marginBottom: 8,
  },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
  },
  dot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: { borderWidth: 2 },
  num: { fontFamily: F.bold, fontSize: 13 },
  stepTitle: { fontFamily: F.medium, fontSize: 15 },
  sub: { color: C.mid, fontSize: 13, marginTop: 2, lineHeight: 18 },
  foot: { paddingHorizontal: 20, paddingBottom: 8, gap: 10 },
  offline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: C.badBg,
    borderRadius: 12,
    padding: 12,
  },
  offlineText: { color: C.text, fontSize: 13, flex: 1 },
  error: { color: C.bad, fontSize: 13, textAlign: 'center' },
});
