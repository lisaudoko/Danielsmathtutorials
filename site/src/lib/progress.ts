import type { Course, LessonOutline } from '../data/courses';
import { leaveIfClosed } from './account';
import { supabase } from './supabase';

export interface Learner {
  id: string;
  nickname: string | null;
  /** The grade chosen at sign-up. Only this one will count toward rewards later. */
  grade: string;
  /** The main course chosen at sign-up, if any. */
  course: string | null;
}

export interface Finished {
  grade: string;
  lesson: string;
  score: number;
  total: number;
}

/** The learner on this account, or null when nobody is logged in. */
export async function getLearner(): Promise<Learner | null> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;
  const { data, error } = await supabase.from('students').select('id, nickname, grade, course').order('created_at').limit(1);
  if (error) throw error;
  if (!data[0]) await leaveIfClosed();
  if (!data[0]) throw new Error('This account has no learner yet');
  return data[0];
}

/** Every lesson this learner has finished, in all courses. */
export async function getFinished(learner: Learner): Promise<Finished[]> {
  const { data, error } = await supabase.from('progress').select('grade, lesson, score, total').eq('student_id', learner.id);
  if (error) throw error;
  return data;
}

/** Saves a finished lesson and keeps the best score. False when nobody is logged in. */
export async function saveLesson(grade: string, lesson: string, score: number, total: number): Promise<boolean> {
  const learner = await getLearner();
  if (!learner) return false;
  const { error } = await supabase.rpc('finish_lesson', {
    p_student: learner.id, p_grade: grade, p_lesson: lesson, p_score: score, p_total: total,
  });
  if (error) throw error;
  return true;
}

export interface Standing {
  done: number;
  total: number;
  /** The first lesson in order that is not finished. Undefined when all are done. */
  next?: LessonOutline;
}

/** Lessons open in any order. This works out which one to point to next. */
export function standing(course: Course, finished: Pick<Finished, 'grade' | 'lesson'>[]): Standing {
  const ids = new Set(finished.filter((item) => item.grade === course.slug).map((item) => item.lesson));
  const lessons = course.units.flatMap((unit) => unit.lessons);
  return {
    done: lessons.filter((lesson) => ids.has(lesson.id)).length,
    total: lessons.length,
    next: lessons.find((lesson) => !ids.has(lesson.id)),
  };
}

/**
 * The course to point to: one they have begun, then their main course, then the
 * first with lessons left. When all are finished, the first course.
 */
export function courseToOpen(own: Course[], finished: Pick<Finished, 'grade' | 'lesson'>[], main?: string | null): Course {
  const open = own.map((course) => ({ course, ...standing(course, finished) })).filter((item) => item.next);
  const rank = (item: (typeof open)[number]) => (item.done ? 2 : 0) + (item.course.name === main ? 1 : 0);
  return open.sort((a, b) => rank(b) - rank(a))[0]?.course ?? own[0];
}
