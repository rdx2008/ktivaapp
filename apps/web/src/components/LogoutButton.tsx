'use client';

import { useState } from 'react';
import { clientApi } from '@/lib/client-api';

export function LogoutButton() {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-ghost"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await clientApi('/auth/logout', { method: 'POST' });
        window.location.href = '/';
      }}
    >
      Sair
    </button>
  );
}
