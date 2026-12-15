import Link from "@/components/link";
import { LogoMark } from "@/components/logo";
import { and, count, eq, isNull } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { logoutAction } from "@/app/connexion/actions";
import { getCurrentCompany, getCurrentUser } from "@/lib/auth/session";
import { common } from "@/lib/i18n/messages/common";
import { getLang, getMessages } from "@/lib/i18n/server";
import { LangSwitch } from "./lang-switch";
import { MainMenu } from "./main-menu";

/** « Maison Lumen » → « ML » (bouton du compte sur petit écran). */
function initials(label: string) {
  return (
    label
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join("") || "?"
  );
}

export async function SiteNav() {
  const user = await getCurrentUser();
  const lang = await getLang();
  const t = (await getMessages(common)).nav;
  let label = t.createAccount;
  let href = "/comptes";
  let unread = 0;
  if (user) {
    const db = await getDb();
    // langue des e-mails et notifications : celle dans laquelle l'utilisateur consulte la plateforme
    if (user.locale !== lang) await db.update(s.profiles).set({ locale: lang }).where(eq(s.profiles.id, user.id));
    const [{ n }] = await db
      .select({ n: count() })
      .from(s.notifications)
      .where(and(eq(s.notifications.userId, user.id), isNull(s.notifications.readAt)));
    unread = n;
    if (user.role === "exposant") {
      const company = await getCurrentCompany();
      label = company?.name ?? t.myCompany;
      href = "/entreprise";
    } else if (user.role === "commercial") {
      label = `${user.firstName} ${user.lastName}`.trim();
      href = "/commercial";
    } else {
      label = t.administration;
      href = "/admin";
    }
  }
  return (
    <nav className="clay nav" aria-label={t.label}>
      <Link className="logo disp" href="/">
        <LogoMark />
        stand-by
      </Link>
      <MainMenu role={user?.role ?? null} />
      <div className="navright">
        <LangSwitch />
        {(!user || user.role === "exposant") && (
          <Link className="clay s btn sm navcta" href="/reserver/nouveau" prefetch={false}>
            {t.bookTeam}
          </Link>
        )}
        {user && (
          <Link className="clay s bell" href="/notifications" aria-label={t.notifications(unread)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
              <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
            </svg>
            {unread > 0 && <b>{unread > 9 ? "9+" : unread}</b>}
          </Link>
        )}
        {user ? (
          <Link className="clay s btn sm butter acct" href={href} title={label}>
            <span className="full">{label}</span>
            <span className="short">{initials(label)}</span>
          </Link>
        ) : (
          <>
            {/* visiteur qui a déjà un compte : connexion directe ; sur téléphone, l'icône seule */}
            <Link className="clay s btn sm ghost nav-login" href="/connexion">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                <path d="m10 17 5-5-5-5" />
                <path d="M15 12H3" />
              </svg>
              <span className="nav-login-label">{t.login}</span>
            </Link>
            <Link className="clay s btn sm butter nav-signup" href={href}>
              {label}
            </Link>
          </>
        )}
        {user && (
          <form action={logoutAction} className="nav-logout">
            <button className="clay s bell" type="submit" aria-label={t.logout} title={t.logout}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <path d="m16 17 5-5-5-5" />
                <path d="M21 12H9" />
              </svg>
            </button>
          </form>
        )}
      </div>
    </nav>
  );
}
