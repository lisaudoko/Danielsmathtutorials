import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react';
import { judge, type Verdict } from '../../lib/expression';
import { plainNumber } from '../../lib/plain-number';
import { playCorrect, playQuizEnd, playWorksheetEnd, playWrong } from '../../lib/sound';
import { loadWorksheet, type Loaded, type Question, type Section, type Worksheet } from '../../lib/worksheets';
import MathText from '../lesson/MathText';
import '../lesson/lesson.css';
import './worksheet.css';

interface Props {
  course: string;
  unit: string;
  /** The course's grade, to tell whether a free account may open it. */
  grade: string;
}

/** What one question remembers. */
interface Work {
  typed?: string[];
  picked?: number;
  misses?: number;
  done?: 'right' | 'shown';
  message?: string;
}

interface Saved {
  work: Record<string, Work>;
  /** Quizzes that have been handed in, by title. */
  handedIn: Record<string, boolean>;
}

type State = Loaded | { status: 'checking' | 'failed' };

export default function WorksheetView({ course, unit, grade }: Props) {
  const [state, setState] = useState<State>({ status: 'checking' });
  const address = `/worksheets/${course}/${unit}/`;

  useEffect(() => {
    loadWorksheet(course, unit, grade).then(setState, (error) => {
      console.warn(error);
      setState({ status: 'failed' });
    });
  }, [course, unit, grade]);

  if (state.status === 'open') return <Sheet sheet={state.sheet} store={`worksheet:${state.owner}:${course}:${unit}`} />;
  if (state.status === 'failed') return <p className="locked" role="alert">This worksheet could not be loaded. Please refresh the page to try again.</p>;
  if (state.status === 'checking') return <p className="loading">Loading worksheet...</p>;
  return (
    <section className="locked">
      {state.status === 'logged-out' ? (
        <>
          <h2>Log in to open this worksheet</h2>
          <p>A free account includes the Unit 1 worksheet for your registered grade. Pro and Premium include every unit.</p>
          <div>
            <a className="button" href="/signup/">Sign up</a>
            <a className="button quiet" href={`/login/?next=${address}`}>Log in</a>
          </div>
        </>
      ) : (
        <>
          <h2>This worksheet is part of Pro and Premium</h2>
          <p>A free account includes the Unit 1 worksheet for your registered grade.</p>
          <div>
            <a className="button" href="/pricing/">See plans</a>
          </div>
        </>
      )}
    </section>
  );
}

/** Whether any answer on the sheet needs more than a plain number. */
const mathTyping = (sheet: Worksheet) => sheet.sections.some((section) => section.questions.some((q) => q.kind !== 'choice' && !q.plain));

function read(store: string): Saved {
  try {
    const saved = JSON.parse(localStorage.getItem(store) ?? 'null');
    if (saved?.work && saved.handedIn) return saved;
  } catch {
    // Storage is switched off or damaged, so start fresh.
  }
  return { work: {}, handedIn: {} };
}

const groups = [
  { kind: 'practice', name: 'Practice sets' },
  { kind: 'quiz', name: 'Mastery quizzes' },
  { kind: 'clinic', name: 'Skill clinics' },
];

