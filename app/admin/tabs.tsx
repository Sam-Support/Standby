"use client";
import { Icon, type IconName } from "@/components/icons";

import Link from "@/components/link";
import { usePathname } from "next/navigation";

const TABS: [string, string, IconName][] = [
  ["/admin", "Tableau de bord", "chart"],
  ["/admin/salons", "Salons et foires", "calendar"],
  ["/admin/tarification", "Tarification", "sliders"],
  ["/admin/inscrits", "Inscrits", "users"],
  ["/admin/reservations", "Réservations", "clipboard"],
  ["/admin/finances", "Finances", "euro"],
  ["/admin/cartes", "Cartes de visite", "idCard"],
  ["/admin/avis", "Avis", "star"],
  ["/admin/messages", "Messages", "message"],
  ["/admin/emails", "E-mails", "mail"],
];

export function AdminTabs() {
  const p = usePathname();
  return (
    <nav className="seg sunk" aria-label="Administration" style={{ overflowX: "auto", flexWrap: "nowrap" }}>
      {TABS.map(([href, label, icon]) => {
        const on = href === "/admin" ? p === "/admin" : p.startsWith(href);
        return (
          <Link key={href} href={href} className={on ? "on tab-ico" : "tab-ico"} aria-current={on ? "page" : undefined} style={{ whiteSpace: "nowrap" }}>
            <Icon name={icon} size={16} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
