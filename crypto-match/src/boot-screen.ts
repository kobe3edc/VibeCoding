// DOM loading screen defined in index.html; shown until the Boot scene finishes loading assets.
export function setBootProgress(p: number, label?: string): void {
  const fill = document.getElementById('boot-fill');
  if (fill) fill.style.width = `${Math.round(8 + p * 92)}%`;
  if (label) {
    const t = document.getElementById('boot-text');
    if (t) t.textContent = label;
  }
}

export function hideBoot(): void {
  const el = document.getElementById('boot');
  if (!el) return;
  el.classList.add('hide');
  setTimeout(() => el.remove(), 400);
}
