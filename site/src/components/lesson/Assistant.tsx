import { useEffect, useRef, useState } from 'react';
import { askAssistant, longestQuestion, tokensLeft, type Message } from '../../lib/assistant';
import MathText from './MathText';
import { sides, useMovableBox } from './useMovableBox';
import './assistant.css';

interface Props {
  grade: string;
  id: string;
  plan: 'pro' | 'premium';
}

const problems: Record<string, string> = {
  needs_plan: 'The lesson assistant is part of Pro and Premium.',
  not_logged_in: 'Please log in again to use the assistant.',
  account_closed: 'This account is closed.',
  no_lesson: 'The assistant is not ready for this lesson yet.',
};

/**
 * A chat box for Pro and Premium members that floats in the bottom corner of a lesson.
 * The calculator has the other corner. What is typed is gone when the page closes.
 */
export default function Assistant({ grade, id, plan }: Props) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState('');
  const [left, setLeft] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const box = useMovableBox();
  // The question being answered, shown while the AI thinks.
  const [waiting, setWaiting] = useState('');

  const [used, setUsed] = useState(0);

  // Asked again each time the box opens, because finishing a unit earns tokens.
  useEffect(() => { if (open) tokensLeft().then(setLeft); }, [open]);

  // The keyboard follows the box when it opens, and returns when it closes.
  useEffect(() => {
    if (open) input.current?.focus();
    else if (wasOpen.current) opener.current?.focus();
    wasOpen.current = open;
  }, [open]);

  // Shows a new answer from its first line.
  useEffect(() => {
    const newest = log.current?.lastElementChild as HTMLElement | null | undefined;
    if ((messages.length || waiting) && newest) log.current!.scrollTop = newest.offsetTop - 12;
  }, [messages, waiting, open]);

  async function ask(event: { preventDefault: () => void }) {
    event.preventDefault();
    const content = question.trim();
    if (!content || busy || left === 0) return;
    const asked: Message[] = [...messages, { role: 'user', content }];
    setBusy(true);
    setProblem('');
    setWaiting(content);
    setQuestion('');
    try {
      const reply = await askAssistant(grade, id, asked);
      setMessages([...asked, { role: 'assistant', content: reply.answer }]);
      setLeft(reply.left);
      setUsed(reply.used);
    } catch (error) {
      console.warn(error);
      const code = (error as Error).message;
      if (code === 'out_of_tokens') setLeft(0);
      // The question goes back in the box, so it can be sent again.
      setQuestion(content);
      const spent = plan === 'premium'
        ? 'You have used all your tokens. You get 2,000 more on the 1st, and finishing a unit in your grade earns 50.'
        : 'You have used all your tokens. You get 1,000 more on the 1st.';
      setProblem(code === 'out_of_tokens' ? spent : problems[code] ?? 'The assistant could not answer. Please try again in a moment.');
    }
    setWaiting('');
    setBusy(false);
  }

  if (!open) {
    return (
      <button className="assistant-open no-print" type="button" ref={opener} onClick={() => setOpen(true)}>
        <span className="hello"><strong>Ask me!</strong> Your math assistant</span>
        <span className="round"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z" /></svg></span>
      </button>
    );
  }

  return (
    <section
      className="assistant no-print"
      ref={box.ref}
      style={box.style}
      role="dialog"
      aria-labelledby="assistant-title"
      onKeyDown={(event) => { if (event.key === 'Escape') setOpen(false); }}
    >
      <header {...box.bar}>
        <button type="button" className="grip" aria-label="Move the box with the arrow keys. Hold Shift to resize it." title="Drag to move" {...box.move}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" /></svg>
        </button>
        <h2 id="assistant-title">Danny (math assistant)</h2>
        <button type="button" aria-label="Close the assistant" onPointerDown={(event) => event.stopPropagation()} onClick={() => setOpen(false)}>×</button>
      </header>

      <div className="talk" ref={log} role="log" aria-label="Conversation">
        <p className="greeting">Hi, I’m Danny. Ask me about this lesson or this website.</p>
        {messages.map((message, i) => (
          <div key={i} className={message.role === 'user' ? 'said mine' : 'said reply'}>
            <strong>{message.role === 'user' ? 'You' : 'Danny (AI)'}</strong>
            <p><MathText text={message.content} /></p>
          </div>
        ))}
        {waiting && (
          <>
            <div className="said mine">
              <strong>You</strong>
              <p><MathText text={waiting} /></p>
            </div>
            <div className="said reply">
              <strong>Danny (AI)</strong>
              <p className="thinking">
                <span className="visually-hidden">Danny is thinking</span>
                <i aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" />
              </p>
            </div>
          </>
        )}
      </div>

      <form onSubmit={ask}>
        <p className="problem" role="alert">{problem}</p>
        <label className="visually-hidden" htmlFor="assistant-question">Your question</label>
        <textarea
          id="assistant-question"
          ref={input}
          rows={2}
          maxLength={longestQuestion}
          placeholder="Type your question"
          value={question}
          readOnly={busy}
          onChange={(event) => setQuestion(event.target.value)}
          // Enter sends, and Shift with Enter starts a new line.
          onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) ask(event); }}
        />
        <div>
          <span role="status">{busy ? 'Thinking...' : left !== null && `${left.toLocaleString('en-US')} tokens left${used ? `, last answer used ${used}` : ''}`}</span>
          <button className="button" type="submit" disabled={busy || left === 0 || !question.trim()}>Ask</button>
        </div>
        <p className="note">Danny is an AI. Do not type personal or sensitive information.</p>
      </form>

      {sides.map((side) => <div key={side} className={`edge ${side}`} aria-hidden="true" {...box.edge(side)} />)}
    </section>
  );
}
