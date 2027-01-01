import { describe, expect, it } from 'vitest';
import { courses, lessonNumber } from '../src/data/courses';
import { grades } from '../src/data/grades';
import { courseToOpen, quizAverage, standing } from '../src/lib/progress';

describe('courses', () => {
  it.each(courses)('$name has different lesson addresses and a real grade', (course) => {
    const ids = course.units.flatMap((unit) => unit.lessons.map((lesson) => lesson.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(grades.some((grade) => grade.slug === course.grade)).toBe(true);
  });

  // video_lock in supabase/schema.sql reads "earlier" from the ids.
  it.each(courses)('$name has lesson ids that sort in course order', (course) => {
    const ids = course.units.flatMap((unit) => unit.lessons.map((lesson) => lesson.id));
    expect([...ids].sort()).toEqual(ids);
  });

  it('shows lesson numbers with a dot', () => {
    expect(lessonNumber('1-1')).toBe('1.1');
    expect(lessonNumber('e-6')).toBe('E.6');
  });
});

describe('standing', () => {
  const course = courses[0];
  const all = course.units.flatMap((unit) => unit.lessons);
  const finish = (...lessons: string[]) => lessons.map((lesson) => ({ grade: course.slug, lesson }));

  it('starts at the first lesson', () => {
    expect(standing(course, [])).toEqual({ done: 0, total: all.length, next: all[0] });
  });

  it('points to the first gap when lessons are done out of order', () => {
    const result = standing(course, finish('1-1', '3-2'));
    expect(result.done).toBe(2);
    expect(result.next?.id).toBe('1-2');
  });

  it('ignores other courses and lessons that no longer exist', () => {
    expect(standing(course, [{ grade: 'calculus-1', lesson: '1-1' }, ...finish('99-1')]).done).toBe(0);
  });

  it('has no next lesson when everything is finished', () => {
    expect(standing(course, finish(...all.map((lesson) => lesson.id))).next).toBeUndefined();
  });
});

describe('quizAverage', () => {
  const course = courses[0];
  const quiz = (lesson: string, score: number, grade = course.slug) => ({ grade, lesson, score, total: 4 });

  it('is empty before the first quiz, and ignores other courses', () => {
    expect(quizAverage(course, [])).toBeNull();
    expect(quizAverage(course, [quiz('1-1', 4, 'calculus-1'), quiz('99-1', 4)])).toBeNull();
  });

  it('averages the finished quizzes only', () => {
    expect(quizAverage(course, [quiz('1-1', 4), quiz('1-2', 3), quiz('2-1', 4)])).toBe(92);
    expect(quizAverage(course, [quiz('1-1', 0)])).toBe(0);
  });

  it('shows 100 only when every answer was right', () => {
    const all = course.units.flatMap((unit) => unit.lessons.map((lesson) => ({ ...quiz(lesson.id, 4), total: 100, score: 100 })));
    expect(quizAverage(course, all)).toBe(100);
    expect(quizAverage(course, [{ ...all[0], score: 99 }, ...all.slice(1)])).toBe(99);
  });
});

describe('courseToOpen', () => {
  const own = courses.filter((course) => course.grade === 'college');
  const [first, second] = own;
  const done = (course: typeof first, count = Infinity) =>
    course.units.flatMap((unit) => unit.lessons).slice(0, count).map((lesson) => ({ grade: course.slug, lesson: lesson.id }));

  it('starts with the main course, or else the first one', () => {
    expect(courseToOpen(own, [])).toBe(first);
    expect(courseToOpen(own, [], 'Another course')).toBe(first);
    expect(courseToOpen(own, [], second.name)).toBe(second);
  });

  it('stays with a course they have begun', () => {
    expect(courseToOpen(own, done(second, 2))).toBe(second);
    expect(courseToOpen(own, done(first, 2), second.name)).toBe(first);
  });

  it('moves on when a course is finished', () => {
    expect(courseToOpen(own, done(first))).toBe(second);
    expect(courseToOpen(own, own.flatMap((course) => done(course)))).toBe(first);
  });
});
