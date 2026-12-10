# À faire — état au 16 novembre 2026

Le produit est terminé côté code : réservation, espaces entreprise et commercial, administration, facturation
et autofacturation, trois langues, e-mails Resend, version mobile revue, logos contrôlés. Les corrections de la
revue de sécurité sont faites. Tout est testé : 134 tests unitaires, 71 tests de bout en bout sur le build de
production, dont 5 sur téléphone. L'hébergement est passé du VPS à **Vercel + Supabase** (ADR-003).

**Le site est en ligne sur https://www.stand-by.fr** (`stand-by.fr` y renvoie), avec Stripe en mode test : on
peut tout essayer, aucun vrai paiement ne passe encore.

Ce qui reste est surtout humain. Le détail pas à pas est dans [`06-MISE-EN-LIGNE.md`](06-MISE-EN-LIGNE.md) :
cette liste dit **quoi**, **dans quel ordre** et **qui**.

Légende : 🧑 vous · ⚖️ avocat ou expert-comptable · 🤖 Claude peut le faire sur demande.

---

## 1. Le code dans `main`

- [x] 5 novembre : PR #7 fusionnée (tout l'historique), PR #1 à #6 fermées.
- [x] 14 novembre : PR #8 (passage sur Vercel) fusionnée. **Désormais, chaque fusion dans `main` met en
      production.**

## 2. Mettre en ligne (tutoriel, étapes 2 à 7)

Déjà fait par 🤖 : les deux projets Supabase (production et `standby-staging`, Francfort) avec leurs buckets
`private` et `public` ; le projet Vercel `standby-salons` relié au dépôt, avec `SUPABASE_URL`, `SUPABASE_ANON_KEY`
et les secrets `AUTH_SECRET`, `ENCRYPTION_KEY`, `CRON_SECRET` (générés, un jeu par environnement).

| | Tâche | Qui | Durée indicative |
|---|---|---|---|
| [x] | Vercel : domaine branché, `www.stand-by.fr` principal, `stand-by.fr` y renvoie, HTTPS actif ; SPF de la messagerie remis chez Nuxit ([`09-DOMAINE.md`](09-DOMAINE.md)) | 🧑 | fait le 14 novembre |
| [x] | Supabase : mot de passe de chaque base, chaînes *Transaction pooler* et *Session pooler*, clé secrète ; collés dans Vercel | 🧑 | fait |
| [x] | Resend : domaine d'envoi `notification.stand-by.fr` (Irlande), DKIM, SPF, DMARC, clé, webhooks staging et production (200) ([`05-EMAILS.md`](05-EMAILS.md)) | 🧑 | fait |
| [x] | Stripe Connect **en mode test** : clé, deux destinations webhook en staging et en production (200), SEPA et cartes ([`08-STRIPE.md`](08-STRIPE.md)) | 🧑 | fait |
| [ ] | Facultatif : clé INSEE (SIRENE), application HubSpot, clé Anthropic (cartes de visite) | 🧑 | 15 min chacun |
| [x] | Vercel : variables posées (dont `APP_URL`), production redéployée ; `/api/health?db=1` répond, le Schedule tourne | 🤖 | fait |
| [x] | Premier administrateur après le premier déploiement : inscription (étape 1) avec votre mot de passe, puis promotion dans Supabase (tutoriel, étape 7 ; 🤖 peut faire la promotion) ; contrôles de `/admin` et de `/admin/emails` | 🧑 | 15 min |

## 2 bis. Mode manuel (en attendant Stripe en mode réel)

Depuis le 17 novembre 2026, la production tourne avec `PAYMENT_MODE=manuel` (variable Vercel, environnement
Production). Aucun argent ne passe par Stripe ; Stripe reste branché pour plus tard.

- **Ce qui change pour l'entreprise** : pas de moyen de paiement à enregistrer ; la réservation est confirmée
  directement, l'équipe la contacte pour le contrat. Elle voit les commerciaux en « Prénom N. », sans téléphone,
  tant que l'équipe n'a pas cliqué **« Autoriser le contact »** sur la réservation (`/admin/reservations/…`). Le
  commercial ne voit pas non plus le téléphone du référent avant ce clic.
