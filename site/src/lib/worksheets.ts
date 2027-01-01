import { leaveIfClosed } from './account';
import { getPlan } from './plan';
import { getLearner } from './progress';
import { supabase } from './supabase';

export type Question = {
  id: string;
  q: string;
  solution: string;
  tag?: string;
  /** Only a finished number is accepted, not a sum still to be done. */
  plain?: boolean;
} & (
  | { kind: 'exact' | 'anti'; answer: string; range?: [number, number] }
  | { kind: 'parts'; parts: { label: string; answer: string }[] }
  | { kind: 'choice'; options: string[]; answer: number }
);

export type Section = { title: string; questions: Question[] } & (
  | { kind: 'practice' | 'quiz' }
  | { kind: 'clinic'; ideas: string[]; examples: [string, string][] }
);

export interface Worksheet {
  title: string;
  sections: Section[];
}

export type Loaded =
  | { status: 'open'; sheet: Worksheet; owner: string }
  | { status: 'logged-out' | 'upgrade' };

/** Works only in the local preview. The built site has no such address. */
async function privateFile(course: string, unit: string): Promise<Worksheet> {
  const response = await fetch(`/__private/worksheets/${course}/${unit}.json`);
  if (!response.ok) throw new Error(`Worksheet ${course}/${unit} could not be loaded`);
  return response.json();
}

/**
 * Pro and Premium open every worksheet. Free accounts open Unit 1 of the courses
 * in their registered grade. The database enforces this; here it only picks what
 * to show.
 */
export async function loadWorksheet(course: string, unit: string, grade: string): Promise<Loaded> {
  // Local preview only: ?view=draft shows the private file before it is uploaded.
  if (import.meta.env.DEV && new URLSearchParams(location.search).get('view') === 'draft') {
    return { status: 'open', sheet: await privateFile(course, unit), owner: 'draft' };
  }

  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return { status: 'logged-out' };
  if ((await getPlan()) === 'free' && (unit !== '1' || (await getLearner())?.grade !== grade)) return { status: 'upgrade' };

  const owner = session.user.id;
  const { data, error } = await supabase.from('worksheets').select('content').eq('course', course).eq('unit', unit).single();
  if (error) await leaveIfClosed();
  // Local preview only: the worksheet, or the whole table, is not in Supabase yet.
  if (import.meta.env.DEV && (error?.code === 'PGRST205' || error?.code === 'PGRST116')) {
    console.warn('This worksheet is not in Supabase yet, so it came from the private folder.');
    return { status: 'open', sheet: await privateFile(course, unit), owner };
  }
  if (error) throw error;
  return { status: 'open', sheet: data.content as Worksheet, owner };
}
