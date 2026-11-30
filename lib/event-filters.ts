import { and, eq, or } from "drizzle-orm";
import * as s from "@/db/schema";

/**
 * Visibilité des salons et foires.
 * - Public : publié par l'équipe et validé. Les salons proposés par une entreprise restent en attente (non publiés)
 *   jusqu'à la validation de l'équipe Stand-By.
 * - Réservable par une entreprise : public, ou proposé par elle et encore en attente. Elle peut ainsi continuer sa
 *   réservation ; l'envoi à l'équipe est bloqué tant que le salon n'est pas validé (confirmationIssues).
 */
export const publicEvent = () => and(eq(s.events.published, true), eq(s.events.reviewStatus, "valide"));

export const bookableEvent = (companyId: string) =>
  or(publicEvent(), and(eq(s.events.submittedByCompanyId, companyId), eq(s.events.reviewStatus, "en_attente")));
