import { useEffect, useRef } from 'react';
import { drawPalateFrame } from '../glass/draw/palate';
import { columnLabel, keyCell, KEY_COLUMNS, KEY_ROWS } from './tongueKeyCells';

const HEADER_H = 18, ROW_H = 64, HEIGHT = HEADER_H + 5 * ROW_H, LABEL_W = 70;
/** Each cell is a round's tongue scaled down whole, so marks keep their size relative to the tongue. */
const REF_W = 190, REF_H = 120;

/** Low, medium and high side by side for each tongue cue, drawn by the same code as the round's tongue. */
export function TongueKey() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const w = el.clientWidth || 330, dpr = window.devicePixelRatio || 1;
    el.width = Math.round(w * dpr); el.height = Math.round(HEIGHT * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cellW = (w - LABEL_W) / KEY_COLUMNS.length, rowH = ROW_H, scale = rowH / REF_H;
    ctx.font = '600 11px "Avenir Next", sans-serif';
    ctx.fillStyle = '#6d5b52';
    KEY_COLUMNS.forEach((label, c) => ctx.fillText(label, LABEL_W + c * cellW + cellW / 2 - ctx.measureText(label).width / 2, 12));
    KEY_ROWS.forEach((row, r) => {
      const y = HEADER_H + r * rowH;
      ctx.fillStyle = '#292421';
      ctx.font = '600 12px "Avenir Next", sans-serif';
      ctx.fillText(row, 2, y + rowH / 2 + (row === 'Bubbles' ? 0 : 4));
      if (row === 'Bubbles') {
        ctx.fillStyle = '#6d5b52';
        ctx.font = '10px "Avenir Next", sans-serif';
        ctx.fillText(KEY_COLUMNS.map((_, c) => columnLabel(row, c).toLowerCase()).join(' · '), 2, y + rowH / 2 + 14);
      }
      KEY_COLUMNS.forEach((_, c) => {
        const cue = keyCell(row, c);
        ctx.save();
        ctx.translate(LABEL_W + c * cellW + (cellW - REF_W * scale) / 2, y);
        ctx.scale(scale, scale);
        // Tannin: the marker trails the finger (open ring) and leaves a scraped streak behind it.
        const marker = row === 'Tannin' ? { x: 0.45, y: 0.55 } : undefined;
        const trail = row === 'Tannin' ? [0.2, 0.3, 0.38, 0.45].map((x, i) => ({ x, y: 0.55, ageMs: (3 - i) * 120 })) : undefined;
        drawPalateFrame(ctx, cue, REF_W, REF_H, 1, marker, { timeMs: 900, trail });
        if (row === 'Tannin') {
          ctx.strokeStyle = 'rgba(41, 36, 33, 0.7)';
          ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(REF_W * (0.45 + (1 - cue.dragLag) * 0.3), REF_H * 0.55, 9, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.restore();
      });
    });
  }, []);
  return <canvas ref={ref} className="tongue-key" role="img" style={{ display: 'block', width: '100%', height: HEIGHT }}
    aria-label="Tongue key: tannin, acidity, alcohol, sweetness and bubbles, each from low to high" />;
}