- **Ce qui change pour le commercial** : pas de compte Stripe à ouvrir ; LinkedIn ou Instagram (au moins l'un des
  deux) demandés à l'inscription, visibles seulement dans `/admin/inscrits`.
- **E-mails d'étape à `SUPPORT_EMAIL`** (catégorie « equipe », lisibles aussi dans `/admin/emails`) : inscription
  terminée d'une entreprise, dossier d'un commercial, réservation confirmée, mission acceptée ou refusée, équipe
  complète, désistement, annulation, facture à encaisser, nouvel avis. Chacun contient la fiche complète de la
  réservation (société, SIRET, contact, salon, jours, postes, commission, équipe avec coordonnées) pour établir
  les contrats. Si `SUPPORT_EMAIL` manque, `/admin` l'indique et aucun e-mail d'étape ne part.
- **À faire à la main, puis à noter dans l'administration** :
  - virement de l'entreprise reçu → **« Paiement reçu »** (réservation ou `/admin/finances`) : la réservation passe
    en payée, les autofactures et la paie des commerciaux sont programmées ;
  - virement fait au commercial → **« Virement fait »** dans `/admin/finances` ;
  - avoir d'une annulation déjà payée → rembourser par virement, puis **« Remboursé par virement »**.
- **Revenir à Stripe** : supprimer `PAYMENT_MODE` dans Vercel (ou le vider) et redéployer.

## 2 ter. Formules, commission et avis (17 novembre 2026)

- **Formule « Prospection dans les allées »** : des prospecteurs autonomes (nouveau poste, 30 €/h plancher)
  prospectent sur le salon sans stand. L'entreprise décrit ses cibles dans le brief (obligatoire). Lien direct :
  `/reserver/nouveau?formule=prospection`. Les commerciaux cochent ce poste dans leur profil. 🧑 Rappel J-7 :
  badges **visiteur** (et non exposant) à demander à l'organisateur.
- **Commission des commerciaux**, réglée par l'entreprise à l'étape équipe : aucune, par lead qualifié (5 € par
  défaut) ou en % des ventes réalisées sur le stand (5 % par défaut ; pas pour la prospection). Après le salon,
  l'entreprise indique avec les heures le nombre de leads retenus (pré-rempli avec les leads remontés) ou le montant
  des ventes HT. La commission s'ajoute à la facture (frais de service compris) et à la paie du commercial.
  🧑 Valeurs proposées par défaut et tarif plancher du prospecteur réglables dans `/admin/tarification`.
- **Avis sur l'accueil** : dans `/admin/avis`, « Publier sur l'accueil » affiche un avis (avec commentaire) sur la
  page d'accueil. Le nom de la société n'apparaît que si elle a coché l'accord en laissant l'avis ; sinon
  « Exposant » et son secteur. Le commercial y figure en prénom et initiale. La section reste masquée tant
  qu'aucun avis n'est publié.
- [ ] ⚖️ CGV et contrats : formule prospection (badge visiteur, règlement des salons sur la prospection dans les
      allées), commission sur résultats déclarés par l'entreprise, paiement par virement pendant le mode manuel.
