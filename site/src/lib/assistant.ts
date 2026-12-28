import { supabase } from './supabase';

// The lesson assistant. The service in supabase/functions/assistant checks the
// plan and the daily limit. Questions and answers are kept on the page only.

export interface Message {
  role: 'user' | 'assistant';
  content: string;
}

/** The service accepts this many characters, and this many earlier exchanges. */
export const longestQuestion = 500;
export const earlierKept = 4;

/** Questions left today, or null when that is unknown. */
export async function questionsLeft(): Promise<number | null> {
  const { data, error } = await supabase.rpc('assistant_left');
  if (error) console.warn(error);
  return error ? null : data;
}

/** Sends the conversation, newest question last. Throws an Error whose message is its code. */
export async function askAssistant(grade: string, lesson: string, messages: Message[]): Promise<{ answer: string; left: number }> {
  const { data, error } = await supabase.functions.invoke('assistant', {
    body: { grade, lesson, messages: messages.slice(-(earlierKept * 2 + 1)) },
  });
  if (!error && typeof data?.answer === 'string') return data;
  const reason = await error?.context?.json?.().catch(() => null);
  throw new Error(reason?.error ?? 'failed');
}
