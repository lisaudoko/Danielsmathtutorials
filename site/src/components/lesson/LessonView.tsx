import { useEffect, useRef, useState } from 'react';
import { loadLesson, type Lesson } from '../../lib/lessons';
import type { PlanId } from '../../data/plans';
import { getPlan } from '../../lib/plan';
import { playQuizEnd } from '../../lib/sound';
import { hasVideo } from '../../lib/videos';
import { finishQuiz, loadShards, mostShards, nextShards, watchShards, type Shards } from '../../lib/shards';
import type { CalculatorKind } from '../../data/grades';
import Assistant from './Assistant';
import Calculator from './Calculator';
import MathText, { plain } from './MathText';
import Picture from './Picture';
import QuickCheck from './QuickCheck';
import WatchLesson from './WatchLesson';
import './lesson.css';

interface Props {
  grade: string;
  id: string;
  next?: { href: string; title: string };
  calculator?: CalculatorKind;
}

type State = { status: 'checking' | 'locked' | 'failed' } | { status: 'open'; lesson: Lesson; video: boolean; plan: PlanId };

export default function LessonView({ grade, id, next, calculator }: Props) {
  const [state, setState] = useState<State>({ status: 'checking' });
  const address = `/lessons/${grade}/${id}/`;

  useEffect(() => {
    // The plan is loaded too, for the video button and the assistant.
    Promise.all([loadLesson(grade, id), hasVideo(grade, id), getPlan()]).then(
      ([lesson, video, plan]) => {
        if (lesson) return setState({ status: 'open', lesson, video, plan });
        // The saved login has ended, so bring back the log in and sign up links.
        document.documentElement.classList.remove('logged-in');
        setState({ status: 'locked' });
      },
      () => setState({ status: 'failed' }),
    );
  }, [grade, id]);

  switch (state.status) {
    case 'open':
      return (
        <>
          {state.video && <WatchLesson grade={grade} id={id} />}
          <LessonPages lesson={state.lesson} grade={grade} id={id} next={next} />
          {state.plan !== 'free' && <><div className="assistant-space" /><Assistant grade={grade} id={id} plan={state.plan} /></>}
          {calculator && <Calculator kind={calculator} />}
        </>
      );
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

function OutOfShards({ shards }: { shards: Shards }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 15_000);
    return () => clearInterval(timer);
  }, []);
  return (
    <section className="out" role="status">
      <img src="/shard.svg" alt="" width="52" height="52" />
      <div>
        <h3>You are out of shards</h3>
        <p>{nextShards(shards)}. Your quiz will carry on from here, and you can keep reading any lesson while you wait.</p>
        <p>Pro and Premium have no shard limit. <a href="/pricing/">See plans</a></p>
      </div>
    </section>
  );
}

