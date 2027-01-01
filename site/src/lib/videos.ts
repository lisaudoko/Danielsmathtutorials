import { supabase } from './supabase';

// Lesson videos are on Bunny. The database holds their IDs, checks the plan, and
// signs a link that expires: see "Lesson videos" in supabase/schema.sql.

/** Whether this lesson has a video. False when logged out or when that is unknown. */
export async function hasVideo(grade: string, lesson: string): Promise<boolean> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return false;
  const { data, error } = await supabase.rpc('has_video', { p_grade: grade, p_lesson: lesson });
  if (error) console.warn(error);
  return data === true;
}

/** On Pro, the lesson to finish before this video opens. Null when it is open or unknown. */
export async function videoLock(grade: string, lesson: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('video_lock', { p_grade: grade, p_lesson: lesson });
  if (error) console.warn(error);
  return data ?? null;
}

/** A link to the video player that works for a few hours. Refused on the Free plan, and on Pro while locked. */
export async function videoLink(grade: string, lesson: string): Promise<string> {
  const { data, error } = await supabase.rpc('watch_video', { p_grade: grade, p_lesson: lesson });
  if (error) throw error;
  return data;
}
