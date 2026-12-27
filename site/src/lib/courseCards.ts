import type { Course } from '../data/courses';
import { quizAverage, standing, type Finished } from './progress';

/** Fills in and shows the boxes from CourseCards.astro for these courses. */
export function showCourseCards(own: Course[], finished: Finished[]): void {
  for (const course of own) {
    const card = document.querySelector<HTMLElement>(`[data-course="${course.slug}"]`)!;
    const { done, total } = standing(course, finished);
    const bar = card.querySelector('progress')!;
    bar.max = total;
    bar.value = done;
    card.querySelector('.count')!.textContent = `${done} of ${total} lessons finished`;
    const average = quizAverage(course, finished);
    card.querySelector<HTMLElement>('.average')!.hidden = average === null;
    card.querySelector('.average strong')!.textContent = `${average}%`;
    card.hidden = false;
  }
}
