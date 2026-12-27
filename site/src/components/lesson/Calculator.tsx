import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { CalculatorKind } from '../../data/grades';
import { calculate, CalculatorError, show, type Angle } from '../../lib/calculator';
import './calculator.css';

interface Key {
  label: string;
  /** What goes into the problem. Left out for keys that do something else. */
  text?: string;
  name?: string;
  look?: 'number' | 'equals';
}

const number = (label: string): Key => ({ label, text: label, look: 'number' });
const scientific: Key[] = [
  { label: 'sin', text: 'sin(', name: 'sine' }, { label: 'cos', text: 'cos(', name: 'cosine' }, { label: 'tan', text: 'tan(', name: 'tangent' },
  { label: 'ln', text: 'ln(', name: 'natural log' }, { label: 'log', text: 'log(', name: 'log base 10' },
  { label: 'sin⁻¹', text: 'sin⁻¹(', name: 'inverse sine' }, { label: 'cos⁻¹', text: 'cos⁻¹(', name: 'inverse cosine' }, { label: 'tan⁻¹', text: 'tan⁻¹(', name: 'inverse tangent' },
  { label: 'e', text: 'e' }, { label: '|x|', text: 'abs(', name: 'absolute value' },
];
const basic: Key[] = [
  { label: 'x²', text: '^2', name: 'squared' }, { label: 'xʸ', text: '^', name: 'to the power of' }, { label: '√', text: '√(', name: 'square root' }, { label: 'π', text: 'π', name: 'pi' }, { label: '%', text: '%', name: 'percent' },
  number('7'), number('8'), number('9'), { label: '(', text: '(', name: 'open parenthesis' }, { label: ')', text: ')', name: 'close parenthesis' },
  number('4'), number('5'), number('6'), { label: '×', text: '×', name: 'times' }, { label: '÷', text: '÷', name: 'divided by' },
  number('1'), number('2'), number('3'), { label: '+', text: '+', name: 'plus' }, { label: '−', text: '−', name: 'minus' },
  number('0'), { ...number('.'), name: 'decimal point' }, { label: 'Ans', text: 'Ans', name: 'last answer' }, { label: '⌫', name: 'delete' }, { label: '=', name: 'equals', look: 'equals' },
];

