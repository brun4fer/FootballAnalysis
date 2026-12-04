"use client";

import Link from "next/link";
import { BarChart3, FileBarChart, Trophy, Home, Users } from "lucide-react";
import { useLanguage } from "@/components/ui/language-context";

type NavItem = { href: string; label: string; icon: React.ReactNode };

const items: NavItem[] = [
  { href: "/teams", label: "Statistics", icon: <BarChart3 className="h-4 w-4" /> },
  { href: "/goals", label: "Record Goal", icon: <Trophy className="h-4 w-4" /> },
  { href: "/rankings", label: "Rankings", icon: <Trophy className="h-4 w-4" /> },
  { href: "/reports", label: "Reports", icon: <FileBarChart className="h-4 w-4" /> },
  { href: "/manage/teams", label: "Teams", icon: <Users className="h-4 w-4" /> }
];

export function Sidebar() {
  const { t } = useLanguage();
  return (
    <aside className="app-sidebar hidden w-52 shrink-0 space-y-2 rounded-xl border border-border/60 bg-[#0c1527]/60 p-3 md:block">
      <div className="flex items-center gap-2 px-2 text-sm font-semibold text-muted-foreground">
        <Home className="h-4 w-4" />
        {t("Navigation")}
      </div>
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-muted-foreground hover:bg-white/5 hover:text-white"
        >
          {item.icon}
          <span>{t(item.label)}</span>
        </Link>
      ))}
    </aside>
  );
}
