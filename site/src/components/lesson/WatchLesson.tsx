import { useState } from 'react';
import { getPlan } from '../../lib/plan';
import { videoLink } from '../../lib/videos';

interface Props {
  grade: string;
  id: string;
}

/** Sits above the page numbers, so the video keeps playing while pages change. */
export default function WatchLesson({ grade, id }: Props) {
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  async function open() {
    if (busy) return;
    // On the Free plan, data-upgrade opens the invitation to see plans instead.
    if ((await getPlan()) === 'free') return;
    setBusy(true);
    setProblem('');
    try {
      setLink(await videoLink(grade, id));
    } catch (error) {
      console.warn(error);
      setProblem('The video could not be opened. Please refresh the page and try again.');
    }
    setBusy(false);
  }

  return (
    <section className="watch no-print" aria-label="Video lesson">
      {link ? (
        <>
          <iframe src={link} title="Video lesson" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen />
          <button className="button quiet" type="button" onClick={() => setLink('')}>Close video</button>
        </>
      ) : (
        <button className="button" type="button" data-upgrade="video" aria-disabled={busy} onClick={open}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M7 4.500v15l12.500-7.500Z" fill="currentColor" /></svg>
          {busy ? 'Opening video...' : 'Watch the lesson'}
        </button>
      )}
      <p role="alert">{problem}</p>
    </section>
  );
}
