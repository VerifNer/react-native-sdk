# @verifner/react-native

[![npm](https://img.shields.io/npm/v/@verifner/react-native)](https://www.npmjs.com/package/@verifner/react-native)
[![CI](https://github.com/VerifNer/react-native-sdk/actions/workflows/ci.yml/badge.svg)](https://github.com/VerifNer/react-native-sdk/actions/workflows/ci.yml)
[![Licence : MIT](https://img.shields.io/badge/licence-MIT-blue)](./LICENSE)

[English](./README.md) · **Français**

> **Alpha.** L'API peut encore changer avant la 0.1.0 : lisez le
> [journal des modifications](./CHANGELOG.md) (en anglais) avant de mettre à
> jour, et voyez [Ce que l'alpha ne fait pas encore](#ce-que-lalpha-ne-fait-pas-encore).

Capture d'identité guidée pour l'API de vérification VerifNer, dans une
application React Native : recto du document (et verso pour une CNI), selfie,
contrôle de qualité en direct, compression pour la 3G, envoi avec un jeton
client de courte durée. C'est l'équivalent React Native de
[`@verifner/web`](https://docs.verifner.com/guides/web-sdk) : même parcours,
mêmes écrans, mêmes textes en français et en anglais.

## Sommaire

- [Comment ça marche](#comment-ça-marche)
- [Avant de commencer](#avant-de-commencer) et [configuration requise](#configuration-requise)
- **L'intégration, étape par étape**
  1. [Votre serveur ouvre une session](#étape-1--votre-serveur-ouvre-une-session)
  2. [Installer le SDK](#étape-2--installer-le-sdk)
  3. [Autoriser la caméra](#étape-3--autoriser-la-caméra)
  4. [Afficher le parcours](#étape-4--afficher-le-parcours)
  5. [Votre serveur lit la décision](#étape-5--votre-serveur-lit-la-décision)
  6. [Tester sur un vrai téléphone](#étape-6--tester-sur-un-vrai-téléphone)
  7. [Passer en production](#étape-7--passer-en-production)
- [Dépannage](#dépannage)
- Référence : [propriétés](#propriétés), [couleurs et polices](#vos-couleurs-et-vos-polices), [galerie](#galerie),
  [erreurs](#erreurs-affichées-dans-lapplication),
  [utilisation sans interface](#utilisation-sans-interface),
  [une autre bibliothèque de caméra](#une-autre-bibliothèque-de-caméra),
  [lecture de la puce NFC](#lecture-de-la-puce-nfc-facultatif)
- [Données et vie privée](#données-et-vie-privée)
- [Ce que le SDK fait pour vous](#ce-que-le-sdk-fait-pour-vous) ·
  [Ce que l'alpha ne fait pas encore](#ce-que-lalpha-ne-fait-pas-encore)

## Comment ça marche

Trois acteurs, et une règle : **la clé secrète reste sur votre serveur**.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/how-it-works.fr-dark.svg">
  <img src="docs/assets/how-it-works.fr.svg" width="640" alt="Votre application demande une session à votre serveur ; votre serveur l'ouvre avec sa clé secrète et donne à l'application un identifiant de session et un jeton client ; l'application envoie les photos, le selfie et la puce à VerifNer avec ce jeton ; VerifNer envoie le verdict à votre serveur par webhook.">
</picture>

1. Votre **serveur** ouvre une session avec votre clé secrète et reçoit un
   `id` de session et un `client_token`.
2. Votre **application** passe ces deux valeurs à `<VerifNerFlow>`. Le SDK
   guide la personne (document, selfie), contrôle les photos et les envoie.
3. VerifNer répond par un verdict : `verified`, `review` ou `rejected`.
4. Votre **serveur** lit ce verdict dans le webhook ou avec
   `GET /v1/sessions/:id`, et décide de la suite pour le client.

> **Ne décidez jamais depuis l'application.** Ce que l'application reçoit
> sert à l'affichage : une application modifiée peut afficher n'importe quoi.
> La décision est celle que lit votre serveur.

## Avant de commencer

| Il vous faut | Remarques |
|---|---|
| Un compte VerifNer et une **clé de test** (`vn_test_…`) | Console → Clés API. Une clé de test ne conserve aucune image et n'est jamais facturée |
| Un serveur que vous contrôlez | Dans le langage de votre choix. Il détient la clé secrète et parle à l'API VerifNer |
| Une application React Native 0.74 ou plus récente | React Native seul, ou Expo avec un **development build**. Expo Go ne peut pas charger la bibliothèque de caméra |
| Un vrai téléphone pour les tests | Les simulateurs n'ont pas de caméra utilisable pour un document |

### Configuration requise

| | Pris en charge | Testé |
|---|---|---|
| React Native | 0.74 ou plus récent | 0.81, nouvelle architecture (Expo SDK 54) |
| React | 18.2 ou plus récent | 19.1 |
| Android | 7.0 (API 24) ou plus récent | Téléphones Pixel |
| iOS | Le minimum de React Native ; 15.1 ou plus avec le lecteur NFC | Compile ; pas encore lancé sur un iPhone |
| Expo | Development builds. Expo Go ne peut pas charger la bibliothèque de caméra | SDK 54 |
| `react-native-vision-camera` | 4.6 ou plus récent dans la 4.x. La 5 a une autre API | 4.7 |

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

```sh
npm install @verifner/react-native \
  react-native-vision-camera@^4.6 \
  react-native-svg \
  @react-native-community/image-editor \
  react-native-safe-area-context
cd ios && pod install
```

| Paquet | Rôle |
|---|---|
| `react-native-vision-camera` ^4.6 | La caméra. Toute autre bibliothèque de caméra se branche avec un [petit adaptateur](#une-autre-bibliothèque-de-caméra) |
| `react-native-svg` ≥ 15 | Icônes et illustrations |
| `@react-native-community/image-editor` ≥ 4.2 | Recadre la photo sur le cadre et la compresse à environ 300 Ko |
| `react-native-safe-area-context` | Garde le parcours hors des barres d'état et de navigation. La plupart des applications l'ont déjà |

**Expo.** Installez avec `npx expo install`, pour que les versions suivent
votre SDK, et laissez le plugin de configuration de vision-camera écrire
l'autorisation (à la place de l'étape 3) :

```sh
npx expo install @verifner/react-native react-native-vision-camera \
  react-native-svg @react-native-community/image-editor react-native-safe-area-context
```

```json
{
  "expo": {
    "plugins": [
      ["react-native-vision-camera", {
        "cameraPermissionText": "La caméra photographie votre pièce d'identité et votre visage.",
        "enableMicrophonePermission": false
      }]
    ]
  }
}
```

Puis `npx expo prebuild` et lancez un development build (`npx expo run:android`,
`npx expo run:ios`).

## Étape 3 : autoriser la caméra

**iOS**, dans `ios/<VotreApp>/Info.plist` :

```xml
<key>NSCameraUsageDescription</key>
<string>Nous utilisons la caméra pour photographier votre pièce d'identité et prendre un selfie.</string>
```

**Android**, dans `android/app/src/main/AndroidManifest.xml` :

```xml
<uses-permission android:name="android.permission.CAMERA" />
```

Le SDK demande lui-même l'autorisation à la personne, à la première
ouverture de la caméra. Recompilez l'application après ces changements.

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

- **`SafeAreaProvider`** doit envelopper votre application une fois, à la
  racine (voir la
  [mise en place de la bibliothèque](https://github.com/AppAndFlow/react-native-safe-area-context#usage)).
  Sans la marge ci-dessus, le parcours passe sous les barres d'état et de
  navigation d'Android. Le `SafeAreaView` de React Native ne fait rien sur
  Android.
- **Donnez tout l'écran au parcours.** Il remplit son parent (`flex: 1`) ; ne
  le placez ni dans une vue défilante, ni sous votre propre en-tête.
- **`onComplete` veut dire « photos reçues », pas « vérifié ».** Par défaut,
  la personne voit « Vérification envoyée ». Amenez-la sur un écran d'attente
  et laissez votre serveur annoncer le résultat à l'application. `result` vaut
  null quand les photos sont passées mais que la réponse s'est perdue sur le
  réseau : ne comptez pas dessus.

[`example/`](example/README.md) est une application entière construite ainsi :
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
| Le parcours passe sous l'heure, ou son bouton sous la barre de navigation (Android) | Le parcours n'a pas reçu la zone sûre de l'écran | Passez les marges en `padding` (étape 4), avec `SafeAreaProvider` à la racine de l'application |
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

## Propriétés

| Propriété | Type | Défaut | Description |
|---|---|---|---|
| `sessionId` | string | obligatoire | L'`id` de la session |
| `clientToken` | string | obligatoire | Le `client_token` de la session |
| `apiUrl` | string | obligatoire | `https://api.verifner.com` |
| `camera` | `CameraAdapter` | obligatoire | `visionCamera`, ou [le vôtre](#une-autre-bibliothèque-de-caméra) |
| `lang` | `fr` ou `en` | `fr` | L'écran d'accueil a aussi un sélecteur |
| `documentType` | `cni` ou `passport` | | Saute le choix du document |
| `selfie` | boolean | `true` | Demander un selfie |
| `theme` | `light`, `dark` ou `auto` | `auto` | `auto` suit le téléphone |
| `fontFamily` | string | police système | Une police enregistrée dans votre application ; raccourci de `appearance.fonts.regular` |
| `appearance` | object | celle de VerifNer | Vos couleurs et vos polices, sur toutes les formules : voir [Vos couleurs et vos polices](#vos-couleurs-et-vos-polices) |
| `branding` | object | | Obsolète : utilisez `appearance`. Seuls `color` et `theme` s'appliquent encore. Le logo, les textes et la forme des boutons se règlent dans la console (Personnalisation, formule Entreprise) et arrivent avec la session |
| `autoCapture` | boolean | `false` | Les photos du document se prennent seules dès que l'image est nette et stable. Par défaut, la personne appuie sur un déclencheur qui s'allume quand la vue est bonne |
| `precheck` | boolean | `true` | Sur « Vérifiez la photo », le modèle de vision de VerifNer dit quoi corriger (mauvais côté, document coupé, reflet…). Un conseil, jamais bloquant. Il reçoit une copie allégée de la photo (1024 px au plus, qualité 0,6), et dès qu'une vérification reste 7 s sans réponse les suivantes sont sautées, pour qu'une connexion lente garde son débit pour l'envoi |
| `liveness` | boolean | `true` | Après le selfie, la personne tourne la tête à gauche et à droite dans un ordre tiré au hasard (environ 6 s) pendant que la caméra prend de petites images, envoyées avec le selfie pour le contrôle de présence de l'API : une photo imprimée ou un écran ne peut pas suivre. Demande le selfie et un adaptateur de caméra avec `takeSnapshot` |
| `faceModel` | `'builtin'` \| string \| `false` | `'builtin'` | Le détecteur de visage du selfie : la caméra demande un seul visage, assez proche et centré dans l'ovale. `'builtin'` utilise la cascade livrée dans le paquet (environ 330 Ko de JavaScript, aucun téléchargement) ; une URL en charge une autre (abandon après 10 s, nouvel essai au selfie suivant) ; `false` ne garde que les contrôles de netteté et de lumière. Une cascade qui ne se charge pas retire simplement les contrôles du visage |
| `country` | string | Niger | Le pays du document choisi au départ, alpha-3 (`'SEN'`) ou alpha-2 |
| `countries` | string[] | tous les pays | Les pays proposés. Le passeport est proposé pour chacun, la carte d'identité seulement là où VerifNer la lit (Niger, Mali, Burkina Faso, Sénégal, Côte d'Ivoire, Ghana). Avec un seul pays, le choix n'est pas affiché |
| `flags` | string \| `false` | cdn.verifner.com | Adresse des drapeaux ronds (`<url>/sn.svg`), ou `false` pour le code du pays dans un disque |
| `nfc` | `boolean \| 'off' \| 'optional' \| 'required'` | `'off'` | Après les photos du document, lit sa puce en NFC et l'envoie avec elles. `true` vaut `'optional'`. Demande d'activer le lecteur natif ([docs/nfc.md](docs/nfc.md)). Voir [Lecture de la puce NFC](#lecture-de-la-puce-nfc-facultatif) |
| `showVerdict` | boolean | `false` | Affiche le verdict (vérifié, en revue, non confirmé), jamais ses raisons. Par défaut : « Vérification envoyée » |
| `pickImage` | `() => Promise<ImageFile \| null>` | | Propose la galerie pour les photos du document (jamais pour le selfie) |
| `removeFile` | `(uri: string) => unknown` | | Supprime un fichier local. Vivement recommandé : le parcours écrit des photos du document et du visage dans le cache de l'application (prises de vue, images du contrôle de qualité, envois) et supprime chacune dès qu'il n'en a plus besoin. Une ligne avec votre bibliothèque de fichiers, par exemple `(uri) => RNFS.unlink(uri.replace('file://', ''))` ou, avec `expo-file-system`, `(uri) => new File(uri).delete()` |
| `onComplete` | `(result) => void` | | `{ id, verdict, score, document_type, latency_ms, created_at }`, ou null quand les photos sont passées mais que la réponse s'est perdue |
| `onError` | `({ code, message }) => void` | | Une erreur affichée à la personne |
| `onStep` | `(step) => void` | | `intro`, `document`, `prepare`, `front`, `back`, `chip`, `selfie`, `review`, `uploading`, `result`, `error` |
| `onExit` | `() => void` | | Ajoute un bouton fermer sur le dernier écran et sur les erreurs, et gère le retour Android sur le premier écran |
| `style` | ViewStyle | | Style de la vue racine |

Le parcours remplit son parent (`flex: 1`) ; gardez-le hors des barres du
système comme à l'[étape 4](#étape-4--afficher-le-parcours).

### Vos couleurs et vos polices

`appearance` habille le parcours aux couleurs et aux polices de votre
application. Une couleur omise garde celle de VerifNer ; `darkColors` remplace
`colors` dans le thème sombre.

```tsx
<VerifNerFlow
  // …
  theme="dark"
  appearance={{
    colors: {
      accent: '#f5a524',      // boutons, progression, sélection, cadres de la caméra
      onAccent: '#15120a',    // texte sur l'accent
      background: '#0c0d10',
      surface: '#16181d',     // cartes, conseils
      border: '#23262e',
      text: '#eceef1',
      textSecondary: '#9aa1ab',
      textMuted: '#6f7682',
    },
    fonts: {
      regular: 'Inter-Regular',
      medium: 'Inter-SemiBold',     // graisses 500 et 600
      bold: 'Inter-Bold',           // 700 et plus
      heading: 'SpaceGrotesk-Bold', // titres des écrans
    },
  }}
/>
```

Sur Android, chaque graisse d'une police ajoutée par l'application est une
famille à part : donnez-en une par graisse, avec le nom enregistré dans votre
application (avec Expo, les noms passés à `useFonts`). Avec `regular` seule,
le texte plus gras demande au système de l'épaissir. Le logo, les textes et la
forme des boutons relèvent de l'habillage de la console (formule Entreprise),
envoyé avec la session ; vos couleurs s'appliquent par-dessus sa couleur.

### Galerie

```tsx
import { launchImageLibrary } from 'react-native-image-picker';

<VerifNerFlow
  {...}
  pickImage={async () => {
    const r = await launchImageLibrary({ mediaType: 'photo', selectionLimit: 1 });
    const a = r.assets?.[0];
    return a?.uri && a.width && a.height ? { uri: a.uri, width: a.width, height: a.height } : null;
  }}
/>
```

## Erreurs affichées dans l'application

| `code` | Cause | Ce que voit la personne |
|---|---|---|
| `unreadable`, `not_an_image`, `extraction_failed` | Photo trop floue ou illisible (422) | Un bouton pour reprendre la photo. La session reste utilisable |
| `session_expired`, `session_completed`, `session_invalid` | Session trop ancienne, déjà utilisée, ou jeton incorrect | Recommencer : ouvrez une nouvelle session |
| `insufficient_balance` | Clé live, portefeuille prépayé vide (402) | Réessayer plus tard |
| `network` | Pas de connexion après trois essais | Un bouton pour renvoyer (les mêmes photos) |
| `camera_denied`, `camera_unavailable` | Pas d'autorisation ou pas de caméra | Réessayer, et un bouton vers les réglages du téléphone |
| `capture_failed`, `file_unreadable` | La photo n'a pas pu être prise, ou le fichier choisi n'a pas pu être lu | Réessayer |
| `service_busy` | VerifNer est surchargé (503) ; le SDK a déjà attendu environ 30 s | Un bouton pour renvoyer (les mêmes photos) |
| `business_verification_required` | La vérification de l'organisation n'est pas terminée (mode live) | Réessayer plus tard |
| `unauthorized` | Le jeton client ne correspond pas à la session | Recommencer : ouvrez une nouvelle session |
| `insecure_api_url` | Une version de production a reçu un `apiUrl` en `http://` ; rien n'a été envoyé | Utilisez l'adresse en `https://` (`http://` ne marche qu'en développement) |
| `http_<statut>` | Toute autre erreur de l'API sans code propre | Un bouton pour renvoyer |

`code` est typé `VerifNerErrorCode` ; de nouveaux codes peuvent s'ajouter,
gardez donc un cas par défaut quand vous les distinguez.

## Utilisation sans interface

Le client de l'API fonctionne sans l'interface, pour les applications qui
construisent leurs propres écrans :

```ts
import { createClient } from '@verifner/react-native';

const vn = createClient({ apiUrl, sessionId, clientToken });
const session = await vn.session();                        // mode, statut, personnalisation, entraînement
const issue = await vn.precheck(frontUri, 'cni', 'front'); // 'ok', un problème, ou null
const key = await vn.mrzKey(backUri);                     // la clé de la puce lue dans la MRZ, ou null
const out = await vn.verify(
  { front, back, selfie },                                 // URI de fichiers locaux ou { uri, width, height }
  {
    onProgress: (f) => {},                                 // de 0 à 1
    onRetry: (attempt, reason) => {},                      // reason : 'network' | 'busy'
    signal: controller.signal,                             // arrête l'envoi et ses nouveaux essais
  },
);
if (out.ok) out.result?.verdict; else out.error.code;
```

`precheck` répond null quand il abandonne au bout de 7 s ; passez
`{ onTimeout }` pour savoir que la connexion est lente. Tant que VerifNer
répond 503, `verify` attend et réessaie (`busyAttempts`, 6 par défaut,
`busyWaitMs`, 5 s par défaut) : environ 30 s en tout.

`verify` réessaie sur les réponses 5xx et les connexions coupées (1 s, 2 s ;
trois essais en tout) et ne réessaie jamais sur une 4xx. Il n'a pas de durée
limite fixe, car une connexion lente peut mettre plusieurs minutes et arriver
quand même : un essai est abandonné quand il n'envoie plus rien pendant 30 s
(`timeoutMs`), ou après 5 minutes en tout (`maxUploadMs`). Une fois la
progression à 100 %, seules les 5 minutes comptent, car les octets peuvent
encore attendre dans les tampons du téléphone ; `responseTimeoutMs` fixe une
attente plus courte de la réponse si vous en voulez une. Si un
nouvel essai trouve la session déjà terminée, l'essai d'avant est passé et
seule sa réponse s'est perdue : `verify` renvoie `{ ok: true, result: null }`.
Passez `signal` (un `AbortSignal`) pour arrêter un envoi et ses nouveaux
essais : `verify` échoue alors avec une `AbortError`. `session()` lève
`VerifNerApiError` (`code`, `status`) sur une erreur de l'API et
`NetworkError` quand l'API est injoignable. Envoyez des JPEG d'environ
1600 px sur le grand côté : le parcours recadre et compresse ses propres
photos de la même façon.

## Une autre bibliothèque de caméra

`camera` accepte tout objet de cette forme (`CameraAdapter`) :

```ts
interface CameraAdapter {
  requestPermission(): Promise<boolean>;
  // composant forwardRef ; remplit `style` avec l'aperçu en mode « cover »
  View: ComponentType<{ facing: 'back' | 'front'; active: boolean; style; onReady?(); onError?(code) } & RefAttributes<CameraHandle>>;
}
interface CameraHandle {
  takePhoto(): Promise<{ uri; width; height }>;    // dimensions telles qu'affichées (EXIF appliqué)
  takeSnapshot?(): Promise<{ uri; width; height }>; // image basse résolution de l'aperçu ; active le contrôle de qualité en direct
}
```

`src/adapters/vision-camera.tsx` sert de référence (environ 60 lignes). Sans
`takeSnapshot`, le déclencheur est simplement toujours disponible.

## Lecture de la puce NFC (facultatif)

Les passeports et les cartes d'identité à puce contiennent une copie de leurs
données, signée par l'État émetteur. Une fois le lecteur NFC activé, ajoutez
une propriété :

```tsx
<VerifNerFlow {...} nfc="optional" />   // ou nfc="required"
```

Après les photos du document, le parcours demande alors à la personne de
poser le téléphone sur le document, lit la puce et l'envoie avec les photos ;
l'API vérifie la signature de l'État. Jamais pour la CNI papier, qui n'a pas
de puce. Le parcours interroge le téléphone lui-même : on ne demande jamais à
la personne s'il a le NFC.

| Téléphone | `'optional'` (ou `true`) | `'required'` |
|---|---|---|
| NFC activé | étape de la puce ; la personne peut continuer sans | étape de la puce, sans contournement |
| NFC désactivé (Android) | « Activez le NFC », un bouton vers les réglages ; l'étape reprend seule une fois le NFC activé ; ou continuer sans | pareil, sans continuer sans |
| Pas de lecteur NFC | pas d'étape de la puce : photos seules | « Ce téléphone ne peut pas lire la puce », avec un bouton Fermer si `onExit` est fourni |

L'étape dit où le téléphone lit (au milieu du dos sur Android, en haut d'un
iPhone) et où est la puce (la couverture d'un passeport, le centre de la
carte). Après trois lectures ratées, continuer sans la puce devient le bouton
principal (`'optional'`), ou un conseil invite à glisser le téléphone ou à
retirer sa coque (`'required'`). Une puce qui refuse la clé rouvre la clé pour
vérification.

Le choix de la personne n'est pas la décision : avec `'optional'`, votre
serveur ou une règle Flux décide de ce que vaut une vérification sans
`chip_authenticity`.

Le lecteur est le seul code natif du paquet, et il est **désactivé par
défaut** : il n'est compilé que si l'application le demande. Son activation
(une ligne par plateforme, plus la capacité NFC sur iOS), l'utilisation sans
interface et l'état d'avancement sont décrits dans
[docs/nfc.md](docs/nfc.md) (en anglais).

## Données et vie privée

Ce qui quitte le téléphone, et seulement vers `apiUrl`, avec le jeton client
de la session :

- les photos du document (recto, et verso pour une carte), recadrées et
  compressées ;
- le selfie et, avec `liveness`, jusqu'à douze petites images (320 px) de la
  tête qui tourne ;
- avec `nfc`, les fichiers lus dans la puce (EF.SOD, DG1, DG2), tels quels ;
- avec `precheck`, une copie plus petite de chaque photo du document, que
  VerifNer contrôle sans la conserver.

Ce qui reste sur le téléphone : les photos que le parcours écrit dans le
cache de l'application, le temps qu'il en a besoin. Avec `removeFile`, il
supprime chacune aussitôt ; sans, elles restent jusqu'à ce que le système
vide le cache. Sous Android 7 à 10, les copies recadrées peuvent se trouver
dans le cache externe de l'application, que les applications ayant la
permission de stockage peuvent lire sur ces versions :
l'[évaluation de sécurité](docs/security/masvs.md) l'explique.

Le SDK n'envoie aucune statistique, aucun rapport de plantage, aucun
identifiant de l'appareil, et n'appelle aucun autre serveur. Les drapeaux du
choix du pays viennent de cdn.verifner.com, sauf si `flags` dit autre chose,
et `faceModel` ne télécharge rien sauf si vous lui donnez une URL. La ligne
de consentement renvoie à votre politique de confidentialité quand la
personnalisation de la console en indique une. Ce que VerifNer conserve, et
combien de temps, est décrit dans la
[référence sur la conservation des données](https://docs.verifner.com/reference/data-retention).
Comment le SDK se situe face à l'OWASP MASVS (MAS-L1), et ce qui reste à
votre application : [docs/security/masvs.md](docs/security/masvs.md) (en anglais).

## Ce que le SDK fait pour vous

- **Contrôle de qualité en direct**, plusieurs fois par seconde : la zone
  sous le cadre est notée pour la netteté (variance du laplacien), les
  reflets et l'obscurité, avec les mêmes seuils que le SDK web et que l'API.
  Le déclencheur s'allume en vert quand la vue est propre et stable ; il
  fonctionne de toute façon après 8 s, pour qu'aucun téléphone ne soit
  bloqué.
- **Contrôle de la photo** sur l'écran de relecture : le modèle de vision de
  VerifNer dit ce qui ne va pas (« C'est le verso : photographiez le
  recto »). Environ 2 s, jamais bloquant, ni conservé ni facturé.
- **Recadrage** sur le cadre avec une petite marge, **redimensionnement** à
  1600 px sur le grand côté, **JPEG** de 0,85 à 0,6 par paliers jusqu'à
  environ 300 Ko.
- **Nouveaux essais** sur les mauvais réseaux, avec la progression pendant
  l'envoi.
- **Le retour Android** remonte dans les écrans.

## Ce que l'alpha ne fait pas encore

Par rapport à `@verifner/web` 0.6 :

- **Pas de police Satoshi par défaut** : la police du système, ou
  `fontFamily`.
- **Pas de mode aperçu pour la console** (`preview`).
- **Le contrôle de qualité utilise des captures de l'aperçu**
  (`takeSnapshot`), ce qui consomme plus de batterie que les frame
  processors et écrit des fichiers temporaires que le système efface. Une
  version avec frame processors est prévue.
- **Pas encore validé sur un large éventail d'appareils**, ni lancé sur un
  iPhone : signalez-nous un appareil où la photo recadrée est décalée.
- Seule `react-native-vision-camera` 4 a un adaptateur fourni (la 5 a une
  autre API) ; Expo Camera peut être branchée avec l'interface d'adaptateur
  ci-dessus.

## Contribuer

Voir [CONTRIBUTING.md](./CONTRIBUTING.md) pour la façon de travailler sur le
projet et [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) (en anglais). Signalez
les problèmes de sécurité en privé, comme l'indique
[SECURITY.md](./SECURITY.md). Ne mettez jamais une clé, un jeton client, un
identifiant ou un vrai document d'identité dans une issue ou une pull
request.

```sh
npm install
npm run typecheck
npm run lint
npm test            # Jest : qualité, géométrie du recadrage, parcours, client, pixels, thème
npm run build       # lib/module + lib/typescript (react-native-builder-bob)
```

Jusqu'à la 0.1.0, `npm install @verifner/react-native` installe la dernière
alpha.

## Licence

MIT.
