import images from '../data/images.json';
import { descriptor } from '../data/taxonomy';

export function Credits({ onBack }: { onBack: () => void }) {
  const photoEntries = Object.entries(images).flatMap(([id, image]) => image.src === null ? [] : [{ id, image }]);
  return <main className="credits-screen">
    <header>
      <button type="button" onClick={onBack}>Back to home</button>
      <h1>Photo credits</h1>
      <p>Original photographs are cropped and graded for the aroma tokens.</p>
    </header>
    <ul className="credits-list">
      {photoEntries.map(({ id, image }) => <li key={id}>
        <img src={image.src} alt="" loading="lazy" />
        <div>
          <strong>{descriptor(id).name}</strong>
          <a href={image.sourceUrl} target="_blank" rel="noreferrer">{image.title}</a>
          <span>{image.author} · {image.licenseUrl ? <a href={image.licenseUrl} target="_blank" rel="noreferrer">{image.license}</a> : image.license}</span>
        </div>
      </li>)}
    </ul>
  </main>;
}
