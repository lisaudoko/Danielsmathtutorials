import { leaveIfClosed } from './account';
import { supabase } from './supabase';

export interface Check {
  question: string;
  options: string[];
  /** Position of the correct option, counting from 0. */
  answer: number;
  /** Why each option is wrong, without giving the answer away. Empty for the correct one. */
  hints: string[];
  solution: string;
}

export interface Example {
  title: string;
  /** Shows a wrong answer and explains it. */
  mistake?: boolean;
  question: string;
  steps: string[];
  answer: string;
  /** Show the lesson's picture beside this example. */
  picture?: boolean;
}

/** One drawing. Short names keep the lesson files small. */
export type Shape =
  /** Text: words, center x and y, width, size, bold, color. */
  | { t: string; x: number; y: number; w: number; s: number; b?: 1; c: string }
  /** Path: SVG path, fill, fill opacity, line color, line width, dashed. */
  | { d: string; f?: string; o?: number; l?: string; w?: number; k?: 1 };

export interface Figure {
  title: string;
  caption: string;
  /** Read aloud by screen readers. */
  alt: string;
  /** Left, top, width and height of the drawing. */
  box: [number, number, number, number];
  shapes: Shape[];
  /** Show the picture on the first page, under the key ideas. */
  intro: boolean;
}

export interface Lesson {
  /** Grade 3 lessons ask something to think about. Calculus lessons add a note. */
  hook: { text: string; think?: string; note?: string };
  ideas: { title: string; text: string; example: string }[];
  /** Facts to remember, listed under the ideas. */
  points?: string[];
  figure?: Figure;
  examples: Example[];
  checks: Check[];
  tryIt: { question: string; answer: string }[];
  recap: string[];
}

/** Works only in the local preview. The built site has no such address. */
async function privateFile(grade: string, id: string): Promise<Lesson> {
  const response = await fetch(`/__private/lessons/${grade}/${id}.json`);
  if (!response.ok) throw new Error(`Lesson ${grade}/${id} could not be loaded`);
  return response.json();
}

/**
 * Gets a lesson for a logged-in person, or null for anyone else. The database
 * refuses people who are not logged in; the check here only picks what to show.
 */
export async function loadLesson(grade: string, id: string): Promise<Lesson | null> {
  // Local preview only: ?view=draft shows the private file before it is uploaded.
  if (import.meta.env.DEV && new URLSearchParams(location.search).get('view') === 'draft') return privateFile(grade, id);

  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;
  const { data, error } = await supabase.from('lessons').select('content').eq('grade', grade).eq('id', id).single();
  if (error) await leaveIfClosed();
  // Local preview only: the lesson, or the whole table, is not in Supabase yet.
  if (import.meta.env.DEV && (error?.code === 'PGRST205' || error?.code === 'PGRST116')) {
    console.warn('This lesson is not in Supabase yet, so it came from the private folder.');
    return privateFile(grade, id);
  }
  if (error) throw error;
  return data.content as Lesson;
}
