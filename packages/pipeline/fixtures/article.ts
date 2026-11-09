/** Original fixture text, dedicated to the public domain (CC0). */
export const ARTICLE_TITLE = "The Clock That Keeps Time With the Sea";

export const ARTICLE_PARAGRAPHS = [
  "Along the harbour wall at Saint-Malo the tide does not arrive on a schedule a visitor can guess. It rises against the stone, pauses, and returns, and the clock in the tower above keeps its own quiet account of the day.",
  "For centuries the two rhythms were kept in separate books. Sailors read the water; clockmakers read the swing of a pendulum. A voyage joined them, because a ship needs both a steady second and a known hour.",
  "The pendulum is a simple machine with a stubborn character. Hang a weight from a fixed point and it will swing, and for small arcs the time of each swing depends only on the length of the suspension and the pull of gravity.",
  "That independence from the weight itself was the useful surprise. A heavy bob and a light bob keep the same period, so a clockmaker can add mass to overcome friction without changing the rate.",
  "Temperature is the quieter enemy. A brass rod lengthens in summer, the pendulum slows, and the clock loses seconds that accumulate into miles at sea. Grids of brass and steel, expanding in opposite directions, hold the effective length steady.",
  "The modern harbour clock is therefore a conversation between a swinging weight and an escapement that returns exactly the energy the air takes away. Neither part is perfect. Together they keep a time good enough to enter in a log.",
] as const;

export const ARTICLE_HTML = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>${ARTICLE_TITLE}</title></head>
<body>
  <header><nav><a href="/">Home</a> · <a href="/archive">Archive</a></nav></header>
  <main>
    <article>
      <h1>${ARTICLE_TITLE}</h1>
      ${ARTICLE_PARAGRAPHS.map((paragraph) => `<p>${paragraph}</p>`).join("\n      ")}
    </article>
    <aside><h2>Related</h2><ul><li>Tide tables for the northern coast</li></ul></aside>
  </main>
  <footer><p>Notes from the harbour.</p></footer>
</body>
</html>`;
