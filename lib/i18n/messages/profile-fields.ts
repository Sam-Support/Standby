import { defineMessages } from "../config";

// Champs du profil des indépendants : photo, autres villes, spécialités « Autre », « Je viens de la part de… ».
export const profileFields = defineMessages({
  fr: {
    photo: {
      title: "Photo de profil",
      label: "Photo de profil (facultative)",
      hint: "Visage bien visible, fond neutre. JPG, PNG ou WebP, 5 Mo au maximum. Les entreprises la voient avec votre prénom et l’initiale de votre nom.",
      remove: "Retirer la photo",
      save: "Enregistrer la photo",
    },
    cities: {
      main: "Ville dans laquelle vous pouvez effectuer une mission",
      other: "Jusqu’à deux villes de plus : vous recevez aussi les missions qui s’y déroulent.",
      other1: "2e ville dans laquelle vous pouvez faire une mission",
      other2: "3e ville dans laquelle vous pouvez faire une mission",
      also: (list: string) => `aussi ${list}`,
    },
    specialties: {
      other: "Autre",
      otherHint: "Jusqu’à 3 spécialités qui ne sont pas dans la liste.",
      otherField: (n: number) => `Autre spécialité ${n}`,
      otherPlaceholder: "Ex. : cosmétique",
    },
    referral: {
      label: "Vous venez de la part de qui ? (facultatif)",
      placeholder: "Nom de la personne, de l’école ou de l’agence",
    },
    publicProfile: {
      title: "Profil public",
      consent: "J’accepte d’apparaître sur les pages publiques de Stand-By quand l’équipe met mon profil à l’honneur",
      hint: "Sont montrés : votre prénom et l’initiale de votre nom, votre photo, vos villes, votre poste, vos spécialités, vos langues, votre note, votre nombre de salons et les logos des entreprises de vos missions. Jamais votre téléphone ni votre adresse e-mail. Vous pouvez décocher à tout moment.",
      save: "Enregistrer",
      featured: "Votre profil est à l’honneur sur l’accueil et la page des profils vérifiés.",
      featuredPending: "L’équipe a mis votre profil à l’honneur : cochez la case pour qu’il apparaisse.",
      clients: "Logos des entreprises avec qui vous avez déjà effectué une mission",
      noClients: "Les logos apparaissent ici après vos missions, pour les entreprises qui acceptent d’être citées.",
    },
  },
  en: {
    photo: {
      title: "Profile photo",
      label: "Profile photo (optional)",
      hint: "Face clearly visible, plain background. JPG, PNG or WebP, 5 MB max. Companies see it with your first name and the initial of your last name.",
      remove: "Remove the photo",
      save: "Save the photo",
    },
    cities: {
      main: "City where you can take on an assignment",
      other: "Up to two more cities: you also receive the assignments held there.",
      other1: "2nd city where you can take on an assignment",
      other2: "3rd city where you can take on an assignment",
      also: (list: string) => `also ${list}`,
    },
    specialties: {
      other: "Other",
      otherHint: "Up to 3 specialities that are not in the list.",
      otherField: (n: number) => `Other speciality ${n}`,
      otherPlaceholder: "E.g. cosmetics",
    },
    referral: {
      label: "Who referred you? (optional)",
      placeholder: "Name of the person, school or agency",
    },
    publicProfile: {
      title: "Public profile",
      consent: "I agree to appear on Stand-By’s public pages when the team features my profile",
      hint: "Shown: your first name and last-name initial, photo, cities, role, specialties, languages, rating, number of shows and the logos of the companies you worked for. Never your phone number or email address. You can untick this at any time.",
      save: "Save",
      featured: "Your profile is featured on the home page and the vetted profiles page.",
      featuredPending: "The team has featured your profile: tick the box for it to appear.",
      clients: "Logos of the companies you have already worked for",
      noClients: "Logos appear here after your assignments, for companies that agree to be named.",
    },
  },
  es: {
    photo: {
      title: "Foto de perfil",
      label: "Foto de perfil (opcional)",
      hint: "Rostro bien visible, fondo neutro. JPG, PNG o WebP, 5 MB como máximo. Las empresas la ven con su nombre y la inicial de su apellido.",
      remove: "Quitar la foto",
      save: "Guardar la foto",
    },
    cities: {
      main: "Ciudad en la que puede realizar una misión",
      other: "Hasta dos ciudades más: también recibe las misiones que se celebran allí.",
      other1: "2.ª ciudad en la que puede realizar una misión",
      other2: "3.ª ciudad en la que puede realizar una misión",
      also: (list: string) => `también ${list}`,
    },
    specialties: {
      other: "Otra",
      otherHint: "Hasta 3 especialidades que no están en la lista.",
      otherField: (n: number) => `Otra especialidad ${n}`,
      otherPlaceholder: "Ej.: cosmética",
    },
    referral: {
      label: "¿De parte de quién viene? (opcional)",
      placeholder: "Nombre de la persona, la escuela o la agencia",
    },
    publicProfile: {
      title: "Perfil público",
      consent: "Acepto aparecer en las páginas públicas de Stand-By cuando el equipo destaque mi perfil",
      hint: "Se muestran: su nombre y la inicial de su apellido, su foto, sus ciudades, su puesto, sus especialidades, sus idiomas, su valoración, su número de ferias y los logotipos de las empresas de sus misiones. Nunca su teléfono ni su correo electrónico. Puede desmarcarlo en cualquier momento.",
      save: "Guardar",
      featured: "Su perfil está destacado en la página de inicio y en la de perfiles verificados.",
      featuredPending: "El equipo ha destacado su perfil: marque la casilla para que aparezca.",
      clients: "Logotipos de las empresas con las que ya ha realizado una misión",
      noClients: "Los logotipos aparecen aquí después de sus misiones, para las empresas que aceptan ser citadas.",
    },
  },
});
