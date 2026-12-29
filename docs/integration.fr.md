# Guide d'intégration

[← README](../README.fr.md) · [English](integration.md) · **Français**

D'une clé de test aux vérifications en production : votre serveur ouvre une
session, votre application affiche le parcours, votre serveur lit la
décision. Toutes les options sont dans la [référence](reference.fr.md).

1. [Votre serveur ouvre une session](#étape-1--votre-serveur-ouvre-une-session)
2. [Installer le SDK](#étape-2--installer-le-sdk)
3. [Autoriser la caméra](#étape-3--autoriser-la-caméra)
4. [Afficher le parcours](#étape-4--afficher-le-parcours)
5. [Votre serveur lit la décision](#étape-5--votre-serveur-lit-la-décision)
6. [Tester sur un vrai téléphone](#étape-6--tester-sur-un-vrai-téléphone)
7. [Passer en production](#étape-7--passer-en-production)

[Dépannage](#dépannage)

## Avant de commencer

| Il vous faut | Remarques |
|---|---|
| Un compte VerifNer et une **clé de test** (`vn_test_…`) | Console → Clés API. Une clé de test ne conserve aucune image et n'est jamais facturée |
| Un serveur que vous contrôlez | Dans le langage de votre choix. Il détient la clé secrète et parle à l'API VerifNer |
| Une application React Native 0.74 ou plus récente | React Native seul, ou Expo avec un **development build**. Expo Go ne peut pas charger la bibliothèque de caméra |
| Un vrai téléphone pour les tests | Les simulateurs n'ont pas de caméra utilisable pour un document |

Versions prises en charge : [configuration requise](../README.fr.md#configuration-requise).

## Étape 1 : votre serveur ouvre une session

Ajoutez une route à votre serveur. Votre application l'appelle quand un
client commence une vérification.

```js
// POST /kyc/session  → { sessionId, clientToken }
app.post('/kyc/session', async (req, res) => {
  const r = await fetch('https://api.verifner.com/v1/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.VERIFNER_API_KEY}`, // vn_test_… ou vn_live_…
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      reference: req.user.id, // votre identifiant pour ce client, renvoyé tel quel
      // document_type: 'cni' | 'passport'  (facultatif : sinon la personne choisit)
    }),
  });
  if (!r.ok) return res.status(502).json({ error: 'session impossible à ouvrir' });
  const s = await r.json();
  // Gardez s.id avec le client : c'est ce qui permet de retrouver le verdict.
  await db.kyc.insert({ userId: req.user.id, sessionId: s.id, status: 'pending' });
  res.json({ sessionId: s.id, clientToken: s.client_token });
});
```

- Protégez cette route comme les autres routes de votre application (le
  client est connecté).
- Une session dure **15 minutes** et accepte **un seul** envoi réussi.
  Ouvrez-en une nouvelle à chaque tentative ; ne conservez et ne réutilisez
  jamais un `client_token`.
- N'envoyez à l'application **que** l'`id` et le `client_token`. La clé
  elle-même ne quitte jamais le serveur.

## Étape 2 : installer le SDK

**React Native CLI**

```sh
npm install @verifner/react-native react-native-vision-camera@^4.6 \
  react-native-svg
cd ios && pod install
```

**Expo** (un development build : Expo Go ne peut pas charger la bibliothèque
de caméra)

```sh
npx expo install @verifner/react-native react-native-vision-camera \
  react-native-svg
```

| Paquet | Rôle |
|---|---|
| `react-native-vision-camera` ^4.6 | La caméra. Toute autre bibliothèque de caméra se branche avec un [petit adaptateur](reference.fr.md#une-autre-bibliothèque-de-caméra) |
| `react-native-svg` ≥ 15 | Icônes et illustrations |

## Étape 3 : autoriser la caméra

**Expo.** Ajoutez le plugin de configuration du SDK à `app.json` ; il écrit
l'autorisation de la caméra pour les deux plateformes et intègre la police de
VerifNer, Figtree :

```json
{
  "expo": {
    "plugins": ["@verifner/react-native"]
  }
}
```

Puis `npx expo prebuild` et lancez un development build (`npx expo run:android`,
`npx expo run:ios`). Les options du plugin :

| Option | Par défaut | Description |
|---|---|---|
| `cameraPermission` | Une phrase en français | Le texte qu'iOS affiche à la première ouverture de la caméra |
| `nfc` | `false` | `true`, ou `{ "usageDescription": "…" }`, active le [lecteur de puce NFC](nfc.md) (en anglais) et écrit sa configuration |
| `font` | `true` | Intègre Figtree (Regular et Medium, depuis `assets/fonts` du paquet) : copiée dans `ios/<VotreApp>/` comme ressource listée dans `UIAppFonts`, et dans `android/app/src/main/assets/fonts/`. Le parcours l'utilise quand votre application ne donne pas sa propre police. `false` n'intègre rien et le parcours prend la police du système ; mettez-le aussi si votre application intègre déjà des fichiers nommés `Figtree-Regular.ttf` ou `Figtree-Medium.ttf` |

```json
["@verifner/react-native", { "cameraPermission": "La caméra photographie votre pièce et votre visage." }]
```

Le plugin de configuration de vision-camera n'est pas nécessaire. Si vous le
gardez, mettez `"enableMicrophonePermission": false` : le parcours
n'enregistre jamais de son.

**React Native CLI.** iOS, dans `ios/<VotreApp>/Info.plist` :

```xml
<key>NSCameraUsageDescription</key>
<string>Nous utilisons la caméra pour photographier votre pièce d'identité et prendre un selfie.</string>
```

Android, dans `android/app/src/main/AndroidManifest.xml` :

```xml
<uses-permission android:name="android.permission.CAMERA" />
```

Le SDK demande lui-même l'autorisation à la personne, à la première
ouverture de la caméra. Recompilez l'application après ces changements.

Sans Expo, le parcours utilise la police du système. Pour la police Figtree
de VerifNer, liez à votre application les deux fichiers de
`node_modules/@verifner/react-native/assets/fonts/` (par exemple avec
`react-native-asset`) et passez `appearance={{ fonts: 'figtree' }}` : le
parcours ne peut pas savoir seul qu'une application sans Expo les a, et iOS
signale comme une erreur une police qu'il n'a pas.

## Étape 4 : afficher le parcours

Un seul écran : demandez une session à votre serveur, puis affichez
`<VerifNerFlow>` avec elle. Copiez-le, en remplaçant `api` par votre propre
client HTTP et `navigation` par votre routeur.

```tsx
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { VerifNerFlow } from '@verifner/react-native';
import { visionCamera } from '@verifner/react-native/vision-camera';

type Session = { sessionId: string; clientToken: string };
type Props = { navigation: { replace(screen: string): void; goBack(): void } };

export function KycScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const [session, setSession] = useState<Session | null>(null);
  const [failed, setFailed] = useState(false);

  // 1. Demandez une session à VOTRE serveur (étape 1).
  useEffect(() => {
    api
      .post('/kyc/session')
      .then((r) => setSession(r.data))
      .catch(() => setFailed(true));
  }, []);

  if (failed) return <Text>Impossible de démarrer la vérification.</Text>;
  if (!session) return <ActivityIndicator />;

  // 2. Passez-la au parcours. Le SDK fait le reste.
  return (
    <VerifNerFlow
      sessionId={session.sessionId}
      clientToken={session.clientToken}
      apiUrl="https://api.verifner.com"
      camera={visionCamera}
      lang="fr"
      // Garde le contenu hors des barres d'état et de navigation.
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
      // Les photos sont envoyées. Affichez un écran d'attente : le verdict est sur votre serveur.
      onComplete={() => navigation.replace('KycPending')}
      // La personne quitte (bouton fermer, retour Android sur le premier écran).
      onExit={() => navigation.goBack()}
      // Une erreur a été affichée à la personne : pour vos journaux.
      onError={(e) => console.warn('kyc', e.code)}
    />
  );
}
```

Trois points à ne pas manquer :

- **Gardez-le hors des barres du système.** Passez les marges de la zone
  sûre de l'écran en `padding`, comme ci-dessus. Le SDK n'a pas besoin d'une
  bibliothèque pour cela ; l'exemple utilise `react-native-safe-area-context`,
  que la plupart des applications ont déjà (son `SafeAreaProvider` doit
  envelopper votre application une fois, à la racine : voir la
  [mise en place de la bibliothèque](https://github.com/AppAndFlow/react-native-safe-area-context#usage)).
  Sans cette marge, le parcours passe sous les barres d'état et de navigation
  d'Android. Le `SafeAreaView` de React Native ne fait rien sur Android.
- **Donnez tout l'écran au parcours.** Il remplit son parent (`flex: 1`) ; ne
  le placez ni dans une vue défilante, ni sous votre propre en-tête.
- **`onComplete` veut dire « photos reçues », pas « vérifié ».** Par défaut,
  la personne voit « Vérification envoyée ». Amenez-la sur un écran d'attente
  et laissez votre serveur annoncer le résultat à l'application. `result` vaut
  null quand les photos sont passées mais que la réponse s'est perdue sur le
  réseau : ne comptez pas dessus.

[`example/`](../example/README.md) est une application entière construite ainsi :
un écran de compte dont le badge suit le serveur, le parcours aux couleurs de
l'application, et un serveur qui ouvre les sessions, vérifie la signature du
webhook et met le compte à jour, avec un panneau développeur qui montre chaque
étape.

## Étape 5 : votre serveur lit la décision

Le verdict arrive sur votre serveur, de deux façons possibles. Utilisez le
webhook en production ; lire la session suffit pendant le développement.

**A. Le webhook (recommandé).** Ajoutez un endpoint dans la console
(Webhooks). À chaque verdict, VerifNer envoie un `POST` signé :

```js
app.post('/webhooks/verifner', express.raw({ type: 'application/json' }), async (req, res) => {
  // Vérifiez d'abord l'en-tête VerifNer-Signature : voir le guide des webhooks ci-dessous.
  const event = JSON.parse(req.body);
  if (event.type === 'verification.completed') {
    const v = event.data; // { id, verdict, final_verdict, score, document_type, ... }
    await onVerdict(v.final_verdict ?? v.verdict, v);
  }
  res.sendStatus(200);
});
```

Vérifiez la signature avant de faire confiance au contenu :
[guide des webhooks](https://docs.verifner.com/guides/webhooks).

**B. Lire la session.** Avec l'`id` de session gardé à l'étape 1 :

```js
const r = await fetch(`https://api.verifner.com/v1/sessions/${sessionId}`, {
  headers: { Authorization: `Bearer ${process.env.VERIFNER_API_KEY}` },
});
const s = await r.json();
// s.status : 'pending' | 'completed' | 'expired'
// s.result : null tant que ce n'est pas terminé, puis { verdict, final_verdict, score, document_type }
```

**Que faire du verdict :**

| `verdict` | Signification | Ce que vous faites |
|---|---|---|
| `verified` | Tous les contrôles sont passés (score de 0,90 ou plus) | Acceptez le client |
| `review` | Un doute (score de 0,60 à 0,89) | Une personne de votre équipe l'examine dans la console (Sessions). Sa décision arrive dans `final_verdict`, par un second webhook |
| `rejected` | Un contrôle a échoué (score sous 0,60) | Refusez, ou laissez le client réessayer avec une nouvelle session |

Quand `final_verdict` est renseigné, il remplace `verdict`.

## Étape 6 : tester sur un vrai téléphone

Utilisez votre **clé de test**. Rien n'est conservé ni facturé.

1. Démarrez votre serveur avec `VERIFNER_API_KEY=vn_test_…`.
2. Lancez l'application sur un téléphone et ouvrez votre écran de
   vérification. L'écran d'accueil affiche un badge « MODE TEST ».
3. Suivez le parcours : document, selfie, envoi.
4. Vérifiez que votre serveur a reçu le verdict (étape 5), et que la session
   apparaît dans la console, page Sessions, en mode test.

À contrôler avant de considérer l'intégration terminée :

- [ ] Sur Android comme sur iOS, rien ne passe sous la barre d'état ni sous
      la barre de navigation, et « Sécurisé par VerifNer » s'affiche sous le
      bouton.
- [ ] Après chaque photo du document, l'image de relecture montre le document
      qui remplit le cadre.
- [ ] Le selfie est accepté et le parcours arrive à « Vérification envoyée ».
- [ ] Refuser l'accès à la caméra affiche un écran avec un bouton vers les
      réglages du téléphone.
- [ ] Couper le réseau pendant l'envoi propose de réessayer, et le nouvel
      essai fonctionne.
- [ ] Une session laissée ouverte 15 minutes affiche « Session expirée », et
      une nouvelle session fonctionne.
- [ ] Votre serveur décide à partir du webhook ou de la session, jamais de
      `onComplete`.

## Étape 7 : passer en production

1. Dans la console, acceptez les conditions pour ouvrir le mode live
   (propriétaire ou administrateur), et assurez-vous que le portefeuille
   prépayé est approvisionné si votre formule le demande.
2. Créez une **clé live** (`vn_live_…`) et mettez-la sur votre serveur à la
   place de la clé de test. Rien ne change dans l'application.
3. Faites pointer votre endpoint de webhook de production vers votre serveur
   de production.
4. Faites une vraie vérification de bout en bout avant d'ouvrir à vos
   clients.

En mode live, une vérification avec un portefeuille vide est refusée avant
tout traitement (`insufficient_balance`) ; la personne voit « Service
momentanément indisponible ».

## Dépannage

| Ce que vous voyez | Cause | Solution |
|---|---|---|
| Le parcours passe sous l'heure, ou son bouton sous la barre de navigation (Android) | Le parcours n'a pas reçu la zone sûre de l'écran | Passez les marges de la zone sûre en `padding` (étape 4) |
| L'application plante ou affiche un écran rouge à l'ouverture de la caméra, dans Expo Go | Expo Go ne peut pas charger le code natif de la caméra | Utilisez un development build (`npx expo prebuild`, puis lancez-le) |
| « Caméra inaccessible » dès l'ouverture | Autorisation absente de `Info.plist` ou du manifeste, ou application non recompilée | Étape 3, puis recompilez |
| « Session expirée » dès le premier écran | La session a plus de 15 minutes, ou a déjà servi | Ouvrez une nouvelle session à chaque tentative (étape 1) ; n'en réutilisez jamais |
| `session_invalid` dans `onError` | Mauvais `sessionId` ou `clientToken`, ou `apiUrl` pointe vers un autre environnement que la clé | Transmettez à l'application exactement ce que `POST /v1/sessions` a renvoyé, et utilisez la même API des deux côtés |
| « Pas de connexion » alors que le téléphone est en ligne | L'application n'atteint pas `apiUrl` (adresse locale, `http://` simple bloqué par le système) | Utilisez `https://api.verifner.com`. Pour une API locale sur Android : `adb reverse`, et n'autorisez le trafic non chiffré qu'en debug |
| Le verdict n'arrive jamais sur votre serveur | Pas d'endpoint de webhook pour ce mode, ou il répond par une erreur | Console → Webhooks : vérifiez l'endpoint et son journal d'envois. Les endpoints de test et de live sont distincts |
| « Service momentanément indisponible » | Clé live et portefeuille vide (`insufficient_balance`) | Rechargez dans la console (Portefeuille) |
| Jest échoue dans votre application sur un `import` dans `@verifner/react-native` | Le paquet est livré en modules ES | Ajoutez-le à `transformIgnorePatterns`, par exemple `node_modules/(?!(react-native\|@react-native\|@verifner)/)` |

Toujours bloqué ? La page Journaux de la console liste chaque appel fait par
votre clé et vos sessions, avec son code d'erreur.
