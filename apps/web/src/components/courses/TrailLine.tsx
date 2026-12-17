'use client';

import { useEffect, useRef } from 'react';

/**
 * Desenha a linha da trilha: liga o centro de cada parada (.pin) com curvas suaves.
 * O trecho até a parada atual ganha a cor do cliente.
 */
export function TrailLine() {
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = ref.current;
    const trail = svg?.parentElement;
    if (!svg || !trail) return;

    const draw = () => {
      const box = trail.getBoundingClientRect();
      const pins = [...trail.querySelectorAll<HTMLElement>('.pin')];
      const pts = pins.map((p) => {
        const r = p.getBoundingClientRect();
        return { x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top };
      });
      const path = (list: typeof pts) =>
        list
          .map((p, i) => {
            if (!i) return `M${p.x} ${p.y}`;
            const q = list[i - 1];
            const mid = (q.y + p.y) / 2;
            return `C${q.x} ${mid} ${p.x} ${mid} ${p.x} ${p.y}`;
          })
          .join(' ');
      const reached = pins.reduce((last, p, i) => (p.dataset.reached === 'true' ? i : last), -1);
      svg.querySelector('.all')?.setAttribute('d', path(pts));
      svg.querySelector('.done')?.setAttribute('d', reached > 0 ? path(pts.slice(0, reached + 1)) : '');
    };

    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(trail);
    void document.fonts?.ready.then(draw);
    return () => ro.disconnect();
  }, []);

  return (
    <svg ref={ref} className="trail-line" aria-hidden>
      <path className="all" />
      <path className="done" />
    </svg>
  );
}
