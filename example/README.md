# Example

A whole integration on one screen, and a stand-in for the integrator's
server.

- `server.mjs` opens a session with the **secret key** and hands the app
  `{ sessionId, clientToken, apiUrl }`; it also reads the session back, which
  is where the decision comes from. Never ship the secret key in an app.
- `App.tsx` asks the server for a session, renders `<VerifNerFlow>` with the
  vision-camera adapter, then asks the server for the verdict.

## Run it

1. Create a **test** key in the console (Clés API). Test keys never store
   images and never draw on the wallet.
2. Start the server:

   ```sh
   VERIFNER_API_KEY=vn_test_… VERIFNER_API_URL=https://api.verifner.com node example/server.mjs
   ```

3. In a React Native app (0.74 or newer) with the peer dependencies installed
   (see the main README), use `App.tsx` as the root component, with its
   imports pointed at `@verifner/react-native`. On the Android emulator the
   server is `http://10.0.2.2:3000`; on a phone, use your machine's address on
   the local network.

Try camera and crop changes on a physical device: emulators do not exercise
the quality gate or the crop. Use synthetic or specimen documents, never a
real person's ID, and keep screenshots of real documents out of issues.
