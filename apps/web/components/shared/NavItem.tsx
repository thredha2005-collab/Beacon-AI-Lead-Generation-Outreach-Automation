'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LucideIcon } from 'lucide-react';

interface NavItemProps {
  href: string;
  icon: LucideIcon;
  label: string;
  count?: number;
}

export function NavItem({ href, icon: Icon, label, count }: NavItemProps) {
  const pathname = usePathname();
  const isActive = pathname === href;

  return (
    <Link
      href={href}
      className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all border ${
        isActive
          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 shadow-xs'
          : 'text-muted-foreground border-transparent hover:text-foreground hover:bg-muted/30'
      }`}
    >
      <div className="flex items-center gap-3">
        <Icon className="h-4.5 w-4.5 flex-shrink-0" />
        <span>{label}</span>
      </div>
      {count !== undefined && count > 0 && (
        <span className="text-[9px] font-extrabold px-2 py-0.5 rounded-full bg-muted/80 text-muted-foreground">
          {count}
        </span>
      )}
    </Link>
  );
}
