export function ComingSoon({ title, body }: { title: string; body: string }) {
  return (
    <main class="screen stack soon">
      <div class="contours soon-contours" aria-hidden="true" />
      <h1 class="t-title">{title}</h1>
      <section class="glass card stack">
        <p style={{ margin: 0, fontSize: '18px', fontWeight: 500 }}>{body}</p>
        <p class="t-caption" style={{ margin: 0 }}>
          Coming in a later update.
        </p>
      </section>
    </main>
  );
}
