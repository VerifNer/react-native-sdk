// Nafa, a fictional fintech, verifies its users with VerifNer:
//   1. the server opens a session with the secret key (server/server.mjs);
//   2. the app shows <VerifNerFlow> with that session, in Nafa's colours;
//   3. VerifNer sends the verdict to the server's webhook, which updates the
//      account, and the app follows the account live.
// The developer panel shows each step as it happens.
import {
  Inter_400Regular,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { JetBrainsMono_400Regular } from '@expo-google-fonts/jetbrains-mono';
import {
  SpaceGrotesk_500Medium,
  SpaceGrotesk_700Bold,
} from '@expo-google-fonts/space-grotesk';
import { VerifNerFlow, type NfcPolicy } from '@verifner/react-native';
import { visionCamera } from '@verifner/react-native/vision-camera';
import { File } from 'expo-file-system';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { View } from 'react-native';
import {
  SafeAreaProvider,
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import {
  openSession,
  resetAccount,
  submitted,
  type Scenario,
  type Session,
} from './src/api';
import { DevPanel } from './src/components/DevPanel';
import { Home } from './src/screens/Home';
import { C, flowAppearance } from './src/theme';
import { useServer } from './src/useServer';

export default function App() {
  const [fonts] = useFonts({
    Inter_400Regular,
    Inter_600SemiBold,
    Inter_700Bold,
    SpaceGrotesk_500Medium,
    SpaceGrotesk_700Bold,
    JetBrainsMono_400Regular,
  });
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      {fonts ? <Nafa /> : <View style={{ flex: 1, backgroundColor: C.bg }} />}
    </SafeAreaProvider>
  );
}

function Nafa() {
  const insets = useSafeAreaInsets();
  const server = useServer();
  const [session, setSession] = useState<Session | null>(null);
  const [scenario, setScenario] = useState<Scenario | null>(null);
  // The chip is read when the phone can (built with the reader, docs/nfc.md).
  const [nfc, setNfc] = useState<NfcPolicy>('optional');
  const [devOpen, setDevOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function verify() {
    setStarting(true);
    setError(null);
    try {
      setSession(await openSession(scenario));
    } catch (e) {
      setError(
        'Impossible d’ouvrir une session. Le serveur de démo a-t-il une clé de test ?'
      );
      server.addLocal('Session refusée par le serveur', String(e));
    } finally {
      setStarting(false);
    }
  }

  if (session) {
    return (
      <VerifNerFlow
        sessionId={session.sessionId}
        clientToken={session.clientToken}
        apiUrl={session.apiUrl}
        camera={visionCamera}
        lang="fr"
        theme="dark"
        nfc={nfc}
        // Nafa's colours and fonts (src/theme.ts).
        appearance={flowAppearance}
        // The flow deletes each photo it wrote as soon as it is done with it.
        removeFile={(uri) => new File(uri).delete()}
        style={{
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
          backgroundColor: C.bg,
        }}
        // Only "the photos went through": the verdict reaches the server by
        // webhook, and the account follows it.
        onComplete={() => void submitted(session.sessionId).catch(() => {})}
        onError={(e) => server.addLocal('Erreur dans le parcours', e.code)}
        onExit={() => setSession(null)}
      />
    );
  }

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: C.bg }}
      edges={['top', 'bottom']}
    >
      <Home
        status={server.account?.status ?? null}
        online={server.online}
        starting={starting}
        error={error}
        onVerify={() => void verify()}
        onOpenDev={() => setDevOpen(true)}
      />
      <DevPanel
        visible={devOpen}
        onClose={() => setDevOpen(false)}
        online={server.online}
        api={server.api}
        webhook={server.webhook}
        log={server.log}
        scenario={scenario}
        onScenario={setScenario}
        nfc={nfc}
        onNfc={setNfc}
        onReset={() => void resetAccount().catch(() => {})}
      />
    </SafeAreaView>
  );
}
