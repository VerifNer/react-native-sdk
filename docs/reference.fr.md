# Référence

[← README](../README.fr.md) · [English](reference.md) · **Français**

- [Propriétés](#propriétés) : [vos couleurs et vos polices](#vos-couleurs-et-vos-polices), [galerie](#galerie)
- [Erreurs affichées dans l'application](#erreurs-affichées-dans-lapplication)
- [Utilisation sans interface](#utilisation-sans-interface)
- [Une autre bibliothèque de caméra](#une-autre-bibliothèque-de-caméra)
- [Lecture de la puce NFC](#lecture-de-la-puce-nfc-facultatif)
- [Données et vie privée](#données-et-vie-privée)
- [Ce que le SDK fait pour vous](#ce-que-le-sdk-fait-pour-vous)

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
| `fontFamily` | string | Figtree ou police système | Une police enregistrée dans votre application ; raccourci de `appearance.fonts.regular`. Voir [Polices](#polices) |
| `appearance` | object | celle de VerifNer | Vos couleurs et vos polices, sur toutes les formules : voir [Vos couleurs et vos polices](#vos-couleurs-et-vos-polices) |
| `branding` | object | | Obsolète : utilisez `appearance`. Seuls `color` et `theme` s'appliquent encore. Le logo, les textes et la forme des boutons se règlent dans la console (Personnalisation, formule Entreprise) et arrivent avec la session |
| `autoCapture` | boolean | `false` | Les photos du document se prennent seules dès que l'image est nette et stable. Par défaut, la personne appuie sur un déclencheur qui s'allume quand la vue est bonne |
| `precheck` | boolean | `true` | Sur « Vérifiez la photo », le modèle de vision de VerifNer dit quoi corriger (mauvais côté, document coupé, reflet…). Un conseil, jamais bloquant. Il reçoit une copie allégée de la photo (1024 px au plus, qualité 0,6), et dès qu'une vérification reste 7 s sans réponse les suivantes sont sautées, pour qu'une connexion lente garde son débit pour l'envoi |
| `liveness` | boolean | `true` | Après le selfie, la personne tourne la tête à gauche et à droite dans un ordre tiré au hasard (environ 6 s) pendant que la caméra prend de petites images, envoyées avec le selfie pour le contrôle de présence de l'API : une photo imprimée ou un écran ne peut pas suivre. Demande le selfie et un adaptateur de caméra avec `takeSnapshot` |
| `faceModel` | `'builtin'` \| string \| `false` | `'builtin'` | Le détecteur de visage du selfie : la caméra demande un seul visage, assez proche et centré dans l'ovale. `'builtin'` utilise la cascade livrée dans le paquet (environ 330 Ko de JavaScript, aucun téléchargement) ; une URL en charge une autre (abandon après 10 s, nouvel essai au selfie suivant) ; `false` ne garde que les contrôles de netteté et de lumière. Une cascade qui ne se charge pas retire simplement les contrôles du visage |
| `country` | string | Niger | Le pays du document choisi au départ, alpha-3 (`'SEN'`) ou alpha-2 |
| `countries` | string[] | tous les pays | Les pays proposés. Le passeport est proposé pour chacun, la carte d'identité seulement là où VerifNer la lit (Niger, Mali, Burkina Faso, Sénégal, Côte d'Ivoire, Ghana). Avec un seul pays, le choix n'est pas affiché |
| `flags` | string \| `false` | cdn.verifner.com | Adresse des drapeaux ronds (`<url>/sn.svg`), ou `false` pour le code du pays dans un disque |
| `nfc` | `boolean \| 'off' \| 'optional' \| 'required'` | `'off'` | Après les photos du document, lit sa puce en NFC et l'envoie avec elles. `true` vaut `'optional'`. Demande d'activer le lecteur natif ([docs/nfc.md](nfc.md)). Voir [Lecture de la puce NFC](#lecture-de-la-puce-nfc-facultatif) |
| `showVerdict` | boolean | `false` | Affiche le verdict (vérifié, en revue, non confirmé), jamais ses raisons. Par défaut : « Vérification envoyée » |
| `pickImage` | `() => Promise<ImageFile \| null>` | | Propose la galerie pour les photos du document (jamais pour le selfie) |
| `removeFile` | `(uri: string) => unknown` | | Supprime un fichier local. Vivement recommandé : le parcours écrit des photos du document et du visage dans le cache de l'application (prises de vue, images du contrôle de qualité, envois) et supprime chacune dès qu'il n'en a plus besoin. Une ligne avec votre bibliothèque de fichiers, par exemple `(uri) => RNFS.unlink(uri.replace('file://', ''))` ou, avec `expo-file-system`, `(uri) => new File(uri).delete()` |
| `onComplete` | `(result) => void` | | `{ id, verdict, score, document_type, latency_ms, created_at }`, ou null quand les photos sont passées mais que la réponse s'est perdue |
| `onError` | `({ code, message }) => void` | | Une erreur affichée à la personne |
| `onStep` | `(step) => void` | | `intro`, `document`, `prepare`, `front`, `back`, `chip`, `selfie`, `review`, `uploading`, `result`, `error` |
| `onExit` | `() => void` | | Ajoute un bouton fermer sur le premier écran (en haut à gauche, à la place du retour des écrans suivants), sur le dernier écran et sur les erreurs, et gère le retour Android sur le premier écran |
| `style` | ViewStyle | | Style de la vue racine |

Le parcours remplit son parent (`flex: 1`) ; gardez-le hors des barres du
système comme à l'[étape 4](integration.fr.md#étape-4--afficher-le-parcours).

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
      medium: 'Inter-Medium',         // graisses 500 et 600 : titres et boutons
      heading: 'SpaceGrotesk-Medium', // titres des écrans
    },
  }}
/>
```

Le logo, les textes et la forme des boutons relèvent de l'habillage de la
console (formule Entreprise), envoyé avec la session ; vos couleurs
s'appliquent par-dessus sa couleur.

#### Polices

Le parcours dessine deux graisses : 500 (medium) pour les titres, les boutons
et les étiquettes courtes, 400 (regular) pour tout le reste. La police
utilisée :

1. **La vôtre**, quand vous donnez `appearance.fonts` ou `fontFamily`,
   telle quelle : `medium` pour les textes en 500, `regular` pour le reste,
   `heading` pour les titres des écrans. `bold` (700 et plus) est accepté,
   mais aucun texte du parcours n'est aussi gras. Sur Android, chaque graisse
   d'une police ajoutée par l'application est une famille à part : donnez-en
   une par graisse, avec le nom enregistré dans votre application (avec
   Expo, les noms passés à `useFonts`). Avec `regular` seule, les titres
   demandent au système une graisse medium de cette police.
2. **Figtree**, la police de VerifNer (SIL Open Font License 1.1, dans
   `assets/fonts` du paquet), quand l'application l'intègre. Le plugin Expo
   l'intègre au prebuild (option `font`, activée par défaut), et le parcours
   la trouve dans la liste des polices qu'Expo lit dans l'application
   (`UIAppFonts` sur iOS, `assets/fonts/` sur Android ; Expo SDK 51 et
   suivants). Dans une application React Native sans Expo, ou pour être
   explicite, intégrez vous-même les deux fichiers et passez
   `appearance={{ fonts: 'figtree' }}`.
3. **La police du système** sinon. Le parcours ne demande jamais une police
   que l'application n'a pas : iOS signale une famille inconnue comme une
   erreur.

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

Le lecteur est **désactivé par défaut** : il n'est compilé que si
l'application le demande. Son activation
(une ligne par plateforme, plus la capacité NFC sur iOS), l'utilisation sans
interface et l'état d'avancement sont décrits dans
[docs/nfc.md](nfc.md) (en anglais).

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
vide le cache. Tous les fichiers sont dans le cache privé de l'application,
qu'aucune autre application ne peut lire ; les copies recadrées par le SDK
sont aussi supprimées à chaque démarrage de l'application.
L'[évaluation de sécurité](security/masvs.md) donne le détail.

Le SDK n'envoie aucune statistique, aucun rapport de plantage, aucun
identifiant de l'appareil, et n'appelle aucun autre serveur. Les drapeaux du
choix du pays viennent de cdn.verifner.com, sauf si `flags` dit autre chose,
et `faceModel` ne télécharge rien sauf si vous lui donnez une URL. La ligne
de consentement renvoie à votre politique de confidentialité quand la
personnalisation de la console en indique une. Ce que VerifNer conserve, et
combien de temps, est décrit dans la
[référence sur la conservation des données](https://docs.verifner.com/reference/data-retention).
Comment le SDK se situe face à l'OWASP MASVS (MAS-L1), et ce qui reste à
votre application : [docs/security/masvs.md](security/masvs.md) (en anglais).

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
