import { redirect } from 'next/navigation';

/** /admin não tem tela própria: leva para a primeira aba do painel. */
export default function AdminIndexPage() {
  redirect('/admin/cursos');
}
