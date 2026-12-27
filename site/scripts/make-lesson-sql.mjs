// Turns the private lesson files into SQL for Supabase's SQL editor.
// Run `npm run lessons`. The result stays in the private folder, out of Git.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../../private/', import.meta.url);
const schema = readFileSync(new URL('../../supabase/schema.sql', import.meta.url), 'utf8');
const quote = (text) => `'${text.replaceAll("'", "''")}'`;

const rows = readdirSync(new URL('lessons/', root)).flatMap((grade) =>
  readdirSync(new URL(`lessons/${grade}/`, root))
    .filter((file) => file.endsWith('.json'))
    .map((file) => {
      const content = JSON.stringify(JSON.parse(readFileSync(new URL(`lessons/${grade}/${file}`, root), 'utf8')));
      return `  (${quote(grade)}, ${quote(file.replace('.json', ''))}, ${quote(content)}::jsonb)`;
    }),
);

writeFileSync(
  new URL('supabase-setup.sql', root),
  `${schema}
-- Lessons
insert into public.lessons (grade, id, content) values
${rows.join(',\n')}
on conflict (grade, id) do update set content = excluded.content, updated_at = now();
`,
);
console.log(`Wrote private/supabase-setup.sql with ${rows.length} lesson(s).`);
