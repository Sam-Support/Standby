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
      other: "Autres villes où vous pouvez travailler (2 au maximum)",
      other1: "Autre ville 1",
      other2: "Autre ville 2",
      also: (list: string) => `aussi ${list}`,
    },
    specialties: {
      other: "Autre",
      otherHint: "Jusqu’à 3 spécialités qui ne sont pas dans la liste.",
      otherField: (n: number) => `Autre spécialité ${n}`,
      otherPlaceholder: "Ex. : cosmétique",
    },
    referral: {
      label: "Je viens de la part de… (facultatif)",
      placeholder: "Nom de la personne, de l’école ou de l’agence",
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
      other: "Other cities where you can work (2 max)",
      other1: "Other city 1",
      other2: "Other city 2",
      also: (list: string) => `also ${list}`,
    },
    specialties: {
      other: "Other",
      otherHint: "Up to 3 specialities that are not in the list.",
      otherField: (n: number) => `Other speciality ${n}`,
      otherPlaceholder: "E.g. cosmetics",
    },
    referral: {
      label: "Referred by… (optional)",
      placeholder: "Name of the person, school or agency",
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
      other: "Otras ciudades donde puede trabajar (2 como máximo)",
      other1: "Otra ciudad 1",
      other2: "Otra ciudad 2",
      also: (list: string) => `también ${list}`,
    },
    specialties: {
      other: "Otra",
      otherHint: "Hasta 3 especialidades que no están en la lista.",
      otherField: (n: number) => `Otra especialidad ${n}`,
      otherPlaceholder: "Ej.: cosmética",
    },
    referral: {
      label: "Vengo de parte de… (opcional)",
      placeholder: "Nombre de la persona, la escuela o la agencia",
    },
  },
});
