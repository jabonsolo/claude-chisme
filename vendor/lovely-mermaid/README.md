# lovely-mermaid (vendored)

[lovely-mermaid](https://github.com/xl0/lovely-mermaid) 0.3.3 by Alexey Zaytsev: the npm package's `dist/` (`.js` and `.d.ts`, source maps left out), unmodified. Licensed under Apache-2.0: see [LICENSE](LICENSE).

chisme uses it to draw Mermaid code blocks as box-drawing art (`hooks/diagrams.ts`). The compiled files are vendored rather than `src/` because the source doesn't pass chisme's stricter tsconfig. To update it, replace these files with a newer release's `dist/` `.js` and `.d.ts` files and `LICENSE`, and change the version above.