export default function Calculator({ kind }: { kind: CalculatorKind }) {
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState('');
  const [result, setResult] = useState('');
  const [failed, setFailed] = useState(false);
  const [done, setDone] = useState(false);
  const [angle, setAngle] = useState<Angle>(kind === 'scientific-radians' ? 'rad' : 'deg');
  const [moved, setMoved] = useState({ x: 0, y: 0 });
  const last = useRef(0);
  const caret = useRef(0);
  const panel = useRef<HTMLElement>(null);
  const box = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  // Changing the text moves the cursor to the end, so put it back.
  useLayoutEffect(() => {
    if (document.activeElement === box.current) box.current?.setSelectionRange(caret.current, caret.current);
  }, [problem]);

  useEffect(() => {
    if (open) box.current?.focus({ preventScroll: true });
    else if (wasOpen.current) opener.current?.focus({ preventScroll: true });
    wasOpen.current = open;
  }, [open]);

  useEffect(() => {
    const back = () => setMoved({ x: 0, y: 0 });
    addEventListener('resize', back);
    return () => removeEventListener('resize', back);
  }, []);

  function change(text: string, position: number) {
    caret.current = position;
    setProblem(text);
    setResult('');
    setFailed(false);
    setDone(false);
  }

  function insert(text: string) {
    // After an answer, + or × carries on from it and a number starts again.
    if (done) {
      const start = /^[-+−×÷*/^%]/.test(text) ? `Ans${text}` : text;
      return change(start, start.length);
    }
    const at = Math.min(caret.current, problem.length);
    change(problem.slice(0, at) + text + problem.slice(at), at + text.length);
  }

  function erase() {
    const at = done ? problem.length : Math.min(caret.current, problem.length);
    const before = problem.slice(0, at).replace(/((sin|cos|tan)(⁻¹)?\(|(ln|log|abs|√)\(|Ans|.)$/, '');
    change(before + problem.slice(at), before.length);
  }

  function equals() {
    if (!problem.trim()) return;
    try {
      const value = calculate(problem, angle, last.current);
      last.current = value;
      setResult(show(value));
      setFailed(false);
      setDone(true);
      caret.current = problem.length;
    } catch (error) {
      if (!(error instanceof CalculatorError)) throw error;
      setResult(error.message);
      setFailed(true);
    }
  }

  function press(key: Key) {
    if (key.text) insert(key.text);
    else if (key.label === '=') equals();
    else erase();
  }

  function typed(event: KeyboardEvent) {
    if (event.key === 'Enter' || event.key === '=') {
      event.preventDefault();
      equals();
    } else if (done && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      insert(event.key);
    }
  }

  // Drag by the top bar. Phones keep it at the bottom of the screen.
  function grab(event: PointerEvent<HTMLElement>) {
    if ((event.target as Element).closest('button') || !matchMedia('(min-width: 44rem)').matches) return;
    const bar = event.currentTarget;
    const edge = panel.current!.getBoundingClientRect();
    const from = { x: event.clientX, y: event.clientY };
    const keep = (value: number, low: number, high: number) => Math.min(Math.max(value, low), Math.max(low, high));
    const move = (to: globalThis.PointerEvent) => setMoved({
      x: moved.x + keep(to.clientX - from.x, 8 - edge.left, document.documentElement.clientWidth - 8 - edge.right),
      y: moved.y + keep(to.clientY - from.y, 8 - edge.top, innerHeight - 8 - edge.bottom),
    });
    const stop = () => {
      bar.removeEventListener('pointermove', move);
      bar.removeEventListener('pointerup', stop);
      bar.removeEventListener('pointercancel', stop);
    };
    bar.setPointerCapture(event.pointerId);
    bar.addEventListener('pointermove', move);
    bar.addEventListener('pointerup', stop);
    bar.addEventListener('pointercancel', stop);
  }

  if (!open) {
    return (
      <button ref={opener} className="calc-open no-print" type="button" onClick={() => setOpen(true)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.500 3h13v18h-13ZM8.500 6.500h7v3h-7ZM9 13.500h.01M12 13.500h.01M15 13.500h.01M9 17.300h.01M12 17.300h.01M15 17.300h.01" /></svg>
        Calculator
      </button>
    );
  }

  return (
    <section
      ref={panel}
      className="calc no-print"
      aria-label="Calculator"
      style={{ translate: `${moved.x}px ${moved.y}px` }}
      onKeyDown={(event) => { if (event.key === 'Escape') setOpen(false); }}
    >
      <header className="calc-bar" onPointerDown={grab}>
        <strong>Calculator</strong>
        {kind !== 'basic' && (
          <div className="calc-angle" role="group" aria-label="Measure angles in">
            {(['deg', 'rad'] as const).map((unit) => (
              <button key={unit} type="button" aria-pressed={angle === unit} title={unit === 'deg' ? 'Degrees' : 'Radians'} onClick={() => { setAngle(unit); change(problem, problem.length); }}>
                {unit === 'deg' ? 'Deg' : 'Rad'}
              </button>
            ))}
          </div>
        )}
        <button className="calc-close" type="button" aria-label="Close calculator" title="Close" onClick={() => setOpen(false)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </button>
      </header>
      <div className="calc-screen">
        {/* inputMode stops phones from covering the lesson with their keyboard. */}
        <input
          ref={box}
          value={problem}
          inputMode="none"
          autoComplete="off"
          spellCheck={false}
          maxLength={120}
          aria-label="Problem"
          placeholder="0"
          onChange={(event) => change(event.target.value, event.target.selectionStart ?? event.target.value.length)}
          onSelect={(event) => { caret.current = event.currentTarget.selectionStart ?? problem.length; }}
          onKeyDown={typed}
        />
        <div>
          <button type="button" onClick={() => change('', 0)}>Clear</button>
          <output className={failed ? 'failed' : ''}>{result && !failed ? `= ${result}` : result}</output>
        </div>
      </div>
      {/* Pressing a key with the mouse leaves the cursor in the problem. */}
      <div className="calc-keys" onMouseDown={(event) => event.preventDefault()}>
        {[...(kind === 'basic' ? [] : scientific), ...basic].map((key) => (
          <button key={key.label} type="button" className={key.look} aria-label={key.name} onClick={() => press(key)}>{key.label}</button>
        ))}
      </div>
    </section>
  );
}
