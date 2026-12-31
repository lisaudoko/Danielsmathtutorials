// Turns the private lesson files into SQL for Supabase's SQL editor.
// Run `npm run lessons`. The files go in private/supabase/, out of Git, and are
// numbered in the order to run them. Large courses are split, because the
// editor refuses very long scripts.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

import { courseGrades, publish } from './worksheet-format.mjs';

const root = new URL('../../private/', import.meta.url);
const out = new URL('supabase/', root);
const limit = 230_000;
const quote = (text) => `'${text.replaceAll("'", "''")}'`;

let number = 0;
function write(name, sql) {
  const file = `${++number}-${name}.sql`;
  writeFileSync(new URL(file, out), sql);
  console.log(`private/supabase/${file}, ${Math.round(sql.length / 1000)} KB`);
}

// Checked first, so a mistyped entry stops the script before it writes anything.
const { library, videos } = JSON.parse(readFileSync(new URL('videos.json', root), 'utf8'));
const videoRows = Object.entries(videos).flatMap(([course, lessons]) => Object.entries(lessons).map(([lesson, video]) => {
  if (!existsSync(new URL(`lessons/${course}/${lesson}.json`, root))) throw new Error(`videos.json: there is no lesson ${course} ${lesson}`);
  return `  (${quote(course)}, ${quote(lesson)}, ${library}, ${quote(video)})`;
}));

rmSync(out, { recursive: true, force: true });
mkdirSync(out);
write('setup', readFileSync(new URL('../../supabase/schema.sql', import.meta.url), 'utf8'));
for (const course of readdirSync(new URL('lessons/', root))) {
  const parts = [[]];
  let size = 0;
  for (const file of readdirSync(new URL(`lessons/${course}/`, root)).filter((name) => name.endsWith('.json'))) {
    const content = JSON.stringify(JSON.parse(readFileSync(new URL(`lessons/${course}/${file}`, root), 'utf8')));
    const row = `  (${quote(course)}, ${quote(file.replace('.json', ''))}, ${quote(content)}::jsonb)`;
    if (size + row.length > limit) {
      parts.push([]);
      size = 0;
    }
    parts.at(-1).push(row);
    size += row.length;
  }
  parts.forEach((rows, i) => write(
    `${course}${parts.length > 1 ? `-part-${i + 1}` : ''}`,
    `-- ${course}: ${rows.length} lessons\ninsert into public.lessons (grade, id, content) values\n${rows.join(',\n')}\non conflict (grade, id) do update set content = excluded.content, updated_at = now();\n`,
  ));
}
// Worksheets: one file for each course, split like the lessons.
const sheets = new URL('worksheets/', root);
for (const course of existsSync(sheets) ? readdirSync(sheets) : []) {
  const grade = courseGrades[course];
  if (!grade) throw new Error(`worksheet-format.mjs: give the grade of ${course} in courseGrades`);
  const parts = [[]];
  let size = 0;
  for (const file of readdirSync(new URL(`${course}/`, sheets)).filter((name) => name.endsWith('.mjs'))) {
    const { default: sheet } = await import(new URL(`${course}/${file}`, sheets));
    const row = `  (${quote(course)}, ${quote(file.replace('.mjs', ''))}, ${quote(grade)}, ${quote(JSON.stringify(publish(sheet)))}::jsonb)`;
    if (size + row.length > limit) {
      parts.push([]);
      size = 0;
    }
    parts.at(-1).push(row);
    size += row.length;
  }
  parts.forEach((rows, i) => write(
    `${course}-worksheets${parts.length > 1 ? `-part-${i + 1}` : ''}`,
    `-- ${course}: ${rows.length} unit worksheets\ninsert into public.worksheets (course, unit, grade, content) values\n${rows.join(',\n')}\non conflict (course, unit) do update set grade = excluded.grade, content = excluded.content, updated_at = now();\n`,
  ));
}
write('videos', `-- ${videoRows.length} lesson videos, from private/videos.json\ninsert into public.videos (grade, lesson, library, video) values\n${videoRows.join(',\n')}\non conflict (grade, lesson) do update set library = excluded.library, video = excluded.video;\n`);
