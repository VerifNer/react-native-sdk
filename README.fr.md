# @verifner/react-native

[![npm](https://img.shields.io/npm/v/@verifner/react-native)](https://www.npmjs.com/package/@verifner/react-native)
[![CI](https://github.com/VerifNer/react-native-sdk/actions/workflows/ci.yml/badge.svg)](https://github.com/VerifNer/react-native-sdk/actions/workflows/ci.yml)
[![Licence : MIT](https://img.shields.io/badge/licence-MIT-blue)](./LICENSE)

[English](./README.md) · **Français**

> **Alpha.** L'API peut encore changer avant la 0.1.0 : lisez le
> [journal des modifications](./CHANGELOG.md) (en anglais) avant de mettre à
> jour, et voyez [ce que l'alpha ne fait pas encore](#ce-que-lalpha-ne-fait-pas-encore).

Capture d'identité guidée pour l'API de vérification VerifNer, dans une
application React Native : recto du document (et verso pour une CNI), selfie,
contrôle de qualité en direct, compression pour la 3G, envoi avec un jeton
client de courte durée. C'est l'équivalent React Native de
[`@verifner/web`](https://docs.verifner.com/guides/web-sdk) : même parcours,
mêmes écrans, mêmes textes en français et en anglais.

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

## Configuration requise


| | Pris en charge | Testé |
|---|---|---|
| React Native | 0.74 ou plus récent | 0.81, nouvelle architecture (Expo SDK 54) |
| React | 18.2 ou plus récent | 19.1 |
| Android | 7.0 (API 24) ou plus récent | Téléphones Pixel |
| iOS | Le minimum de React Native ; 15.1 ou plus avec le lecteur NFC | Compile ; pas encore lancé sur un iPhone |
| Expo | Development builds. Expo Go ne peut pas charger la bibliothèque de caméra | SDK 54 |
| `react-native-vision-camera` | 4.6 ou plus récent dans la 4.x. La 5 a une autre API | 4.7 |

## Démarrage rapide

**1. Installer.** React Native CLI :

```sh
npm install @verifner/react-native react-native-vision-camera@^4.6 \
  react-native-svg
cd ios && pod install
```

puis ajoutez l'autorisation de la caméra (`NSCameraUsageDescription` sur iOS,
`android.permission.CAMERA` sur Android). Expo, dans un development build :

```sh
npx expo install @verifner/react-native react-native-vision-camera \
  react-native-svg
```

avec `"plugins": ["@verifner/react-native"]` dans `app.json`, qui écrit
l'autorisation pour vous et intègre la police de VerifNer, Figtree, que le
parcours utilise alors (sinon la police du système, ou la vôtre :
`fontFamily`, `appearance.fonts`). Le détail : [étapes 2 et 3](docs/integration.fr.md#étape-2--installer-le-sdk).

**2. Votre serveur ouvre une session** avec votre clé secrète, et ne donne à
l'application que son `id` et son `client_token` :

```js
app.post('/kyc/session', async (req, res) => {
  const r = await fetch('https://api.verifner.com/v1/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.VERIFNER_API_KEY}`, // vn_test_… ou vn_live_…
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ reference: req.user.id }),
  });
  const s = await r.json(); // gardez s.id avec le client
  res.json({ sessionId: s.id, clientToken: s.client_token });
});
```

**3. Votre application affiche le parcours :**

```tsx
import { VerifNerFlow } from '@verifner/react-native';
import { visionCamera } from '@verifner/react-native/vision-camera';

<VerifNerFlow
  sessionId={session.sessionId}
  clientToken={session.clientToken}
  apiUrl="https://api.verifner.com"
  camera={visionCamera}
  lang="fr"
  style={{ paddingTop: insets.top, paddingBottom: insets.bottom }} // de useSafeAreaInsets()
  onComplete={() => navigation.replace('KycPending')} // photos reçues, pas « vérifié »
  onExit={() => navigation.goBack()}
/>
```

**4. Votre serveur lit le verdict** dans le
[webhook](https://docs.verifner.com/guides/webhooks) (ou avec
`GET /v1/sessions/:id`) : `verified`, `review` (une personne de votre équipe
décide, puis arrive `final_verdict`) ou `rejected`.

Le [guide d'intégration](docs/integration.fr.md) reprend chaque étape avec le
code complet, puis le test sur un vrai téléphone et le passage en production.
[`example/`](example/README.md) est une application et un serveur complets
construits ainsi.

## Documentation

- [Guide d'intégration](docs/integration.fr.md) : serveur, application,
  verdict, tests, passage en production, dépannage
- [Référence](docs/reference.fr.md) : [propriétés](docs/reference.fr.md#propriétés),
  [couleurs et polices](docs/reference.fr.md#vos-couleurs-et-vos-polices),
  [erreurs](docs/reference.fr.md#erreurs-affichées-dans-lapplication),
  [utilisation sans interface](docs/reference.fr.md#utilisation-sans-interface),
  [une autre bibliothèque de caméra](docs/reference.fr.md#une-autre-bibliothèque-de-caméra)
- [Lecture de la puce NFC](docs/nfc.md) (facultative, désactivée par défaut ;
  en anglais)
- [Évaluation de sécurité](docs/security/masvs.md) (OWASP MASVS, MAS-L1 ; en
  anglais)
- [Journal des modifications](./CHANGELOG.md) (en anglais)

## Données et vie privée

Les photos, le selfie (avec les images du contrôle de présence) et, avec
le NFC, les fichiers de la puce ne partent que vers `apiUrl`, avec le jeton
client de la session. Le SDK n'envoie aucune statistique, aucun rapport de
plantage, aucun identifiant de l'appareil. Passez `removeFile` pour que le
parcours supprime chaque photo du cache de l'application dès qu'il n'en a
plus besoin. Tous les fichiers restent dans le cache privé de l'application.
Le détail : [Données et vie privée](docs/reference.fr.md#données-et-vie-privée). Ce que
VerifNer conserve, et combien de temps :
[conservation des données](https://docs.verifner.com/reference/data-retention).

## Ce que l'alpha ne fait pas encore


Par rapport à `@verifner/web` 0.6 :

- **Pas de mode aperçu pour la console** (`preview`).
- **Le contrôle de qualité utilise des captures de l'aperçu**
  (`takeSnapshot`), ce qui consomme plus de batterie que les frame
  processors et écrit des fichiers temporaires que le système efface. Une
  version avec frame processors est prévue.
- **Pas encore validé sur un large éventail d'appareils**, ni lancé sur un
  iPhone : signalez-nous un appareil où la photo recadrée est décalée.
- Seule `react-native-vision-camera` 4 a un adaptateur fourni (la 5 a une
  autre API) ; Expo Camera peut être branchée avec l'[adaptateur de
  caméra](docs/reference.fr.md#une-autre-bibliothèque-de-caméra).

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

MIT. Les fichiers de la police Figtree de `assets/fonts/` sont sous licence
SIL Open Font License 1.1, dont le texte les accompagne
(`assets/fonts/OFL.txt`).
