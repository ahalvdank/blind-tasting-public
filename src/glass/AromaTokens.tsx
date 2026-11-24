import { useRef, useState, type CSSProperties } from 'react';
import { placementOf } from '../data/taxonomy';
import { categoryClusterPhotos, genericImageFor, imageFor } from '../data/images';
import { log } from '../debug/eventLog';
import type { AromaReveal } from '../round/types';
import { positionOf } from '../scoring/scales';

/** A fault pushes fruit down one aroma-intensity level (spec §6.3). */
const ONE_LEVEL = positionOf('aromaIntensity', 1);
const tokenSize = (intensityPos: number) => 28 + intensityPos * 16 / 9;

function PhotoToken({ id, size }: { id: string; size: number }) {
  const image = imageFor(id);
  const style = { width: size, height: size, borderRadius: '50%', objectFit: 'cover' as const, flex: 'none' as const };
  return image.src
    ? <img data-token src={image.src} alt="" aria-hidden="true" draggable={false} style={style} />
    : <span data-token aria-hidden="true" style={{ ...style, display: 'inline-block', background: 'hsl(' + image.hue + ' 55% 60%)' }} />;
}

const CLUSTER_SPOTS = [[0, 0.04], [0.42, 0.12], [0.18, 0.44]] as const;

function GenericToken({ category, size, hint }: { category: string; size: number; hint: boolean }) {
  const { hue } = genericImageFor(category);
  const photos = hint ? categoryClusterPhotos(category).slice(0, CLUSTER_SPOTS.length) : [];
  if (photos.length) {
    const photo = Math.round(size * 0.58);
    return <span data-token aria-hidden="true" className="aroma-generic-cluster" style={{ width: size, height: size }}>
      {photos.map((src, i) => <img key={src} src={src} alt="" draggable={false}
        style={{ left: CLUSTER_SPOTS[i]![0] * size, top: CLUSTER_SPOTS[i]![1] * size, width: photo, height: photo }} />)}
    </span>;
  }
  const style = { width: size, height: size, backgroundColor: 'hsl(' + hue + ' 28% 82%)', '--aroma-hue': String(hue) } as CSSProperties;
  return <span data-token aria-hidden="true" className="aroma-generic-art" style={style} />;
}

function MutedToken({ id, size, masked }: { id: string; size: number; masked: boolean }) {
  const [inspecting, setInspecting] = useState(false);
  const active = useRef(false);
  const pointerHeld = useRef(false);
  const inspect = (value: boolean) => {
    if (value && !active.current) log.add('info', 'aroma-recheck');
    active.current = value;
    setInspecting(value);
  };
  return <button type="button" className="aroma-muted" data-step="3" data-masked={masked || undefined} data-inspecting={String(inspecting)} aria-label="Inspect aroma image"
    onPointerEnter={(event) => { if (event.pointerType === 'mouse') inspect(true); }}
    onPointerLeave={() => inspect(false)}
    onPointerDown={() => { pointerHeld.current = true; inspect(true); }}
    onPointerUp={(event) => { pointerHeld.current = false; if (event.pointerType !== 'mouse') inspect(false); }}
    onPointerCancel={() => { pointerHeld.current = false; inspect(false); }}
    onFocus={() => { if (!pointerHeld.current) inspect(true); }}
    onBlur={() => inspect(false)}>
    <PhotoToken id={id} size={size} />
  </button>;
}

type Visible = ({ kind: 'generic'; category: string } | { kind: 'specific'; id: string; step: 2 | 3 }) & { masked: boolean };

/**
 * `categoryHints`: once the wine has been swirled, a first-sniff cue shows its category's photo cluster.
 * `masked`: fruit aromas a fault has masked; they show one intensity level smaller (never below Muted).
 */
export function AromaTokens({ reveals, list, intensityPos, categoryHints = false, masked }: {
  reveals: AromaReveal[]; list: 'white' | 'red'; intensityPos?: number; categoryHints?: boolean; masked?: ReadonlySet<string>;
}) {
  const size = (isMasked: boolean) => intensityPos === undefined ? 36 : tokenSize(isMasked ? Math.max(0, intensityPos - ONE_LEVEL) : intensityPos);
  const visible: Visible[] = [];
  const seen = new Set<string>();
  for (const reveal of reveals) {
    const isMasked = masked?.has(reveal.descriptor) ?? false;
    if (reveal.step === 1) {
      const category = placementOf(reveal.descriptor, list)?.category;
      if (category && !seen.has(category)) { visible.push({ kind: 'generic', category, masked: isMasked }); seen.add(category); }
    } else if (reveal.step === 2 || reveal.step === 3) {
      visible.push({ kind: 'specific', id: reveal.descriptor, step: reveal.step, masked: isMasked });
    }
  }
  return <div className="aroma-tokens" style={{ position: 'absolute', left: 0, right: 0, top: 12, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8, pointerEvents: 'none' }}>
    {visible.map((item) => item.kind === 'generic'
      ? <span key={'category:' + item.category} data-step="1" data-masked={item.masked || undefined} data-generic-category={item.category} className="aroma-generic"><GenericToken category={item.category} size={size(item.masked)} hint={categoryHints} /></span>
      : item.step === 3
        ? <MutedToken key={item.id} id={item.id} size={size(item.masked)} masked={item.masked} />
        : <span key={item.id} data-step="2" data-masked={item.masked || undefined} className="aroma-specific"><PhotoToken id={item.id} size={size(item.masked)} /></span>)}
  </div>;
}
