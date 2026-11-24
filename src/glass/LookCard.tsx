import { lookPageFor } from './lookPages';

/** The printed page is drawn in WebGL; this names it for assistive technology while Look is held. */
export function LookCard({ active, seed }: { active: boolean; seed: number }) {
  return active ? <p className="look-card-accessible" role="status">A printed page: {lookPageFor(seed).title}</p> : null;
}
