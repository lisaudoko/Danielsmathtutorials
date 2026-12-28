import { useEffect, useState } from 'react';
import { askAssistant, longestQuestion, questionsLeft, type Message } from '../../lib/assistant';
import MathText from './MathText';

interface Props {
  grade: string;
  id: string;
}

const problems: Record<string, string> = {
  daily_limit: 'You have used all of today’s questions. You can ask again tomorrow.',
  needs_premium: 'The lesson assistant is part of Premium.',
  not_logged_in: 'Please log in again to use the assistant.',
  account_closed: 'This account is closed.',
  no_lesson: 'The assistant is not ready for this lesson yet.',
};

/** Under each lesson for Premium members. What is typed is gone when the page closes. */
export default function Assistant({ grade, id }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState('');
  const [left, setLeft] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  useEffect(() => { questionsLeft().then(setLeft); }, []);

  async function ask(event: { preventDefault: () => void }) {
    event.preventDefault();
    const content = question.trim();
    if (!content || busy) return;
    const asked: Message[] = [...messages, { role: 'user', content }];
    setBusy(true);
    setProblem('');
    try {
      const reply = await askAssistant(grade, id, asked);
      setMessages([...asked, { role: 'assistant', content: reply.answer }]);
      setLeft(reply.left);
      setQuestion('');
    } catch (error) {
      console.warn(error);
      const code = (error as Error).message;
      if (code === 'daily_limit') setLeft(0);
      // The question stays in the box, so it can be sent again.
      setProblem(problems[code] ?? 'The assistant could not answer. Please try again in a moment.');
    }
    setBusy(false);
  }

  return (
    <section className="assistant no-print" aria-labelledby="assistant-title">
      <h2 id="assistant-title">Ask about this lesson</h2>
      <p className="about">This is an AI, not a person, and it can make mistakes. Check important answers against the lesson.</p>
      <p className="about">Do not type your name or anything personal. Questions go to Anthropic, the company that makes the AI, to be answered. We do not save them.</p>

      <div role="log" aria-label="Conversation">
        {messages.map((message, i) => (
          <div key={i} className={message.role === 'user' ? 'said mine' : 'said reply'}>
            <strong>{message.role === 'user' ? 'You' : 'AI assistant'}</strong>
            <p><MathText text={message.content} /></p>
          </div>
        ))}
      </div>

      <form onSubmit={ask}>
        <label htmlFor="assistant-question">Your question</label>
        <textarea
          id="assistant-question"
          rows={3}
          maxLength={longestQuestion}
          value={question}
          readOnly={busy}
          onChange={(event) => setQuestion(event.target.value)}
        />
        <div>
          <button className="button" type="submit" disabled={busy || left === 0 || !question.trim()}>
            {busy ? 'Thinking...' : 'Ask'}
          </button>
          {left !== null && <span>{left === 1 ? '1 question' : `${left} questions`} left today</span>}
        </div>
      </form>
      <p className="problem" role="alert">{problem}</p>
    </section>
  );
}
