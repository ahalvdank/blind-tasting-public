import { useRef, useState } from 'react';
import { actionDone, TUTORIAL_STEPS, type TutorialProgress } from './steps';
import { TongueKey } from './TongueKey';

/**
 * One step at a time, above the glass. An action step names what to try and confirms when it happens; Next stays
 * available so a player without motion (or who is stuck) is never trapped.
 */
export function Tutorial({ progress, onFinish }: { progress: TutorialProgress; onFinish: () => void }) {
  const [index, setIndex] = useState(0);
  const stepStart = useRef(progress);
  const step = TUTORIAL_STEPS[index]!;
  const done = step.action ? actionDone(step.action, stepStart.current, progress) : true;
  const last = index === TUTORIAL_STEPS.length - 1;
  const next = () => {
    if (last) { onFinish(); return; }
    stepStart.current = progress;
    setIndex(index + 1);
  };
  return <section className="tutorial-card" aria-label="Tutorial" data-step={step.id}>
    <p className="tutorial-count">Tutorial · {index + 1} of {TUTORIAL_STEPS.length}</p>
    <h2>{step.title}</h2>
    <p className="tutorial-body">{step.body}</p>
    {step.visual === 'tongue-key' && <TongueKey />}
    {step.action && <p className="tutorial-try" role="status" data-done={String(done)}>{done ? '✓ Nice.' : step.tryIt}</p>}
    <div className="tutorial-actions">
      <button type="button" className="tutorial-skip" onClick={onFinish}>Skip tutorial</button>
      <button type="button" className={done ? 'primary-action' : 'secondary-action'} onClick={next}>{last ? 'Finish tutorial' : 'Next'}</button>
    </div>
  </section>;
}
