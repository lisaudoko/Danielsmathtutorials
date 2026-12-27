import { useEffect, useRef, useState } from 'react';
import { loadLesson, type Lesson } from '../../lib/lessons';
import Picture from './Picture';
import QuickCheck from './QuickCheck';
import './lesson.css';

interface Props {
  grade: string;
  id: string;
  next?: { href: string; title: string };
}

type State = { status: 'checking' | 'locked' | 'failed' } | { status: 'open'; lesson: Lesson };

export default function LessonView({ grade, id, next }: Props) {
  const [state, setState] = useState<State>({ status: 'checking' });
  const address = `/lessons/${grade}/${id}/`;

  useEffect(() => {
    loadLesson(grade, id).then(
      (lesson) => {
        if (lesson) return setState({ status: 'open', lesson });
        // The saved login has ended, so bring back the log in and sign up links.
        document.documentElement.classList.remove('logged-in');
        setState({ status: 'locked' });
      },
      () => setState({ status: 'failed' }),
    );
  }, [grade, id]);

  switch (state.status) {
    case 'open':
      return <LessonPages lesson={state.lesson} next={next} />;
    case 'failed':
      return <p className="locked" role="alert">This lesson could not be loaded. Please refresh the page to try again.</p>;
    case 'locked':
      return <Locked next={address} />;
    default:
      return (
        <>
          <p className="loading" data-logged-in>Loading lesson...</p>
          <div data-logged-out><Locked next={address} /></div>
        </>
      );
  }
}

function Locked({ next }: { next: string }) {
  return (
    <section className="locked">
      <h2>Log in to open this lesson</h2>
      <p>Lessons include worked examples and a quiz that checks your answers.</p>
      <div>
        <a className="button" href="/signup/">Sign up</a>
        <a className="button quiet" href={`/login/?next=${next}`}>Log in</a>
      </div>
    </section>
  );
}

function LessonPages({ lesson, next }: { lesson: Lesson; next?: Props['next'] }) {
  const titles = [
    'Key ideas',
    ...lesson.examples.map((example) => (example.mistake ? `Common mistake: ${example.title}` : example.title)),
    'Quiz',
    'Recap',
  ];
  // The page number lives in the address (#2), so refresh and the Back button work.
  const fromAddress = () => Math.min(Math.max(Number(location.hash.slice(1)) || 1, 1), titles.length) - 1;
  const [page, setPage] = useState(fromAddress);
  const [results, setResults] = useState<Record<number, boolean>>({});
  const [round, setRound] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  const practice = lesson.examples.length + 1;
  const total = lesson.checks.length;
  const answered = Object.keys(results).length;
  const score = Object.values(results).filter(Boolean).length;

  useEffect(() => {
    const change = () => {
      setPage(fromAddress());
      top.current?.scrollIntoView();
      top.current?.focus({ preventScroll: true });
    };
    addEventListener('hashchange', change);
    return () => removeEventListener('hashchange', change);
  }, []);

  const example = lesson.examples[page - 1];

  return (
    <div className="lesson" ref={top} tabIndex={-1} aria-label={`Page ${page + 1} of ${titles.length}: ${titles[page]}`} role="group">
      <nav className="steps" aria-label="Lesson pages">
        <ol>
          {titles.map((title, i) => (
            <li key={title}>
              <a href={`#${i + 1}`} aria-current={i === page ? 'step' : undefined} aria-label={`Page ${i + 1}: ${title}`} className={i < page ? 'before' : ''}>{i + 1}</a>
            </li>
          ))}
        </ol>
      </nav>

      <h2>{titles[page]}</h2>

      {page === 0 && (
        <>
          <div className="hook">
            <p>{lesson.hook.text}</p>
            <p className="think">Think: {lesson.hook.think.charAt(0).toLowerCase() + lesson.hook.think.slice(1)}</p>
          </div>
          <div className="ideas">
            {lesson.ideas.map((idea) => (
              <div key={idea.title}>
                <h3>{idea.title}</h3>
                <p>{idea.text}</p>
                <p className="math">{idea.example}</p>
              </div>
            ))}
          </div>
          {lesson.figure.intro && <Picture figure={lesson.figure} />}
          <p className="extra">Prefer to watch? <a href="/pricing/" data-upgrade="video">See the video lesson</a></p>
        </>
      )}

      {example && (
        <>
          {example.picture && <Picture figure={lesson.figure} />}
          <div className={`example ${example.mistake ? 'mistake' : ''}`}>
            <p className="question">{example.question}</p>
            <ol>{example.steps.map((step) => <li key={step}>{step}</li>)}</ol>
            <p className="answer">Answer: <strong>{example.answer}</strong></p>
          </div>
        </>
      )}

      {/* Stays on the page while hidden, so answers are kept when someone looks back. */}
      <div hidden={page !== practice}>
        <p className="lead">Choose an answer for each question. If you miss, you get a hint and another try.</p>
        {lesson.checks.map((check, i) => (
          <QuickCheck
            key={`${round}-${i}`}
            check={check}
            number={i + 1}
            onDone={(firstTry) => setResults((previous) => ({ ...previous, [i]: firstTry }))}
          />
        ))}
        <p className="score" role="status">{answered === total && `You got ${score} of ${total} right on the first try.`}</p>
        {answered === total && (
          <div className="after">
            <button className="button quiet" type="button" onClick={() => { setResults({}); setRound(round + 1); top.current?.scrollIntoView(); }}>
              Try the quiz again
            </button>
            <a className="button quiet" href="/book/" data-upgrade="tutor">Get help from a tutor</a>
          </div>
        )}
      </div>

      {page === titles.length - 1 && (
        <>
          <ul className="recap">{lesson.recap.map((point) => <li key={point}>{point}</li>)}</ul>
          <h3 className="more">More practice on paper</h3>
          <p className="lead">Show your work, then check your answer.</p>
          <ol className="try">
            {lesson.tryIt.map((item) => (
              <li key={item.question}>
                <p>{item.question}</p>
                <details><summary>Show answer</summary><strong>{item.answer}</strong></details>
              </li>
            ))}
          </ol>
        </>
      )}

      <div className="turn">
        {page > 0 && <a className="button quiet" href={`#${page}`}>Back</a>}
        {page < titles.length - 1 && <a className="button forward" href={`#${page + 2}`}>Next: {titles[page + 1]}</a>}
        {page === titles.length - 1 && next && <a className="button forward" href={next.href}>Next lesson: {next.title}</a>}
      </div>
    </div>
  );
}