function Sheet({ sheet, store }: { sheet: Worksheet; store: string }) {
  // The open section lives in the address (#2), so refresh and Back work.
  const fromAddress = () => Math.min(Math.max(Number(location.hash.slice(1)) || 1, 1), sheet.sections.length) - 1;
  const [open, setOpen] = useState(fromAddress);
  const [saved, setSaved] = useState(() => read(store));

  useEffect(() => {
    const change = () => setOpen(fromAddress());
    addEventListener('hashchange', change);
    return () => removeEventListener('hashchange', change);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(store, JSON.stringify(saved));
    } catch {
      // Answers still work, they are just not kept after leaving.
    }
  }, [store, saved]);

  const update = (id: string, work: Work) => setSaved((before) => ({ ...before, work: { ...before.work, [id]: work } }));
  const section = sheet.sections[open];
  /** A quiz is done once handed in and mastered; other parts once every question is settled. */
  const finished = (item: Section) => item.kind === 'quiz'
    ? !!saved.handedIn[item.title] && score(item, saved.work).mastered
    : item.questions.every((q) => saved.work[q.id]?.done);

  // The tune plays when the last part is finished, not when a finished sheet is opened again.
  const complete = sheet.sections.every(finished);
  const wasComplete = useRef(complete);
  useEffect(() => {
    if (complete && !wasComplete.current) playWorksheetEnd(section.kind === 'quiz' ? 1 : 0.45);
    wasComplete.current = complete;
  }, [complete]);

  return (
    <div className="lesson worksheet">
      <nav aria-label="Worksheet sections">
        {groups.map((group) => (
          <div key={group.kind}>
            <p>{group.name}</p>
            <ul>
              {sheet.sections.map((item, i) => item.kind === group.kind && (
                <li key={item.title}>
                  <a href={`#${i + 1}`} className={finished(item) ? 'done' : undefined} aria-current={i === open ? 'true' : undefined}>
                    {finished(item) && <span className="tick" aria-hidden="true">✓</span>}
                    {item.title}
                    {finished(item) && <span className="said"> (completed)</span>}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      {!mathTyping(sheet) ? <p className="note">Type only the number, such as 42 or 3/4.</p> : <details className="typing">
        <summary>How to type answers</summary>
        <ul>
          <li>Powers: x^2. Fractions: 3/4. A whole denominator needs brackets: 1/(2x).</li>
          <li>Type pi for π, sqrt(5) for √5, and theta for θ.</li>
          <li>Functions: sin(x), ln|x|, arctan(x), e^(3x).</li>
          <li>Give exact values, such as 1/3 rather than 0.333. Indefinite integrals need + C.</li>
        </ul>
      </details>}

      <h2>{section.title}</h2>
      {section.kind === 'clinic' && <Ideas section={section} />}
      {section.kind === 'quiz' ? (
        <Quiz
          key={section.title}
          section={section}
          work={saved.work}
          handedIn={saved.handedIn[section.title] ?? false}
          update={update}
          onHandIn={(value) => setSaved((before) => ({
            work: value ? before.work : Object.fromEntries(Object.entries(before.work).filter(([id]) => !section.questions.some((q) => q.id === id))),
            handedIn: { ...before.handedIn, [section.title]: value },
          }))}
        />
      ) : (
        <>
          <p className="lead">Check each answer as you go. If you miss, try again before the solution is shown.</p>
          {section.questions.map((question, i) => (
            <Practice key={question.id} question={question} number={i + 1} work={saved.work[question.id] ?? {}} update={update} />
          ))}
          <p className="score" role="status">
            {section.questions.every((q) => saved.work[q.id]?.done) &&
              `You got ${section.questions.filter((q) => saved.work[q.id].done === 'right' && !saved.work[q.id].misses).length} of ${section.questions.length} right on the first try.`}
          </p>
          {section.questions.some((q) => saved.work[q.id]?.done) && (
            <button
              className="button quiet"
              type="button"
              onClick={() => setSaved((before) => ({ ...before, work: Object.fromEntries(Object.entries(before.work).filter(([id]) => !section.questions.some((q) => q.id === id))) }))}
            >
              Clear this set and start again
            </button>
          )}
        </>
      )}

      <p className="score" role="status">{complete && 'You have completed this unit worksheet.'}</p>

      <div className="turn">
        {open > 0 && <a className="button quiet" href={`#${open}`}>Back</a>}
        {open < sheet.sections.length - 1 && <a className="button forward" href={`#${open + 2}`}>Next: {sheet.sections[open + 1].title}</a>}
      </div>
      <p className="note">Your answers are saved on this device only.</p>
    </div>
  );
}

function Ideas({ section }: { section: Extract<Section, { kind: 'clinic' }> }) {
  return (
    <div className="example">
      <ul>{section.ideas.map((idea) => <li key={idea}><MathText text={idea} /></li>)}</ul>
      {section.examples.map(([question, answer]) => (
        <p key={question}><strong><MathText text={question} /></strong><br /><MathText text={answer} /></p>
      ))}
    </div>
  );
}

/** Shows an answer key the way it would be written on paper. */
function pretty(answer: string) {
  return answer
    .replace(/sqrt/g, '√')
    .replace(/pi/g, 'π')
    .replace(/theta/g, 'θ')
    .replace(/-/g, '−')
    .replace(/\^\(([^()]*)\)|\^(−?\d+|[a-zθ])/g, (_, group, single) => `^{${(group ?? single).replace(/\^2/g, '²').replace(/\^3/g, '³')}}`);
}

const keys = (question: Question) =>
  question.kind === 'parts' ? question.parts : question.kind === 'choice' ? [] : [{ label: 'Your answer', answer: question.answer }];

function Answer({ question }: { question: Question }) {
  if (question.kind === 'choice') return <MathText text={question.options[question.answer]} />;
  return <MathText text={keys(question).map((key) => (question.kind === 'parts' ? `${key.label}: ${pretty(key.answer)}` : pretty(key.answer))).join(', ')} />;
}

/** The first problem found with a typed answer, or "correct". */
function mark(question: Question, work: Work): Verdict | 'empty' | 'not-a-number' {
  if (question.kind === 'choice') {
    if (work.picked === undefined) return 'empty';
    return work.picked === question.answer ? 'correct' : 'incorrect';
  }
  const verdicts = keys(question).map((key, i) => {
    const typed = work.typed?.[i]?.trim();
    if (!typed) return 'empty';
    const text = question.plain ? plainNumber(typed) : typed;
    if (text === null) return 'not-a-number';
    return judge(text, key.answer, question.kind === 'anti' ? 'antiderivative' : 'exact', question.kind === 'parts' ? undefined : question.range);
  });
  return (['empty', 'not-a-number', 'unreadable', 'incorrect', 'needs-c', 'not-exact'] as const).find((bad) => verdicts.includes(bad)) ?? 'correct';
}

/** These do not use up a try, because the math may well be right. */
const tryAgain: Partial<Record<Verdict | 'empty' | 'not-a-number', string>> = {
  'not-a-number': 'Work it out, then type just the number, such as 42 or 3/4.',
  empty: 'Answer the question first.',
  unreadable: 'That could not be read. Check the brackets and see "How to type answers".',
  'needs-c': 'Almost. An indefinite integral needs + C.',
  'not-exact': 'Close. Give the exact value, such as a fraction, not a rounded decimal.',
};

function Fields({ question, work, locked, onChange }: { question: Question; work: Work; locked: boolean; onChange: (work: Work) => void }) {
  const name = useId();
  if (question.kind === 'choice') {
    return (
      <div className="options">
        {question.options.map((option, i) => {
          const state = locked && i === question.answer ? 'right' : locked && i === work.picked ? 'wrong' : '';
          return (
            <label key={option} className={state}>
              <input type="radio" name={name} checked={work.picked === i} disabled={locked} onChange={() => onChange({ ...work, picked: i, message: '' })} />
              <span className="letter" aria-hidden="true">{'ABCD'[i]}</span>
              <span><MathText text={option} /></span>
              {state && <span className="mark">{state === 'right' ? 'Correct' : 'Not this one'}</span>}
            </label>
          );
        })}
      </div>
    );
  }
  return (
    <div className="fields">
      {keys(question).map((key, i) => (
        <label key={key.label}>
          <span>{key.label}</span>
          <input
            type="text"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={120}
            readOnly={locked}
            value={work.typed?.[i] ?? ''}
            onChange={(event) => {
              const typed = [...(work.typed ?? [])];
              typed[i] = event.target.value;
              onChange({ ...work, typed, message: '' });
            }}
          />
        </label>
      ))}
    </div>
  );
}

function Legend({ question, number }: { question: Question; number: number }) {
  return (
    <legend>
      <span className="label">Question {number}{question.tag && ` · ${question.tag}`}</span>
      <MathText text={question.q} />
    </legend>
  );
}

function Practice({ question, number, work, update }: { question: Question; number: number; work: Work; update: (id: string, work: Work) => void }) {
  // With only two choices, a second try would give the answer away.
  const tries = question.kind === 'choice' && question.options.length === 2 ? 1 : 2;

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (work.done) return;
    const verdict = mark(question, work);
    if (tryAgain[verdict]) return update(question.id, { ...work, message: tryAgain[verdict] });
    if (verdict === 'correct') {
      playCorrect();
      return update(question.id, { ...work, done: 'right', message: '' });
    }
    playWrong();
    const misses = (work.misses ?? 0) + 1;
    update(question.id, { ...work, misses, done: misses >= tries ? 'shown' : undefined, message: misses >= tries ? '' : 'Not quite. Try again.' });
  }

  return (
    <form className="check" onSubmit={submit}>
      <fieldset>
        <Legend question={question} number={number} />
        <Fields question={question} work={work} locked={!!work.done} onChange={(next) => update(question.id, next)} />
      </fieldset>
      {!work.done && <button className="button" type="submit">Check answer</button>}
      <div role="status">
        {work.message && <p className="feedback wrong">{work.message}</p>}
        {work.done === 'right' && <p className="feedback right">Correct. <MathText text={question.solution} /></p>}
        {work.done === 'shown' && <p className="feedback">The answer is <Answer question={question} />. <MathText text={question.solution} /></p>}
      </div>
    </form>
  );
}

interface QuizProps {
  section: Section;
  work: Saved['work'];
  handedIn: boolean;
  update: (id: string, work: Work) => void;
  onHandIn: (handedIn: boolean) => void;
}

/** Mastery is 7 of 8, with 2 of the 3 concept questions. */
function score(section: Section, work: Saved['work']) {
  const right = section.questions.filter((q) => mark(q, work[q.id] ?? {}) === 'correct');
  const concepts = right.filter((q) => q.tag === 'Concept').length;
  return { right, concepts, mastered: right.length >= 7 && concepts >= 2 };
}

/** Answered in full, then marked together. */
function Quiz({ section, work, handedIn, update, onHandIn }: QuizProps) {
  const [message, setMessage] = useState('');
  const { right, concepts, mastered } = score(section, work);

  function submit(event: SubmitEvent) {
    event.preventDefault();
    const missing = section.questions.filter((q) => work[q.id]?.picked === undefined).length;
    if (missing) return setMessage(`Answer every question first. ${missing} to go.`);
    setMessage('');
    playQuizEnd();
    onHandIn(true);
  }

  return (
    <>
      <p className="lead">Answer all {section.questions.length} questions, then hand in. Mastery is 7 correct, including 2 of the 3 concept questions.</p>
      <form onSubmit={submit}>
        {section.questions.map((question, i) => (
          <div className="check" key={question.id}>
            <fieldset>
              <Legend question={question} number={i + 1} />
              <Fields question={question} work={work[question.id] ?? {}} locked={handedIn} onChange={(next) => update(question.id, next)} />
            </fieldset>
            {handedIn && (
              <p className={`feedback ${right.includes(question) ? 'right' : 'wrong'}`}>
                {right.includes(question) ? 'Correct. ' : 'Not this one. '}<MathText text={question.solution} />
              </p>
            )}
          </div>
        ))}
        {!handedIn && <button className="button hand-in" type="submit">Hand in the quiz</button>}
        <p className="feedback wrong" role="status">{message}</p>
      </form>
      <p className="score" role="status">
        {handedIn && `You got ${right.length} of ${section.questions.length}, with ${concepts} of 3 concept questions. ${mastered ? 'Mastered.' : 'Not mastered yet.'}`}
      </p>
      {handedIn && <button className="button quiet" type="button" onClick={() => onHandIn(false)}>Try this quiz again</button>}
    </>
  );
}
