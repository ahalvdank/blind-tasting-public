import type { AppSnapshot, AppStore } from '../app/store';
import { descriptor } from '../data/taxonomy';
import { AromaTokens } from '../glass/AromaTokens';
import { buildAromaReveals } from '../round/reducer';
import { confirmResetHistory, downloadHistory } from './historyActions';

export function Results({ store, snapshot }: { store: AppStore; snapshot: AppSnapshot }) {
  const round = snapshot.round!;
  const report = snapshot.report!;
  const inst = store.instance()!;
  const reveals = buildAromaReveals(inst).map((r) => ({ ...r, step: 2 as const }));
  return <main className="results-screen">
    <header className="results-header">
      <p className="eyebrow">Round complete</p><h1>Practice score</h1>
      {round.submitReason === 'timeout' && <p className="timeout-note">Time's up. Your sheet was submitted at the deadline.</p>}
      <div className="score-total"><strong>{report.autoPoints} / 24</strong><span>+ {report.selfGraded.points} self-graded</span></div>
    </header>
    <section className="result-section"><h2>By section</h2>
      <dl className="section-scores">{Object.entries(report.bySection).map(([name, score]) => <div key={name}><dt>{name}</dt><dd>{score.points} / {score.max}</dd></div>)}</dl>
    </section>
    <section className="result-section"><h2>Every line</h2>
      <div className="result-lines">{report.lines.map((line) => <article key={line.line} className="result-line">
        <div className="result-line-head"><h3>{line.label}</h3><strong>{line.points} / {line.max}</strong></div>
        <div className="result-calls"><p><span>Your call</span>{line.call || 'No answer'}</p><p><span>Truth</span>{line.truth || '—'}</p></div>
        <p className="result-why">{line.why}</p>
        <p className="result-source"><span>{line.source}</span>{line.sourceNote}</p>
      </article>)}</div>
    </section>
    <section className="result-section"><h2>Aroma marks</h2>
      <ul className="aroma-outcomes">{report.aromaMarks.map((m) => <li key={m.descriptor}>{descriptor(m.descriptor).name} <strong>{m.outcome}</strong></li>)}</ul>
      <h3>The full aroma profile</h3>
      <div className="result-aroma-tokens"><AromaTokens reveals={reveals} list={inst.list} intensityPos={inst.aromaIntensityPos} /></div>
      <ul className="aroma-profile">{inst.aromas.map((a) => <li key={a.descriptor}><span>{a.stage}</span>{descriptor(a.descriptor).name}</li>)}</ul>
    </section>
    <label className="self-grade"><input type="checkbox" checked={report.selfGraded.points === 1}
      disabled={!round.answers.comments.trim()} onChange={(e) => store.setSelfGrade(e.target.checked ? 1 : 0)} /> My comments were right
      <small>Self-grade this point separately from the 24 automatic points.</small>
    </label>
    <div className="results-actions">
      <button type="button" className="primary-action" onClick={() => store.goHome()}>Taste another</button>
      <button type="button" onClick={() => downloadHistory(store)}>Export history</button>
      <button type="button" onClick={() => confirmResetHistory(store)}>Reset history</button>
    </div>
  </main>;
}
