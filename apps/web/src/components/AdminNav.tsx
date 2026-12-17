import Link from 'next/link';

const items = [
  { key: 'visao', href: '/admin', label: 'Visão geral' },
  { key: 'cursos', href: '/admin/cursos', label: 'Cursos' },
  { key: 'turmas', href: '/admin/turmas', label: 'Turmas' },
  { key: 'comunidade', href: '/admin/comunidade', label: 'Comunidade' },
  { key: 'integracoes', href: '/admin/integracoes', label: 'Integrações' },
  { key: 'marca', href: '/admin/marca', label: 'Marca' },
] as const;

export function AdminNav({ active }: { active: (typeof items)[number]['key'] }) {
  return (
    <nav className="tabs" aria-label="Painel">
      <span className="eyebrow" style={{ margin: 0 }}>
        Painel
      </span>
      {items.map((i) => (
        <Link key={i.key} href={i.href} className={`tab${i.key === active ? ' active' : ''}`}>
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
