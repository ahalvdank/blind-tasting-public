import { useEffect, useState } from 'react';

const QUERY = '(orientation: landscape) and (max-height: 500px)';
export function RotatePrompt() {
  const [landscape, setLandscape] = useState(() => window.matchMedia?.(QUERY).matches ?? false);
  useEffect(() => {
    const media = window.matchMedia?.(QUERY);
    if (!media) return;
    const update = () => setLandscape(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return landscape && <div className="rotate-prompt" role="alert"><span aria-hidden="true">↻</span><p>Rotate your phone to portrait</p></div>;
}
