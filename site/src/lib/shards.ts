import type { Check } from './lessons';
import { leaveIfClosed } from './account';
import { supabase } from './supabase';

// Shards limit quizzes on the Free plan. The database counts them and marks the
// answers: see "Shards" in supabase/schema.sql. The numbers here are for wording
// only and must match it.
export const mostShards = 10;
export const shardsPerHour = 3;

export interface Shards {
  amount: number;
  /** When more arrive, in milliseconds. Null when full. */
  nextAt: number | null;
  /** True on paid plans, where quizzes never use shards. */
  unlimited: boolean;
}
interface Report {
  amount: number;
  next_in: number | null;
  unlimited?: boolean;
}

let current: Shards | null = null;
let timer: ReturnType<typeof setTimeout>;
const listeners = new Set<(shards: Shards) => void>();

/** Calls back now, if the amount is known, and whenever it changes. Returns a way to stop. */
export function watchShards(listener: (shards: Shards) => void): () => void {
  listeners.add(listener);
  if (current) listener(current);
  return () => { listeners.delete(listener); };
}

function update({ amount, next_in, unlimited = false }: Report) {
  current = { amount, nextAt: next_in === null ? null : Date.now() + next_in * 1000, unlimited };
  listeners.forEach((listener) => listener(current!));
  clearTimeout(timer);
  if (next_in !== null && !unlimited) timer = setTimeout(() => loadShards().catch(console.warn), next_in * 1000 + 1000);
}

async function ask(name: string, values?: Record<string, unknown>) {
  const { data, error } = await supabase.rpc(name, values);
  if (error) {
    await leaveIfClosed();
    throw error;
  }
  return data;
}

export async function loadShards(): Promise<void> {
  update(await ask('my_shards'));
}

export interface Marked {
  /** No shards were left, so the answer was not marked. */
  out: boolean;
  right: boolean;
  done: boolean;
  firstTry: boolean;
}

// Local preview only: ?view=draft shows lessons that are not in Supabase yet.
const isDraft = () => import.meta.env.DEV && new URLSearchParams(location.search).get('view') === 'draft';

/** Has the database mark an answer. A first miss costs a shard. */
export async function answerQuestion(grade: string, lesson: string, question: number, choice: number, check: Check, missed: boolean): Promise<Marked> {
  if (isDraft()) {
    const right = choice === check.answer;
    return { out: false, right, done: right || missed, firstTry: right && !missed };
  }
  const data = await ask('answer_question', { p_grade: grade, p_lesson: lesson, p_question: question, p_choice: choice });
  update(data.shards);
  return { out: data.out, right: data.right, done: data.done, firstTry: data.first_try };
}

/** Saves a finished quiz. True when it completed a perfect unit for the first time. */
export async function finishQuiz(grade: string, lesson: string): Promise<{ perfect: boolean; tokens: number }> {
  if (isDraft()) return { perfect: false, tokens: 0 };
  const data = await ask('finish_quiz', { p_grade: grade, p_lesson: lesson });
  update(data.shards);
  return { perfect: data.perfect_unit, tokens: data.tokens ?? 0 };
}

/** For example: "3 more in 42 minutes". */
export function nextShards({ amount, nextAt }: Pick<Shards, 'amount' | 'nextAt'>, now = Date.now()): string {
  if (nextAt === null) return 'You have as many as you can hold';
  const minutes = Math.max(1, Math.ceil((nextAt - now) / 60_000));
  return `${Math.min(shardsPerHour, mostShards - amount)} more in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
}
