import { useId, useState, type SubmitEvent } from 'react';
import type { Check } from '../../lib/lessons';
import MathText from './MathText';

interface Props {
  check: Check;
  number: number;
  /** Called once, when the question is finished. */
  onDone: (firstTry: boolean) => void;
}

export default function QuickCheck({ check, number, onDone }: Props) {
  const name = useId();
  const [picked, setPicked] = useState<number | null>(null);
  const [misses, setMisses] = useState<number[]>([]);
  const [result, setResult] = useState<'correct' | 'shown' | null>(null);
  const [message, setMessage] = useState('');

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (result) return;
    if (picked === null) {
      setMessage('Choose an answer first.');
    } else if (picked === check.answer) {
      setResult('correct');
      setMessage(`Correct. ${check.solution}`);
      onDone(misses.length === 0);
    } else if (misses.length === 0) {
      setMisses([picked]);
      setMessage(`Not quite. ${check.hints[picked]}`);
      setPicked(null);
    } else {
      setMisses([...misses, picked]);
      setResult('shown');
      setMessage(`Here is how it works. ${check.solution}`);
      onDone(false);
    }
  }

  const tone = result === 'correct' ? 'right' : misses.length > 0 && !result ? 'wrong' : '';

  return (
    <form className="check" onSubmit={submit}>
      <fieldset>
        <legend>
          <span className="label">Question {number}</span>
          <MathText text={check.question} />
        </legend>
        <div className="options">
          {check.options.map((option, i) => {
            const state = result && i === check.answer ? 'right' : misses.includes(i) ? 'wrong' : '';
            return (
              <label key={option} className={state}>
                <input
                  type="radio"
                  name={name}
                  checked={picked === i}
                  disabled={result !== null || misses.includes(i)}
                  onChange={() => setPicked(i)}
                />
                <span className="letter" aria-hidden="true">{'ABCD'[i]}</span>
                <span><MathText text={option} /></span>
                {state && <span className="mark">{state === 'right' ? 'Correct' : 'Not this one'}</span>}
              </label>
            );
          })}
        </div>
      </fieldset>
      {!result && <button className="button" type="submit">Check answer</button>}
      <p className={`feedback ${tone}`} role="status"><MathText text={message} /></p>
    </form>
  );
}
