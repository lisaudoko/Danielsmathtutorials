// Turns the private lesson files into SQL for Supabase's SQL editor.
// Run `npm run lessons`. The files go in private/supabase/, out of Git, and are
// numbered in the order to run them. Large courses are split, because the
// editor refuses very long scripts.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const root = new URL('../../private/', import.meta.url);
const out = new URL('supabase/', root);
const limit = 230_000;
const quote = (text) => `'${text.replaceAll("'", "''")}'`;

rmSync(out, { recursive: true, force: true });
mkdirSync(out);
let number = 0;
function write(name, sql) {
  const file = `${++number}-${name}.sql`;
  writeFileSync(new URL(file, out), sql);
  console.log(`private/supabase/${file}, ${Math.round(sql.length / 1000)} KB`);
}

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
