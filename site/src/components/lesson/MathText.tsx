import type { ReactNode } from 'react';

// Lesson files keep math as plain text with a few marks:
//   e^{3x}  raised text        y_{new}  lowered text
//   ∫ from 0 to 1 of           an integral with its limits
//   lim x→0 of                 a limit
const marks = /∫ from (\S+) to (\S+) of |\blim ([a-zθ]→\S+)(?: of)?(?=\s|$)|\^\{([^}]*)\}|_\{([^}]*)\}/g;

export default function MathText({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let end = 0;
  for (const match of text.matchAll(marks)) {
    const [all, from, to, limit, up, down] = match;
    const key = match.index;
    parts.push(text.slice(end, key));
    end = key + all.length;
    if (from) {
      parts.push(
        <span className="integral" key={key}>
          <span className="visually-hidden">the integral from {from} to {to} of </span>
          <i aria-hidden="true" style={{ fontStyle: 'normal' }}>∫</i>
          <span aria-hidden="true"><span>{to}</span><span>{from}</span></span>
        </span>,
      );
    } else if (limit) parts.push(<span className="limit" key={key}>lim<sub>{limit}</sub></span>);
    else if (up) parts.push(<sup key={key}>{up}</sup>);
    else parts.push(<sub key={key}>{down}</sub>);
  }
  parts.push(text.slice(end));
  return <>{parts}</>;
}

/** The same text without marks, for labels that cannot hold raised text. */
export const plain = (text: string) => text.replace(/([\^_])\{([^}]*)\}/g, '$1$2');