- [ ] ⚖️ Politique de confidentialité : liens LinkedIn et Instagram des commerciaux (vérification du profil,
      vus par l'équipe seulement) ; publication des avis avec le nom de la société sur accord.

## 2 quater. Cahier des charges de l'associé (30 novembre 2026)

- **Menu principal** : Événements (`/evenements`, calendrier public filtrable) · Nos offres (`/offres`, menu
  déroulant : hôtesse, traducteur, commercial, démonstrateur, commercial détaché = prospection autonome) ·
  Entreprises (`/entreprises`, ou l'espace entreprise une fois connecté) · Indépendants (`/independants`, ou
  l'espace commercial). Bouton « Réserver une équipe » à droite ; sur petit écran, bouton « Menu ».
- **« Ajouter un événement »** (fin d'inscription, espace entreprise, choix du salon) : le salon proposé reste
  privé jusqu'à la validation de l'équipe dans `/admin/salons/propositions` (« Valider et publier », ou « Refuser »
  avec un motif, éventuellement « doublon de » un salon existant). L'entreprise peut continuer sa réservation ;
  l'envoi aux commerciaux attend la validation. 🧑 Vérifier chaque proposition sur le site de l'organisateur.
- **Profil des indépendants** : photo de profil (vue par les entreprises dès la sélection, avec « Prénom N. »),
  jusqu'à 2 autres villes (prises en compte dans le matching), spécialités « Autre » (3 au maximum), « Je viens de
  la part de… » (vu par l'équipe seulement). Fiche admin modifiable : `/admin/inscrits/[id]` (« Fiche et
  modification »), chaque changement journalisé.
- **Mot de passe** : bouton « œil » pour afficher les caractères, sur tous les formulaires.
- **Logos des salons** : affichés **même sans accord écrit** dès qu'ils respectent le format (LOGO_RULES
  inchangées : 240 × 60 px minimum, du carré au bandeau 5 fois plus large que haut). Mention sous les listes : « Les
  logos et marques appartiennent à leurs organisateurs ; Stand-By n'est pas affilié… Retrait sur simple demande ».
  Sur demande d'un organisateur : « Retirer le logo » dans la fiche du salon.
- **Import des salons** : colonnes « Lieu », « Logo (URL) » et « Vérifié le » ajoutées au modèle Excel ; les logos
  sont téléchargés et contrôlés après l'import puis toutes les 15 minutes (bouton « Récupérer les logos
  manquants ») ; réimporter un fichier ignore les salons déjà présents.
- [ ] ⚖️ Logos affichés sans accord écrit de l'organisateur (droit des marques, droit d'auteur sur le logo) : faire
      valider la mention de non-affiliation et la procédure de retrait par l'avocat.
- [ ] ⚖️ Politique de confidentialité : photo de profil des indépendants visible par les entreprises avant
      l'autorisation de contact (et sur l'accueil pour le profil à l'honneur), champ « Je viens de la part de… ».
- [ ] 🧑 Relire le fichier des salons et foires 2027 avant son import en production : `scripts/data/salons-2027.xlsx`
      (110 événements nouveaux dans 27 villes, dates lues sur les sites officiels ou les agendas des parcs d'exposition ;
      colonnes « Source » et « Remarque » pour la relecture, ignorées par l'import ; feuille « Déjà en ligne » : 34 salons
      déjà au calendrier sous un autre nom, non importés). Régénérer après une correction du fichier
      `scripts/data/salons-2027.json` : `npx tsx scripts/build-salons-2027.ts --check` (essai d'import en local compris).
      Puis `/admin/salons` → « Importer un fichier ». Logos : 12 trouvés et contrôlés ; les autres s'affichent sous la
      forme du nom sur fond de couleur, à compléter dans la fiche du salon (`npx tsx scripts/find-logos.ts` cherche ceux
      des salons qui ont un site).

## 2 quinquies. Retours de l'associé sur schémas (8 décembre 2026)

- **Accueil** : bandeau « Salons pros et foires » ; accroche « Votre équipe au complet sur votre stand. » puis les
  avantages (une seule facture, une équipe performante, leads directement dans le CRM) ; bouton « Je suis
  indépendant·e » ; flèches ‹ › sur le carrousel des prochains événements ; « Comment ça marche pour les entreprises »,
  « Trois étapes, zéro stress » ; « Prochains salons à staffer » en bande qui défile (12 salons, flèches ‹ ›).
- **Notre top commercial** : plusieurs profils à l'honneur (flèches ‹ ›), villes à côté du poste (« Chef·fe de stand ·
  Paris - Rennes - Lyon »), logos des entreprises de ses missions terminées après « Profil vérifié », bouton « Voir
  d'autres profils vérifiés » vers la nouvelle page publique **`/profils`**.
