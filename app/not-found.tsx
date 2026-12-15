import { IconChip, type IconName } from "@/components/icons";
import Link from "@/components/link";
import { getCurrentCompany, getCurrentFreelancer, getCurrentUser } from "@/lib/auth/session";
import { notFoundPage } from "@/lib/i18n/messages/not-found";
import { getMessages } from "@/lib/i18n/server";

type Pending = "freelancerReview" | "freelancerRefused" | "signup" | "company";

const SPACE = { exposant: "/entreprise", commercial: "/commercial", admin: "/admin" } as const;

/** Compte connecté en attente de l'équipe Stand-By (ou inscription inachevée), avec la page où en suivre l'état. */
async function pendingState(): Promise<{ kind: Pending; href: string } | null> {
  const user = await getCurrentUser();
  if (user?.role === "commercial") {
    const f = await getCurrentFreelancer();
    if (!f || f.onboardingStep <= 4) return { kind: "signup", href: `/inscription/commercial${f ? `?etape=${f.onboardingStep}` : ""}` };
    if (f.status === "en_revue" || f.status === "brouillon") return { kind: "freelancerReview", href: "/commercial" };
    if (f.status === "refuse") return { kind: "freelancerRefused", href: "/commercial/profil" };
  }
  if (user?.role === "exposant") {
    const c = await getCurrentCompany();
    if (!c || c.onboardingStep <= 4) return { kind: "signup", href: `/inscription/entreprise${c ? `?etape=${c.onboardingStep}` : ""}` };
    if (!c.siretVerified) return { kind: "company", href: "/entreprise" };
  }
  return null;
}

const ICONS: Record<Pending, IconName> = { freelancerReview: "shield", freelancerRefused: "idCard", signup: "pen", company: "building" };

/**
 * Page introuvable (adresse inconnue ou notFound()). Un compte en attente de l'équipe y lit l'état de son dossier et
 * le lien vers son espace, plutôt qu'une simple erreur ; les autres visiteurs, les liens utiles.
 */
export default async function NotFound() {
  const t = await getMessages(notFoundPage);
  const user = await getCurrentUser();
  const pending = await pendingState();

  if (pending) {
    const p = t.pending[pending.kind];
    return (
      <section className="clay panel not-found" aria-labelledby="not-found-title">
        <span className="lab">{t.pending.label}</span>
        <h1 className="about-h" id="not-found-title">
          <IconChip name={ICONS[pending.kind]} color={pending.kind === "freelancerRefused" ? "#FF9F55" : "#4D58EE"} size={44} />
          {p.title}
        </h1>
        <p>{p.lead}</p>
        <div className="inline">
          <Link className="clay btn" href={pending.href}>
            {p.action}
          </Link>
          <Link className="clay btn ghost" href="/contact">
            {t.contact}
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="clay panel not-found" aria-labelledby="not-found-title">
      <span className="lab">{t.label}</span>
      <h1 className="about-h" id="not-found-title">
        <IconChip name="flag" color="#FF8CB6" size={44} />
        {t.title}
      </h1>
      <p className="muted">{t.lead}</p>
      <div className="inline">
        {user ? (
          <Link className="clay btn" href={SPACE[user.role]}>
            {t.mySpace}
          </Link>
        ) : (
          <Link className="clay btn" href="/">
            {t.home}
          </Link>
        )}
        <Link className="clay btn ghost" href="/evenements">
          {t.events}
        </Link>
        <Link className="clay btn ghost" href="/contact">
          {t.contact}
        </Link>
      </div>
    </section>
  );
}
