import { useId, useState, type SubmitEvent } from 'react';
import type { Check } from '../../lib/lessons';
import { answerQuestion } from '../../lib/shards';
import MathText from './MathText';
import { playCorrect, playWrong, readySound } from '../../lib/sound';

interface Props {
  check: Check;
  grade: string;
  lesson: string;
  /** Position in the quiz, counting from 0. */
  index: number;
  /** No shards are left. Hides the question unless it is already under way. */
  out: boolean;
  /** Paid plans do not use shards. */
  unlimited: boolean;
  /** Called once, when the question is finished. */
  onDone: (firstTry: boolean) => void;
}

export default function QuickCheck({ check, grade, lesson, index, out, unlimited, onDone }: Props) {
  const name = useId();
  const [picked, setPicked] = useState<number | null>(null);
  const [misses, setMisses] = useState<number[]>([]);
  const [result, setResult] = useState<'correct' | 'shown' | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (result || busy) return;
    if (picked === null) return setMessage('Choose an answer first.');
    setBusy(true);
    readySound();
    try {
      const marked = await answerQuestion(grade, lesson, index, picked, check, misses.length > 0);
      if (marked.out) {
        setMessage('');
      } else if (marked.right) {
        setResult('correct');
        playCorrect();
        setMessage(`Correct. ${check.solution}`);
        onDone(marked.firstTry);
      } else if (marked.done) {
        playWrong();
        setMisses([...misses, picked]);
        setResult('shown');
        setMessage(`Here is how it works. ${check.solution}`);
        onDone(false);
      } else {
        playWrong();
        setMisses([picked]);
        setMessage(`Not quite. ${check.hints[picked]}`);
        setPicked(null);
      }
    } catch (error) {
      console.warn(error);
      setMessage('Your answer could not be checked. Please try again.');
    }
    setBusy(false);
  }

  const tone = result === 'correct' ? 'right' : misses.length > 0 && !result ? 'wrong' : '';

  return (
    <form className="check" onSubmit={submit} hidden={out && !result && misses.length === 0}>
      <fieldset>
        <legend>
          <span className="label">Question {index + 1}</span>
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
                  onChange={() => { if (!busy) setPicked(i); }}
                />
                <span className="letter" aria-hidden="true">{'ABCD'[i]}</span>
                <span><MathText text={option} /></span>
                {state && <span className="mark">{state === 'right' ? 'Correct' : 'Not this one'}</span>}
              </label>
            );
          })}
        </div>
      </fieldset>
      {!result && <button className="button" type="submit" aria-disabled={busy}>{busy ? 'Checking...' : 'Check answer'}</button>}
      <p className={`feedback ${tone}`} role="status"><MathText text={message} /></p>
      {misses.length === 1 && !result && !unlimited && <p className="used"><img src="/shard.svg" alt="" width="20" height="20" /> 1 shard used</p>}
    </form>
  );
}
