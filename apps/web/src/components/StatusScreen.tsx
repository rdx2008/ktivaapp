export function StatusScreen({ title, text }: { title: string; text: string }) {
  return (
    <main className="auth-wrap" style={{ minHeight: '100vh' }}>
      <div className="card" style={{ textAlign: 'center' }}>
        <h1>{title}</h1>
        <p className="muted" style={{ marginBottom: 0 }}>
          {text}
        </p>
      </div>
    </main>
  );
}
