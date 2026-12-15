import { defineMessages } from "../config";

// Page « introuvable » (app/not-found.tsx). Un compte en attente de l'équipe y est prévenu de l'état de son dossier
// et renvoyé vers son espace, au lieu d'une simple erreur 404.
export const notFoundPage = defineMessages({
  fr: {
    label: "Page introuvable",
    title: "Cette page n’existe pas ou n’est plus disponible",
    lead: "Le lien est peut-être incomplet, ou la page a été déplacée.",
    home: "Retour à l’accueil",
    events: "Voir les salons et foires",
    contact: "Nous contacter",
    mySpace: "Aller à mon espace",
    pending: {
      label: "Compte en attente de validation",
      freelancerReview: {
        title: "Votre profil est en cours de vérification",
        lead: "L’équipe Stand-By vérifie vos documents. Cette page sera accessible dès que votre profil sera validé : vous recevrez un e-mail. En attendant, suivez l’avancement depuis votre espace.",
        action: "Suivre ma vérification",
      },
      freelancerRefused: {
        title: "Votre profil doit être complété",
        lead: "L’équipe Stand-By n’a pas pu valider votre profil en l’état. Corrigez les documents signalés dans votre profil, ou contactez-nous.",
        action: "Corriger mon profil",
      },
      signup: {
        title: "Votre inscription n’est pas terminée",
        lead: "Terminez votre inscription : l’équipe Stand-By pourra ensuite vérifier votre compte, et toutes les pages vous seront accessibles.",
        action: "Terminer mon inscription",
      },
      company: {
        title: "Votre entreprise est en cours de vérification",
        lead: "L’équipe Stand-By confirme l’identité de votre entreprise à partir du SIRET et vous préviendra par e-mail. Cela ne vous empêche pas de réserver une équipe depuis votre espace.",
        action: "Aller à mon espace",
      },
    },
  },
  en: {
    label: "Page not found",
    title: "This page doesn’t exist or is no longer available",
    lead: "The link may be incomplete, or the page has moved.",
    home: "Back to the home page",
    events: "See trade shows and fairs",
    contact: "Contact us",
    mySpace: "Go to my dashboard",
    pending: {
      label: "Account awaiting approval",
      freelancerReview: {
        title: "Your profile is being reviewed",
        lead: "The Stand-By team is checking your documents. This page will be available as soon as your profile is approved: you will receive an e-mail. In the meantime, follow the progress from your dashboard.",
        action: "Follow my review",
      },
      freelancerRefused: {
        title: "Your profile needs to be completed",
        lead: "The Stand-By team could not approve your profile as it stands. Correct the documents flagged in your profile, or contact us.",
        action: "Correct my profile",
      },
      signup: {
        title: "Your sign-up isn’t finished",
        lead: "Finish signing up: the Stand-By team can then check your account, and every page will be available to you.",
        action: "Finish signing up",
      },
      company: {
        title: "Your company is being verified",
        lead: "The Stand-By team is confirming your company’s identity from its SIRET and will tell you by e-mail. This does not stop you from booking a team from your dashboard.",
        action: "Go to my dashboard",
      },
    },
  },
  es: {
    label: "Página no encontrada",
    title: "Esta página no existe o ya no está disponible",
    lead: "Puede que el enlace esté incompleto o que la página se haya movido.",
    home: "Volver al inicio",
    events: "Ver los salones y ferias",
    contact: "Contactar",
    mySpace: "Ir a mi espacio",
    pending: {
      label: "Cuenta pendiente de validación",
      freelancerReview: {
        title: "Su perfil se está verificando",
        lead: "El equipo de Stand-By está verificando sus documentos. Esta página estará disponible en cuanto se valide su perfil: recibirá un correo electrónico. Mientras tanto, siga el avance desde su espacio.",
        action: "Seguir mi verificación",
      },
      freelancerRefused: {
        title: "Su perfil debe completarse",
        lead: "El equipo de Stand-By no ha podido validar su perfil tal como está. Corrija los documentos señalados en su perfil o contáctenos.",
        action: "Corregir mi perfil",
      },
      signup: {
        title: "Su registro no ha terminado",
        lead: "Termine su registro: el equipo de Stand-By podrá entonces verificar su cuenta y todas las páginas estarán a su disposición.",
        action: "Terminar mi registro",
      },
      company: {
        title: "Su empresa se está verificando",
        lead: "El equipo de Stand-By confirma la identidad de su empresa a partir del SIRET y le avisará por correo electrónico. Esto no le impide reservar un equipo desde su espacio.",
        action: "Ir a mi espacio",
      },
    },
  },
});
