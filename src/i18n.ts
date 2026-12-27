// The copy of @verifner/web, with the lines
// that speak of a page or a browser rewritten for an app. Keep the two in
// step: a new key there usually belongs here too.
export type Lang = 'fr' | 'en';

// French is the master copy. Titles are instructions in the second person,
// one sentence of help per screen, and every error says what to do next.
const S = {
  // Welcome
  welcomeTitle: ['Vérifiez votre identité', 'Verify your identity'],
  welcomeHelp: [
    'Deux étapes rapides, depuis ce téléphone.',
    'Two quick steps, from this phone.',
  ],
  duration: ['Environ 1 minute', 'About 1 minute'],
  stepDoc: ['Votre pièce d’identité', 'Your ID document'],
  stepDocSub: ['Carte d’identité ou passeport', 'ID card or passport'],
  stepSelfie: ['Un selfie', 'A selfie'],
  stepSelfieSub: [
    'Pour vérifier que c’est bien vous',
    'To check that it is really you',
  ],
  consent: [
    'En continuant, vous acceptez que vos photos servent uniquement à vérifier votre identité.',
    'By continuing, you agree that your photos are used only to verify your identity.',
  ],
  // When the org allows model improvement (the session says `training`).
  consentTraining: [
    'En continuant, vous acceptez que vos photos servent à vérifier votre identité. VerifNer peut aussi garder une copie pseudonymisée de votre document, jamais votre selfie, pour améliorer son service. Vous pouvez vous y opposer.',
    'By continuing, you agree that your photos are used to verify your identity. VerifNer may also keep a pseudonymised copy of your document, never your selfie, to improve its service. You can object.',
  ],
  learnMore: ['En savoir plus', 'Learn more'],
  // A branded flow names the organisation ({app}) and links its privacy policy.
  consentBrand: [
    'En continuant, vous acceptez que {app} vérifie votre identité avec VerifNer, y compris par comparaison faciale.',
    'By continuing, you agree that {app} verifies your identity with VerifNer, including by face comparison.',
  ],
  trainingExtra: [
    'VerifNer peut aussi garder une copie pseudonymisée de votre document, jamais votre selfie, pour améliorer son service.',
    'VerifNer may also keep a pseudonymised copy of your document, never your selfie, to improve its service.',
  ],
  privacyPolicy: ['Politique de confidentialité', 'Privacy policy'],
  doneHelpApp: [
    'C’est terminé. {app} vous informera du résultat.',
    'All done. {app} will let you know the result.',
  ],
  start: ['Commencer', 'Start'],
  testMode: ['Mode test', 'Test mode'],

  // Document choice
  docTitle: ['Choisissez votre document', 'Choose your document'],
  docHelp: ['L’original, en cours de validité.', 'The original, still valid.'],
  countryLabel: ['Pays du document', 'Issuing country'],
  countryChange: ['Changer', 'Change'],
  countryTitle: ['Choisissez le pays', 'Choose the country'],
  countryHelp: [
    'Celui qui a délivré votre document.',
    'The one that issued your document.',
  ],
  countrySearch: ['Rechercher un pays', 'Search for a country'],
  countryNearby: ['Dans la région', 'In the region'],
  countryAll: ['Tous les pays', 'All countries'],
  countryNone: [
    'Aucun pays ne correspond. Essayez son nom en français ou en anglais.',
    'No country matches. Try its name in English or French.',
  ],
  passportOnly: [
    'Pour ce pays, nous acceptons le passeport. Les cartes d’identité arrivent bientôt.',
    'For this country, we accept the passport. Identity cards are coming soon.',
  ],
  typeLabel: ['Type de document', 'Document type'],
  cni: ['Carte d’identité', 'ID card'],
  cniSub: [
    'Carte AES ou carte plastique : recto et verso',
    'AES or plastic card: front and back',
  ],
  cniSubAes: ['Carte AES : recto et verso', 'AES card: front and back'],
  cniSubEcowas: [
    'Carte biométrique CEDEAO : recto et verso',
    'ECOWAS biometric card: front and back',
  ],
  cniSubGhana: ['Ghana Card : recto et verso', 'Ghana Card: front and back'],
  cniOld: ['Ancienne carte d’identité', 'Older ID card'],
  cniOldSub: ['Carte papier : une seule page', 'Paper card: a single page'],
  passport: ['Passeport', 'Passport'],
  passportSub: ['La page avec votre photo', 'The page with your photo'],
  continue: ['Continuer', 'Continue'],

  // Preparing the document
  prepTitle: ['Préparez votre document', 'Get your document ready'],
  prepHelpCni: [
    'Vous allez photographier le recto, puis le verso.',
    'You will photograph the front, then the back.',
  ],
  prepHelpPassport: [
    'Vous allez photographier la page avec votre photo.',
    'You will photograph the page with your photo.',
  ],
  prepHelpOld: [
    'Tenez la carte ouverte : toute la page, photo et empreinte comprises, doit être visible.',
    'Hold the card open: the whole page, photo and fingerprint included, must be visible.',
  ],
  shootOld: ['Photographier la carte', 'Photograph the card'],
  tipLight: ['Un endroit bien éclairé', 'A well-lit place'],
  tipFlat: [
    'Posé à plat, sur une surface sombre',
    'Lying flat, on a dark surface',
  ],
  // A passport or the paper card folds and is held in the hand.
  tipHold: [
    'Tenu ouvert : vos doigts au bord, pas sur la photo ni le texte',
    'Held open: fingers on the edge, not on the photo or the text',
  ],
  tipCorners: ['Les quatre coins bien visibles', 'All four corners visible'],
  tipGlare: ['Aucun reflet sur la photo', 'No glare on the photo'],
  shootFront: ['Photographier le recto', 'Photograph the front'],
  shootPassport: ['Photographier la page', 'Photograph the page'],
  uploadTile: ['Importer une photo', 'Upload a photo'],
  uploadSub: ['Depuis votre galerie', 'From your gallery'],

  // Camera
  camFront: ['Recto de la carte', 'Front of the card'],
  camBack: ['Verso de la carte', 'Back of the card'],
  camPassport: ['Page avec votre photo', 'Page with your photo'],
  camOld: ['Carte d’identité', 'ID card'],
  camSelfie: ['Selfie', 'Selfie'],
  placeCard: ['Placez la carte dans le cadre', 'Place the card in the frame'],
  placeBack: [
    'Les lignes de chiffres en bas doivent être nettes',
    'The lines of characters at the bottom must be sharp',
  ],
  placePassport: [
    'Placez la page dans le cadre',
    'Place the page in the frame',
  ],
  placeOld: [
    'Placez toute la page dans le cadre',
    'Place the whole page in the frame',
  ],
  placeFace: [
    'Placez votre visage dans l’ovale',
    'Place your face in the oval',
  ],
  // Under a document's frame: the frame stays with the screen, so the card is
  // what turns (a phone held flat cannot tell how it is turned).
  turnHint: [
    'Tournez le téléphone ou la carte pour qu’elle remplisse le cadre',
    'Turn the phone or the card so it fills the frame',
  ],
  hold: ['Ne bougez plus…', 'Hold still…'],
  autoShot: [
    'Parfait, la photo se prend toute seule',
    'Perfect, the photo takes itself',
  ],
  selfieReady: ['Parfait, appuyez sur le bouton', 'Perfect, tap the button'],
  readyShoot: [
    'C’est net : appuyez pour prendre la photo',
    'Sharp: tap to take the photo',
  ],
  // The selfie's face checks (face.ts).
  noFace: ['Placez votre visage dans l’ovale', 'Place your face in the oval'],
  manyFaces: [
    'Une seule personne devant la caméra',
    'Only one person in front of the camera',
  ],
  faceFar: ['Rapprochez-vous un peu', 'Come a little closer'],
  faceClose: ['Reculez un peu', 'Move back a little'],
  faceOffCenter: [
    'Centrez votre visage dans l’ovale',
    'Centre your face in the oval',
  ],
  blur: [
    'Image floue : approchez-vous et tenez le téléphone stable',
    'Blurry: move closer and hold the phone steady',
  ],
  glare: [
    'Reflet : inclinez légèrement le document',
    'Glare: tilt the document slightly',
  ],
  dark: ['Trop sombre : trouvez plus de lumière', 'Too dark: find more light'],
  gallery: ['Galerie', 'Gallery'],
  shutter: ['Prendre la photo', 'Take the photo'],
  starting: ['Ouverture de la caméra…', 'Opening the camera…'],

  // Review
  reviewTitle: ['Vérifiez la photo', 'Check the photo'],
  reviewHelp: [
    'Si un point n’est pas bon, reprenez-la.',
    'If something is off, take it again.',
  ],
  chkSharp: ['Le texte est net et lisible', 'The text is sharp and readable'],
  chkCorners: [
    'Les quatre coins sont visibles',
    'All four corners are visible',
  ],
  chkGlare: ['Aucun reflet ne cache le texte', 'No glare hides the text'],
  chkFace: [
    'Votre visage est net et bien éclairé',
    'Your face is sharp and well lit',
  ],
  chkAlone: ['Vous êtes seul sur la photo', 'You are alone in the photo'],
  chkMoved: ['Vous avez suivi la flèche', 'You followed the arrow'],
  // Liveness: after the selfie, the head turns the API checks against it
  liveIntro: [
    'Maintenant, suivez la flèche en gardant le visage dans l’ovale',
    'Now follow the arrow, keeping your face in the oval',
  ],
  liveLeft: [
    'Tournez lentement la tête vers votre gauche',
    'Slowly turn your head to your left',
  ],
  liveRight: [
    'Tournez lentement la tête vers votre droite',
    'Slowly turn your head to your right',
  ],
  liveUp: ['Levez lentement la tête', 'Slowly lift your head'],
  liveDone: ['Merci, c’est tout', 'Thank you, that is all'],
  retake: ['Reprendre', 'Retake'],
  confirm: ['Valider', 'Confirm'],
  pcChecking: ['Vérification de la photo…', 'Checking the photo…'],
  pcOk: ['Photo lisible', 'The photo is readable'],
  // Advice, never a verdict: the model can be wrong, so the copy says "seems".
  pcNotDocument: [
    'Nous ne distinguons pas bien la pièce d’identité : vérifiez la photo',
    'We cannot make out the identity document: check the photo',
  ],
  pcWrongFront: [
    'On dirait le verso : le recto est le côté avec votre photo',
    'This looks like the back: the front is the side with your photo',
  ],
  pcWrongBack: [
    'On dirait le recto : le verso est le côté avec les lignes de caractères',
    'This looks like the front: the back is the side with the lines of characters',
  ],
  pcCutOff: [
    'Le document semble coupé : vérifiez que les quatre coins sont sur la photo',
    'The document looks cut off: check that all four corners are in the photo',
  ],
  pcObstructed: [
    'Quelque chose semble cacher une partie du document : vérifiez vos doigts',
    'Something seems to cover part of the document: check your fingers',
  ],
  pcGlare: [
    'Un reflet semble gêner la lecture : inclinez un peu la pièce',
    'Glare seems to hamper reading: tilt the document a little',
  ],
  pcIllegible: [
    'Le texte semble difficile à lire : si c’est le cas, reprenez plus près',
    'The text looks hard to read: if so, retake closer',
  ],

  // Back of the card
  flipTitle: ['Retournez votre carte', 'Turn your card over'],
  flipHelp: [
    'Photographiez maintenant le verso, avec ses lignes de chiffres en bas.',
    'Now photograph the back, with its lines of characters at the bottom.',
  ],
  shootBack: ['Photographier le verso', 'Photograph the back'],

  // Selfie
  selfieTitle: ['Préparez votre selfie', 'Get ready for your selfie'],
  selfieHelp: [
    'Nous comparons votre visage à la photo du document.',
    'We compare your face with the photo on the document.',
  ],
  tipFaceLight: ['Face à la lumière', 'Facing the light'],
  tipNoGlasses: ['Sans lunettes, ni chapeau', 'No glasses, no hat'],
  tipAlone: ['Seul, le visage dégagé', 'Alone, face uncovered'],
  tipLook: ['Regard vers l’objectif', 'Looking at the camera'],
  takeSelfie: ['Prendre le selfie', 'Take the selfie'],

  // Sending
  sending: ['Vérification en cours…', 'Verifying…'],
  sendingHelp: [
    'Cela prend quelques secondes. Ne quittez pas l’application.',
    'This takes a few seconds. Do not leave the app.',
  ],
  sendPhotos: ['Envoi des photos', 'Sending the photos'],
  analyse: [
    'Lecture du document et comparaison du visage',
    'Reading the document and matching the face',
  ],
  network: [
    'Connexion perdue, nouvelle tentative…',
    'Connection lost, retrying…',
  ],
  // The API answers 503: the service is busy, the upload waits and tries again.
  busy: [
    'Beaucoup de demandes en ce moment, merci de patienter…',
    'Many requests right now, please wait…',
  ],

  // Result
  doneTitle: ['Vérification envoyée', 'Verification sent'],
  doneHelp: ['C’est terminé, merci.', 'All done, thank you.'],
  verified: ['Identité vérifiée', 'Identity verified'],
  verifiedHelp: [
    'Merci, votre identité est confirmée.',
    'Thank you, your identity is confirmed.',
  ],
  review: ['Vérification en cours', 'Verification pending'],
  reviewHint: [
    'Un agent va examiner votre dossier. Vous serez informé du résultat.',
    'An agent will review your file. You will be told the result.',
  ],
  rejected: ['Vérification non aboutie', 'Verification unsuccessful'],
  rejectedHelp: [
    'Votre identité n’a pas pu être confirmée. Contactez votre interlocuteur.',
    'Your identity could not be confirmed. Contact the company that asked for it.',
  ],

  // Errors
  errUnreadableTitle: ['Document illisible', 'Document unreadable'],
  errUnreadable: [
    'Reprenez la photo dans un endroit bien éclairé, sans reflet.',
    'Take the photo again in a well-lit place, without glare.',
  ],
  errExpiredTitle: ['Session expirée', 'Session expired'],
  errExpired: [
    'Cette vérification n’est plus valable. Recommencez depuis l’application.',
    'This verification is no longer valid. Start again from the app.',
  ],
  errNetworkTitle: ['Pas de connexion', 'No connection'],
  errNetwork: [
    'Vérifiez votre connexion internet, puis réessayez.',
    'Check your internet connection, then try again.',
  ],
  errCameraTitle: ['Caméra inaccessible', 'Camera unavailable'],
  errCamera: [
    'Autorisez la caméra dans les réglages du téléphone, puis réessayez.',
    'Allow the camera in your phone settings, then try again.',
  ],
  openSettings: ['Ouvrir les réglages', 'Open settings'],
  errFileTitle: ['Fichier non reconnu', 'File not recognised'],
  errFile: [
    'Choisissez une photo au format JPG, PNG ou WebP.',
    'Choose a JPG, PNG or WebP photo.',
  ],
  errFailedTitle: ['Une erreur est survenue', 'Something went wrong'],
  // The organisation's prepaid balance is empty (402): nothing the person can fix.
  errUnavailableTitle: [
    'Service momentanément indisponible',
    'Service temporarily unavailable',
  ],
  errUnavailable: [
    'La vérification ne peut pas aboutir pour le moment. Réessayez plus tard ou contactez l’organisation qui vous l’a demandée.',
    'The verification cannot go through right now. Try again later or contact the organisation that asked you for it.',
  ],
  // Still busy after about 30 s of waiting: the session is open, the photos are kept.
  errBusy: [
    'Le service est très sollicité. Patientez une minute puis réessayez : vos photos sont conservées.',
    'The service is very busy. Wait a minute, then try again: your photos are kept.',
  ],
  // The chip step (NFC), after the document photos
  chipTitle: ['Lisez la puce du document', 'Read the document’s chip'],
  chipHelp: [
    'Posez le dos du téléphone à plat sur le document et ne bougez plus pendant quelques secondes.',
    'Lay the back of your phone flat on the document and keep still for a few seconds.',
  ],
  // Where the phone reads (its antenna) and where the chip is.
  chipWhereAndroid: [
    'Le lecteur est au milieu du dos du téléphone.',
    'The reader is in the middle of the back of the phone.',
  ],
  chipWhereIos: [
    'Le lecteur est en haut de l’iPhone : approchez ce bord du document.',
    'The reader is at the top of the iPhone: bring that edge to the document.',
  ],
  chipWherePassport: [
    'Passeport fermé, téléphone sur la couverture. Rien ne se passe ? Essayez l’autre couverture.',
    'Close the passport and lay the phone on its cover. Nothing happens? Try the other cover.',
  ],
  chipWhereCard: [
    'Téléphone au centre de la carte.',
    'Phone on the centre of the card.',
  ],
  chipGiveUp: [
    'La puce ne se lit pas. Vous pouvez continuer sans elle.',
    'The chip will not read. You can go on without it.',
  ],
  chipGiveUpRequired: [
    'La puce ne se lit pas. Déplacez doucement le téléphone sur le document, ou retirez sa coque.',
    'The chip will not read. Slide the phone slowly over the document, or take off its case.',
  ],
  // NFC turned off (Android), or no reader when the chip is required.
  nfcOffTitle: ['Activez le NFC', 'Turn on NFC'],
  nfcOffHelp: [
    'Votre téléphone peut lire la puce de votre document, mais le NFC est désactivé. Activez-le dans les réglages, puis revenez ici.',
    'Your phone can read your document’s chip, but NFC is turned off. Turn it on in the settings, then come back here.',
  ],
  nfcOpenSettings: ['Ouvrir les réglages', 'Open settings'],
  nfcBlockedTitle: [
    'Ce téléphone ne peut pas lire la puce',
    'This phone cannot read the chip',
  ],
  nfcBlockedHelp: [
    'Cette vérification demande de lire la puce de votre document, et ce téléphone n’a pas de lecteur NFC. Reprenez-la sur un téléphone qui en a un.',
    'This verification needs to read your document’s chip, and this phone has no NFC reader. Start again on a phone that has one.',
  ],
  chipFinding: ['Préparation de la lecture…', 'Getting ready to read…'],
  chipStart: ['Lire la puce', 'Read the chip'],
  chipWaiting: [
    'Approchez le téléphone du document…',
    'Bring the phone to the document…',
  ],
  chipReading: ['Lecture en cours, ne bougez plus…', 'Reading, keep still…'],
  chipCancel: ['Annuler', 'Cancel'],
  chipSkip: ['Continuer sans la puce', 'Continue without the chip'],
  chipKeyTitle: ['Vérifiez ces informations', 'Check these details'],
  chipKeyHelp: [
    'Elles figurent sur votre document et servent à ouvrir sa puce.',
    'They are printed on your document and open its chip.',
  ],
  chipNumber: ['Numéro du document', 'Document number'],
  chipBirth: ['Date de naissance (AAMMJJ)', 'Date of birth (YYMMDD)'],
  chipExpiry: ['Date d’expiration (AAMMJJ)', 'Date of expiry (YYMMDD)'],
  chipKeyBad: [
    'Vérifiez le numéro et les deux dates (6 chiffres chacune).',
    'Check the number and both dates (6 digits each).',
  ],
  chipContinue: ['Continuer', 'Continue'],
  chipLost: [
    'Le téléphone a bougé. Réessayez sans bouger.',
    'The phone moved. Try again and keep still.',
  ],
  chipDenied: [
    'La puce a refusé ces informations. Corrigez-les puis réessayez.',
    'The chip refused these details. Correct them and try again.',
  ],
  chipNotDoc: [
    'Ce n’est pas la puce d’un passeport ou d’une carte d’identité.',
    'This is not the chip of a passport or an ID card.',
  ],
  chipFailed: [
    'La puce n’a pas pu être lue. Réessayez.',
    'The chip could not be read. Try again.',
  ],
  retry: ['Réessayer', 'Try again'],
  close: ['Fermer', 'Close'],

  // Chrome
  back: ['Retour', 'Back'],
  privacy: [
    'Vos données servent uniquement à vérifier votre identité',
    'Your data is only used to verify your identity',
  ],
  privacyTraining: [
    'Vos données servent à vérifier votre identité',
    'Your data is used to verify your identity',
  ],
  secured: ['Sécurisé par', 'Secured by'],
} as const;

export type Key = keyof typeof S;

export function t(lang: Lang, k: Key): string {
  return S[k][lang === 'fr' ? 0 : 1];
}