- **Accord de l'indépendant** : un profil à l'honneur n'apparaît sur l'accueil et `/profils` que si l'indépendant a
  coché « Profil public » dans « Mon profil » (retirable à tout moment, journalisé). L'admin voit « à l'honneur, en
  attente de son accord ». 🧑 Le profil actuellement à l'honneur en production doit cocher la case pour réapparaître.
- **Logos des entreprises** : ajoutés par l'équipe dans `/admin/inscrits` (« Dernières entreprises inscrites ») avec la
  case « Accord écrit de l'entreprise pour afficher ce logo comme référence » (date conservée). Affichés seulement pour
  les missions terminées (heures validées ou payées), au format LOGO_RULES. Retirés à la suppression du compte.
- **Page « Inscription et connexion »** : carte « Indépendant·e » (commercial·e, démonstrateur·rice, hôte·sse,
  traducteur·rice ; facturation chaque fin de semaine), bouton orange « Créer un compte indépendant ».
- **Mon profil** : « Ville dans laquelle vous pouvez effectuer une mission », « 2e / 3e ville… » (aussi à
  l'inscription et dans la fiche admin) ; « Vous venez de la part de qui ? » modifiable ; logos des entreprises de
  ses missions.
- [ ] ⚖️ Page publique `/profils` et accueil : photo, prénom, initiale, villes et références clients publiés avec
      l'accord de l'indépendant (case « Profil public ») ; logos clients avec l'accord écrit de l'entreprise. Faire
      valider les textes d'accord et la politique de confidentialité par l'avocat.
- [ ] 🧑 Recueillir par écrit l'accord des entreprises avant de cocher la case du logo de référence.

## 3. Contenu, juridique, métier

- [ ] ⚖️ Compléter les passages `[…]` des textes juridiques : éditeur, hébergeur, délais et pénalités, barème
      d'annulation, durées de conservation, DPO. Fichiers : `lib/content/legal.ts`, puis les versions
      `legal-en.ts` et `legal-es.ts`. 🤖 peut reporter les textes validés et faire les traductions.
- [ ] 🧑 Coordonnées du support : `app/contact/page.tsx`. Identité de l'éditeur sur les factures, avoirs et
      autofactures (voir le tableau de l'étape 8 du tutoriel). 🤖 peut le faire si vous donnez les informations.
- [ ] ⚖️ Statut des commerciaux indépendants (risque de requalification).
- [ ] ⚖️ Mandat d'autofacturation, mentions des autofactures, TVA des indemnités d'annulation.
- [ ] ⚖️ DAC7 : obligations de déclaration de la plateforme (voir aussi le point 6).
- [ ] 🧑 Tarification dans `/admin/tarification` : frais de service, commission, tarifs plancher, barème
      d'annulation. Le simulateur et les arguments chiffrés de la page d'accueil reprennent ces valeurs.
- [ ] 🧑 « Notre top commercial » : choisir le profil à l'honneur dans `/admin/inscrits` (« Tous les commerciaux »,
      bouton « Mettre à l'honneur »). Un seul à la fois ; la section de l'accueil reste masquée tant qu'aucun n'est
      choisi. Le commercial reçoit une notification.
- [ ] ⚖️ Politique de confidentialité : mentionner l'affichage public du commercial à l'honneur (prénom, initiale
      du nom, ville, poste, spécialités, langues, note, nombre de salons) et le retrait sur simple demande.
- [ ] ⚖️ Contrôle des mots de passe divulgués : à l'inscription, à la réinitialisation et au changement de mot de
      passe, l'appli interroge Have I Been Pwned (service Pwned Passwords), en n'envoyant que 5 caractères de
      l'empreinte SHA-1 du mot de passe. À mentionner dans la politique de confidentialité si l'avocat le juge utile.
      Réglage : `PWNED_PASSWORDS_URL` (`off` pour couper).
- [ ] ⚖️ Relances d'inscription (J+1, J+3, J+7, voir [`05-EMAILS.md`](05-EMAILS.md)) : faire confirmer qu'elles
      relèvent bien du suivi de compte, et fixer la durée de conservation des comptes jamais terminés (aujourd'hui
      ils sont gardés sans limite).
- [ ] 🧑 Calendrier réel des salons : modèle Excel à télécharger dans `/admin/salons` (« Télécharger le modèle
      Excel »), rempli puis réimporté (le CSV marche aussi). Dates à vérifier ensuite sur le site de l'organisateur ;
      logos indiqués dans la colonne « Logo (URL) », téléchargés automatiquement (voir section 2 quater).

## 4. Recette, puis ouverture

- [ ] 🧑 Recette complète sur le vrai domaine, sur téléphone et sur ordinateur, en français, en anglais et en
      espagnol (liste à cocher : étape 9 du tutoriel).
- [ ] 🧑 Vérifier dans les en-têtes d'un e-mail reçu `spf=pass`, `dkim=pass` et `dmarc=pass`.
- [ ] 🧑 Passer Stripe en réel ([`08-STRIPE.md`](08-STRIPE.md), étape 7) : activation du compte, réglages Connect
      en live (dont le support Accounts v1, ou migration vers Accounts v2 🤖), clé `sk_live_…` et deux nouvelles
      destinations webhook en Production, puis *Redeploy*.
- [ ] 🧑 Supprimer les comptes et données de test.

## 5. Sécurité et exploitation avant l'ouverture

- [ ] 🧑 Double authentification sur GitHub, le registraire, Vercel, Supabase, Stripe et Resend.
- [ ] 🤖 Épingler les GitHub Actions par empreinte (SHA) au lieu de `@v4`.
- [ ] 🧑 Protéger la branche `main` sur GitHub : CI verte obligatoire avant fusion (la fusion met en production).
- [ ] 🧑 Supervision externe de `https://www.stand-by.fr/api/health?db=1`, avec alerte après deux échecs.
- [ ] 🧑 (🤖 pour l'intégration) Suivi des erreurs : Sentry ou équivalent, via la place de marché Vercel.
- [ ] ⚖️ Mentions légales : Vercel Inc. est une société américaine (fonctions exécutées à Francfort) ; faire
      valider la formulation du transfert de données et le DPA Vercel.
- [ ] 🧑 Test de restauration d'une sauvegarde Supabase.
- [ ] 🧑 Test d'intrusion par un prestataire, avant d'accueillir de vraies pièces d'identité.
- [ ] 🧑 DMARC : passer à `p=quarantine` au bout de 2 à 4 semaines sans échec, puis à `p=reject`.

## 6. Évolutions possibles (après l'ouverture)

Points relevés pendant les revues, non bloquants pour ouvrir, tous 🤖 :

- Double authentification pour les comptes administrateur.
- Sessions révocables côté serveur (« déconnecter tous les appareils » sans changer de mot de passe).
- DAC7 : collecter la date de naissance et le numéro fiscal des commerciaux, et compléter l'export.
- Alerte si les tâches planifiées ne tournent plus depuis une heure.
- Dépendance `uuid` signalée par `npm audit` via `exceljs` : non exploitable ici, à mettre à jour dès
  qu'exceljs publie une version corrigée.
- Autres CRM que HubSpot : Salesforce, Pipedrive.
- Outil de mesure d'audience, si besoin : le bandeau de consentement est prêt.
- Tests de charge avant une montée en volume.

---

Références : [`06-MISE-EN-LIGNE.md`](06-MISE-EN-LIGNE.md) (pas à pas), [`05-EMAILS.md`](05-EMAILS.md)
(e-mails), [`../.10x/reviews/`](../.10x/reviews/) (revues de sécurité et de qualité), [`../README.md`](../README.md)
(fonctionnement).
