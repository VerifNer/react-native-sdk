// A whole integration in one screen: ask your server for a session, run the
// flow, then ask your server for the verdict. Drop it into any React Native
// app that has the peer dependencies installed (see the README).
//
// Android emulator: the host machine is 10.0.2.2, not localhost.
import { useState } from 'react';
import { ActivityIndicator, Button, Text, View } from 'react-native';
// Not React Native's own SafeAreaView, which does nothing on Android: since
// Android 15 apps draw edge to edge, and the flow would sit under the status
// and navigation bars.
import {
  SafeAreaProvider,
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { VerifNerFlow, type VerificationResult } from '../src';
import { visionCamera } from '../src/adapters/vision-camera';

const SERVER = 'http://10.0.2.2:3000';

type Session = { sessionId: string; clientToken: string; apiUrl: string };

export default function App() {
  return (
    <SafeAreaProvider>
      <Demo />
    </SafeAreaProvider>
  );
}

function Demo() {
  const insets = useSafeAreaInsets();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  async function start() {
    setLoading(true);
    setDone(null);
    try {
      const r = await fetch(`${SERVER}/kyc/session`, { method: 'POST' });
      setSession((await r.json()) as Session);
    } finally {
      setLoading(false);
    }
  }

  async function finish(result: VerificationResult | null) {
    // The result in the app is for display; your server decides. It is null
    // when the photos went through but the answer was lost on the network.
    const r = await fetch(`${SERVER}/kyc/session/${session!.sessionId}`);
    const s = (await r.json()) as {
      status: string;
      result: { verdict: string } | null;
    };
    setDone(`${result?.id ?? 'sent'}: ${s.result?.verdict ?? s.status}`);
  }

  if (session && !done) {
    return (
      <VerifNerFlow
        // The flow paints its own background behind the system bars and
        // keeps its content clear of them.
        style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
        sessionId={session.sessionId}
        clientToken={session.clientToken}
        apiUrl={session.apiUrl}
        camera={visionCamera}
        // Reads the document's chip after the photos, when the app was
        // built with the NFC reader (docs/nfc.md); otherwise nothing changes.
        nfc
        lang="fr"
        onComplete={(r) => void finish(r)}
        onError={(e) => console.warn('verifner', e.code)}
        onStep={(s) => console.log('step', s)}
        onExit={() => setSession(null)}
      />
    );
  }
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 16,
          padding: 24,
        }}
      >
        {done ? <Text>{done}</Text> : null}
        {loading ? (
          <ActivityIndicator />
        ) : (
          <Button title="Vérifier mon identité" onPress={() => void start()} />
        )}
      </View>
    </SafeAreaView>
  );
}
