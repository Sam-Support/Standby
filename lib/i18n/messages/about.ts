import { defineMessages } from "../config";

// Page « À propos » : texte de l'associé (document « Page à propos stand-by »), traduit en anglais et en espagnol.
// Les chiffres du marché viennent de l'Observatoire UNIMEV des événements, année 2025 (salons professionnels).

/** Source des chiffres du marché, citée sous les chiffres. */
export const UNIMEV_SOURCE_URL = "https://www.unimev.fr/wp-content/uploads/2026/04/3-Observatoire-UNIMEV-des-evenements-annee-2025.pdf";

export const about = defineMessages({
  fr: {
    meta: "À propos",
    metaDescription:
      "Stand-By met en relation les entreprises exposantes et des professionnels disponibles pour renforcer leurs stands sur les salons, foires et événements en France.",
    label: "À propos",
    title: "À propos de Stand-By",
    lead: "Le renfort professionnel qui fait la différence sur vos salons !",
    who: {
      title: "Qui sommes-nous ?",
      body: [
        "Stand-By est né d’un constat simple : après plusieurs années à parcourir les salons professionnels et les événements en France et à l’international, nous avons constaté un véritable manque de personnel qualifié pour accompagner les entreprises sur leurs stands.",
        "Trop souvent, les exposants se retrouvent confrontés aux mêmes difficultés : manque de ressources pendant les heures de forte affluence, absence d’un commercial disponible, besoin d’un interlocuteur maîtrisant une langue étrangère ou encore imprévu de dernière minute.",
        "Pourtant, un salon professionnel représente un investissement important. Chaque visiteur peut être un prospect, chaque échange une opportunité commerciale et chaque contact un futur client.",
      ],
    },
    market: {
      title: "Un marché qui évolue, des besoins qui grandissent",
      body: "En France, l’UNIMEV a relevé en 2025 une progression de 4,9 % du nombre d’exposants et de 12,2 % des visites dans les salons professionnels suivis, à périmètre constant par rapport aux éditions précédentes.",
      statsLabel: "Salons professionnels en France, 2025",
      stats: [
        ["+4,9 %", "d’exposants"],
        ["+12,2 %", "de visites"],
      ] as [string, string][],
      context: "Dans ce contexte, disposer des bonnes personnes au bon moment devient un véritable enjeu commercial.",
      source: "Source :",
      sourceLink: "Observatoire UNIMEV des événements, année 2025 (PDF)",
    },
    concept: {
      title: "Notre concept : simplifier le recrutement de renforts événementiels",
      body: [
        "Avec Stand-By, nous souhaitons faciliter la mise en relation entre les entreprises exposantes et des professionnels disponibles pour intervenir ponctuellement sur les salons, foires et événements.",
        "Notre ambition est simple : vous permettre de trouver rapidement la bonne personne pour renforcer vos équipes, accueillir vos visiteurs, présenter vos produits et services, qualifier vos prospects et générer des leads commerciaux.",
      ],
      intro: "Stand-By, c’est une solution pensée pour :",
      benefits: [
        ["Gagner du temps", "simplifier vos démarches de recherche et de recrutement."],
        ["Maîtriser vos coûts", "limiter les frais de déplacement et les contraintes liées à la mobilisation de vos équipes habituelles."],
        ["Gagner en efficacité", "disposer de renforts adaptés à vos besoins, aux horaires et à la durée de votre événement."],
        ["Découvrir de nouveaux talents", "identifier de futurs collaborateurs ou commerciaux parmi les profils rencontrés sur le terrain."],
      ] as [string, string][],
    },
    team: {
      title: "Deux entrepreneurs, une ambition commune",
      founders: ["Samuel", "Julien"],
      body: [
        "Derrière Stand-By, il y a Samuel et Julien.",
        "Deux profils complémentaires, réunis par une expérience du développement commercial, des salons professionnels et de la relation client.",
        "Nous connaissons les réalités du terrain, les contraintes des exposants et surtout l’importance de transformer une présence sur un salon en véritables opportunités commerciales.",
      ],
    },
    goal: "Notre objectif : faire de chaque événement une véritable opportunité de business.",
    tagline: "Stand-By : le bon renfort, au bon endroit, au bon moment.",
    book: "Réserver mon équipe",
    freelancer: "Je suis indépendant·e",
    contact: "Nous contacter",
  },
  en: {
    meta: "About us",
    metaDescription:
      "Stand-By connects exhibitors with professionals available to strengthen their booths at trade shows, fairs and events in France.",
    label: "About us",
    title: "About Stand-By",
    lead: "The professional back-up that makes the difference at your trade shows!",
    who: {
      title: "Who are we?",
      body: [
        "Stand-By grew out of a simple observation: after several years of attending trade shows and events in France and abroad, we saw a real shortage of qualified staff to support companies on their booths.",
        "All too often, exhibitors face the same difficulties: not enough people during peak hours, no sales rep available, the need for someone who speaks a foreign language, or a last-minute hitch.",
        "Yet a trade show is a major investment. Every visitor can be a prospect, every conversation a business opportunity and every contact a future customer.",
      ],
    },
    market: {
      title: "A changing market, growing needs",
      body: "In France, UNIMEV recorded in 2025 a 4.9% increase in the number of exhibitors and a 12.2% increase in visits at the trade shows it tracks, on a like-for-like basis compared with previous editions.",
      statsLabel: "Trade shows in France, 2025",
      stats: [
        ["+4.9%", "exhibitors"],
        ["+12.2%", "visits"],
      ] as [string, string][],
      context: "In this context, having the right people at the right time becomes a real commercial challenge.",
      source: "Source:",
      sourceLink: "UNIMEV events observatory, 2025 (PDF, in French)",
    },
    concept: {
      title: "Our concept: making it simple to hire event back-up",
      body: [
        "With Stand-By, we want to make it easier to connect exhibiting companies with professionals available to work on an ad hoc basis at trade shows, fairs and events.",
        "Our ambition is simple: to help you quickly find the right person to strengthen your team, welcome your visitors, present your products and services, qualify your prospects and generate sales leads.",
      ],
      intro: "Stand-By is a solution designed to help you:",
      benefits: [
        ["Save time", "simplify your search and hiring process."],
        ["Control your costs", "limit travel expenses and the constraints of mobilising your usual teams."],
        ["Be more effective", "get back-up suited to your needs, to the opening hours and to the length of your event."],
        ["Discover new talent", "spot future colleagues or sales reps among the profiles you meet in the field."],
      ] as [string, string][],
    },
    team: {
      title: "Two entrepreneurs, one shared ambition",
      founders: ["Samuel", "Julien"],
      body: [
        "Behind Stand-By are Samuel and Julien.",
        "Two complementary profiles, brought together by experience in business development, trade shows and customer relations.",
        "We know the realities on the ground, the constraints exhibitors face and, above all, how important it is to turn a presence at a trade show into real business opportunities.",
      ],
    },
    goal: "Our goal: to make every event a real business opportunity.",
    tagline: "Stand-By: the right back-up, in the right place, at the right time.",
    book: "Book my team",
    freelancer: "I’m a freelancer",
    contact: "Contact us",
  },
  es: {
    meta: "Quiénes somos",
    metaDescription:
      "Stand-By pone en contacto a las empresas expositoras con profesionales disponibles para reforzar sus stands en salones, ferias y eventos en Francia.",
    label: "Quiénes somos",
    title: "Acerca de Stand-By",
    lead: "¡El refuerzo profesional que marca la diferencia en sus salones!",
    who: {
      title: "¿Quiénes somos?",
      body: [
        "Stand-By nació de una constatación sencilla: tras varios años recorriendo salones profesionales y eventos en Francia y en el extranjero, constatamos una verdadera falta de personal cualificado para acompañar a las empresas en sus stands.",
        "Con demasiada frecuencia, los expositores se enfrentan a las mismas dificultades: falta de recursos en las horas de mayor afluencia, ningún comercial disponible, la necesidad de un interlocutor que domine un idioma extranjero o un imprevisto de última hora.",
        "Sin embargo, un salón profesional representa una inversión importante. Cada visitante puede ser un cliente potencial, cada conversación una oportunidad comercial y cada contacto un futuro cliente.",
      ],
    },
    market: {
      title: "Un mercado que evoluciona, necesidades que crecen",
      body: "En Francia, UNIMEV registró en 2025 un aumento del 4,9 % en el número de expositores y del 12,2 % en las visitas a los salones profesionales analizados, en un perímetro constante respecto a las ediciones anteriores.",
      statsLabel: "Salones profesionales en Francia, 2025",
      stats: [
        ["+4,9 %", "de expositores"],
        ["+12,2 %", "de visitas"],
      ] as [string, string][],
      context: "En este contexto, contar con las personas adecuadas en el momento adecuado se convierte en un verdadero reto comercial.",
      source: "Fuente:",
      sourceLink: "Observatorio de eventos de UNIMEV, año 2025 (PDF, en francés)",
    },
    concept: {
      title: "Nuestro concepto: simplificar la contratación de refuerzos para eventos",
      body: [
        "Con Stand-By, queremos facilitar el contacto entre las empresas expositoras y profesionales disponibles para intervenir de forma puntual en salones, ferias y eventos.",
        "Nuestra ambición es sencilla: que encuentre rápidamente a la persona adecuada para reforzar sus equipos, recibir a sus visitantes, presentar sus productos y servicios, cualificar a sus clientes potenciales y generar leads comerciales.",
      ],
      intro: "Stand-By es una solución pensada para:",
      benefits: [
        ["Ganar tiempo", "simplificar sus gestiones de búsqueda y contratación."],
        ["Controlar sus costes", "limitar los gastos de desplazamiento y las limitaciones de movilizar a sus equipos habituales."],
        ["Ganar en eficacia", "contar con refuerzos adaptados a sus necesidades, a los horarios y a la duración de su evento."],
        ["Descubrir nuevos talentos", "identificar a futuros colaboradores o comerciales entre los perfiles que conozca sobre el terreno."],
      ] as [string, string][],
    },
    team: {
      title: "Dos emprendedores, una ambición común",
      founders: ["Samuel", "Julien"],
      body: [
        "Detrás de Stand-By están Samuel y Julien.",
        "Dos perfiles complementarios, unidos por su experiencia en desarrollo comercial, salones profesionales y relación con el cliente.",
        "Conocemos la realidad del terreno, las limitaciones de los expositores y, sobre todo, la importancia de convertir la presencia en un salón en verdaderas oportunidades comerciales.",
      ],
    },
    goal: "Nuestro objetivo: hacer de cada evento una verdadera oportunidad de negocio.",
    tagline: "Stand-By: el refuerzo adecuado, en el lugar adecuado, en el momento adecuado.",
    book: "Reservar mi equipo",
    freelancer: "Soy independiente",
    contact: "Contactar",
  },
});
