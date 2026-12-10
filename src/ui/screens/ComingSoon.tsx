export function ComingSoon({ title, body }: { title: string; body: string }) {
  return (
    <main class="screen stack">
      <h1 class="t-title">{title}</h1>
      <section class="glass card stack">
        <p style={{ margin: 0 }}>{body}</p>
        <p class="t-caption" style={{ margin: 0 }}>
          Coming in a later update.
        </p>
      </section>
    </main>
  );
}
