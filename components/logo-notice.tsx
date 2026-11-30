import Link from "@/components/link";
import { common } from "@/lib/i18n/messages/common";
import { getMessages } from "@/lib/i18n/server";

/** Mention sous les listes de salons : les logos affichés appartiennent aux organisateurs, retrait sur demande. */
export async function LogoNotice() {
  const t = (await getMessages(common)).logoNotice;
  return (
    <p className="muted logo-notice">
      {t.before}
      <Link href="/contact">{t.link}</Link>
      {t.after}
    </p>
  );
}
