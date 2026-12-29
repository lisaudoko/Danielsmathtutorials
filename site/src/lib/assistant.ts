import { supabase } from './supabase';

// The lesson assistant. The service in supabase/functions/assistant checks the
// plan and counts the tokens. Questions and answers are kept on the page only.

export interface Message {
  role: 'user' | 'assistant';
  content: string;
}

/** The service accepts this many characters, and this many earlier exchanges. */
export const longestQuestion = 500;
export const earlierKept = 4;

/** Tokens the person has, or null when that is unknown. */
export async function tokensLeft(): Promise<number | null> {
  const { data, error } = await supabase.rpc('assistant_left');
  if (error) console.warn(error);
  return error ? null : data;
}

/** Sends the conversation, newest question last. Throws an Error whose message is its code. */
export async function askAssistant(grade: string, lesson: string, messages: Message[]): Promise<{ answer: string; used: number; left: number | null }> {
  const { data, error } = await supabase.functions.invoke('assistant', {
    body: { grade, lesson, messages: messages.slice(-(earlierKept * 2 + 1)) },
  });
  if (!error && typeof data?.answer === 'string') {
    // An out-of-date service may send no counts. The answer must still show.
    return { answer: data.answer, used: data.used ?? 0, left: data.left ?? null };
  }
  const reason = await error?.context?.json?.().catch(() => null);
  throw new Error(reason?.error ?? 'failed');
}