function LessonPages({ lesson, grade, id, next }: Props & { lesson: Lesson }) {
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
  const [saving, setSaving] = useState<'' | 'saving' | 'saved' | 'failed'>('');
  const [perfectUnit, setPerfectUnit] = useState(false);
  const [tokens, setTokens] = useState(0);
  const [shards, setShards] = useState<Shards | null>(null);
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

  useEffect(() => {
    loadShards().catch(console.warn);
    return watchShards(setShards);
  }, []);

  // The lesson counts as finished once every quiz question is answered.
  const finished = answered === total;
  const unlimited = shards?.unlimited ?? false;
  const out = shards?.amount === 0 && !unlimited;
  function save() {
    setSaving('saving');
    finishQuiz(grade, id).then(
      (result) => { setPerfectUnit(result.perfect); setTokens(result.tokens); setSaving('saved'); },
      () => setSaving('failed'),
    );
  }
  useEffect(() => {
    if (!finished) return;
    playQuizEnd(0.45);
    save();
  }, [finished]);

  const example = lesson.examples[page - 1];

  return (
    <div className="lesson" ref={top} tabIndex={-1} aria-label={`Page ${page + 1} of ${titles.length}: ${plain(titles[page])}`} role="group">
      <nav className="steps" aria-label="Lesson pages">
        <ol>
          {titles.map((title, i) => (
            <li key={title}>
              <a href={`#${i + 1}`} aria-current={i === page ? 'step' : undefined} aria-label={`Page ${i + 1}: ${plain(title)}`} className={i < page ? 'before' : ''}>{i + 1}</a>
            </li>
          ))}
        </ol>
      </nav>

      <h2><MathText text={titles[page]} /></h2>

      {page === 0 && (
        <>
          <div className="hook">
            <p>{lesson.hook.text}</p>
            {lesson.hook.think && <p className="think">Think: {lesson.hook.think.charAt(0).toLowerCase() + lesson.hook.think.slice(1)}</p>}
            {lesson.hook.note && <p className="note"><MathText text={lesson.hook.note} /></p>}
          </div>
          <div className="ideas">
            {lesson.ideas.map((idea) => (
              <div key={idea.title}>
                <h3><MathText text={idea.title} /></h3>
                <p><MathText text={idea.text} /></p>
                <p className="math"><MathText text={idea.example} /></p>
              </div>
            ))}
          </div>
          {lesson.figure?.intro && <Picture figure={lesson.figure} />}
          {lesson.points && (
            <>
              <h3 className="more">Remember</h3>
              <ul className="points">{lesson.points.map((point) => <li key={point}><MathText text={point} /></li>)}</ul>
            </>
          )}
        </>
      )}

      {example && (
        <>
          {example.picture && lesson.figure && <Picture figure={lesson.figure} />}
          <div className={`example ${example.mistake ? 'mistake' : ''}`}>
            <p className="question"><MathText text={example.question} /></p>
            <ol>{example.steps.map((step) => <li key={step}><MathText text={step} /></li>)}</ol>
            <p className="answer">Answer: <strong><MathText text={example.answer} /></strong></p>
          </div>
        </>
      )}

      {/* Stays on the page while hidden, so answers are kept when someone looks back. */}
      <div hidden={page !== practice}>
        <p className="lead">Choose an answer for each question. If you miss, you {!unlimited && 'use 1 shard, then '}get a hint and another try.</p>
        {shards && !unlimited && <p className="left"><img src="/shard.svg" alt="" width="22" height="22" /> {shards.amount} of {mostShards} shards left</p>}
        {lesson.checks.map((check, i) => (
          <QuickCheck
            key={`${round}-${i}`}
            check={check}
            grade={grade}
            lesson={id}
            index={i}
            out={out}
            unlimited={unlimited}
            onDone={(firstTry) => setResults((previous) => ({ ...previous, [i]: firstTry }))}
          />
        ))}
        {out && !finished && <OutOfShards shards={shards} />}
        <p className="score" role="status">{finished && `You got ${score} of ${total} right on the first try.`}</p>
        <p className="saved" role="status">
          {saving === 'saving' && 'Saving...'}
          {saving === 'saved' && 'Lesson finished and saved.'}
          {saving === 'saved' && perfectUnit && ` Every quiz in this unit is perfect.${unlimited ? '' : shards?.amount === mostShards ? ' Your shards are full.' : ' You earned 1 shard.'}`}
          {saving === 'saved' && tokens > 0 && ` You finished the unit and earned ${tokens} tokens for Danny.`}
          {saving === 'failed' && <>Your result could not be saved. <button type="button" onClick={save}>Try again</button></>}
        </p>
        {finished && (
          <div className="after">
            <button className="button quiet" type="button" onClick={() => { setResults({}); setSaving(''); setRound(round + 1); top.current?.scrollIntoView(); }}>
              Try the quiz again
            </button>
            <a className="button quiet" href="/book/" data-upgrade="tutor">Get help from a tutor</a>
          </div>
        )}
      </div>

      {page === titles.length - 1 && (
        <>
          <ul className="recap">{lesson.recap.map((point) => <li key={point}><MathText text={point} /></li>)}</ul>
          <h3 className="more">More practice on paper</h3>
          <p className="lead">Show your work, then check your answer.</p>
          <ol className="try">
            {lesson.tryIt.map((item) => (
              <li key={item.question}>
                <p><MathText text={item.question} /></p>
                <details><summary>Show answer</summary><strong><MathText text={item.answer} /></strong></details>
              </li>
            ))}
          </ol>
        </>
      )}

      <div className="turn">
        {page > 0 && <a className="button quiet" href={`#${page}`}>Back</a>}
        {page < titles.length - 1 && <a className="button forward" href={`#${page + 2}`}>Next: <MathText text={titles[page + 1]} /></a>}
        {page === titles.length - 1 && next && <a className="button forward" href={next.href}>Next lesson: {next.title}</a>}
      </div>
    </div>
  );
}
