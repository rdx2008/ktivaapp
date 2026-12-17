'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

const ICONS: Record<string, ReactNode> = {
  trilha: (
    <>
      <path d="M6 20c0-5 12-3 12-8S6 9 6 4" />
      <circle cx="6" cy="4" r="1.6" />
      <circle cx="6" cy="20" r="1.6" />
    </>
  ),
  cursos: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="3" />
      <path d="M10 9.5v5l4.5-2.5z" />
    </>
  ),
  comunidade: <path d="M5 6h14a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-7l-4 4v-4H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z" />,
  ranking: (
    <>
      <path d="M4 7h10M4 12h16M4 17h7" />
      <circle cx="17" cy="7" r="2" />
      <circle cx="14" cy="17" r="2" />
    </>
  ),
  painel: <path d="M4 19V9M10 19V5M16 19v-7M21 19H3" />,
};

const ITEMS = [
  { key: 'trilha', href: '/', label: 'Trilha', match: (p: string) => p === '/' },
  { key: 'cursos', href: '/cursos', label: 'Cursos', match: (p: string) => p.startsWith('/cursos') },
  { key: 'comunidade', href: '/comunidade', label: 'Comunidade', match: (p: string) => p.startsWith('/comunidade') },
  { key: 'ranking', href: '/ranking', label: 'Ranking', match: (p: string) => p.startsWith('/ranking') },
  { key: 'painel', href: '/admin', label: 'Painel', match: (p: string) => p.startsWith('/admin'), staff: true },
];

export function RailNav({ canManage }: { canManage: boolean }) {
  const path = usePathname();
  return (
    <>
      {ITEMS.filter((i) => !i.staff || canManage).map((i) => (
        <Link key={i.key} href={i.href} className="rail-link" aria-current={i.match(path) ? 'page' : undefined}>
          <svg viewBox="0 0 24 24" aria-hidden>
            {ICONS[i.key]}
          </svg>
          {i.label}
        </Link>
      ))}
    </>
  );
}
