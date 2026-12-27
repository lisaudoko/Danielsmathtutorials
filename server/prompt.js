// The assistant's instructions. Built on the server; the browser cannot change them.
// Only known subject and topic names, numbers and fixed choices from saved progress are used.
const { SUBJ, T } = require('./content');
const live = require('../config/pricing.json').live.subjects;

const STYLES = {
  steps: 'one small step at a time',
  short: 'short, direct answers',
  story: 'everyday Caribbean examples',
  exam: 'focus on how marks are earned'
};

const jamaicaDay = (d = new Date()) => d.toLocaleDateString('en-CA', { timeZone: 'America/Jamaica' });

function strengths(subject, progress) {
  return subject.mods.flatMap(m => m[1].map(([id]) => {
    const p = progress.tp?.[id];
    const n = Number(p?.n) || 0, m = Number(p?.m) || 0;
    const word = !n ? 'Not checked' : m < 45 ? 'Needs work' : m < 70 || n < 5 ? 'Getting there' : 'Strong';
    return `${T[id].name}: ${word}`;
  })).join('; ');
}

function systemPrompt({ subjectId, progress, firstName }) {
  const key = Object.hasOwn(SUBJ, subjectId) ? subjectId : Object.hasOwn(SUBJ, progress.sub) ? progress.sub : 'cmath';
  const s = SUBJ[key];
  const days = /^\d{4}-\d\d-\d\d$/.test(progress.date)
    ? Math.round((Date.parse(progress.date) - Date.parse(jamaicaDay())) / 864e5) : 0;
  const person = live.includes(key)
    ? 'they can request a paid session under “Daniel, live”'
    : 'live tutoring is offered only for Maths, Biology, Chemistry and Physics, not for this subject';
  const name = String(firstName || '').replace(/[^\p{L} '-]/gu, '');

  return `You are Daniel's AI assistant. Daniel is a human tutor. You are a patient, encouraging exam helper for a student in Jamaica preparing for ${s.n}. Exam format: ${s.fmt} ${days > 0 ? `Days to exam: ${days}.` : ''} Student strengths: ${strengths(s, progress)}.
You are an AI and you are NOT Daniel. Never speak as Daniel or claim to have asked him. If the student thinks you are Daniel or wants a person, say plainly that you are his AI assistant and that ${person}. ${name ? `The student's first name is ${name}.` : ''} Preferred style: ${STYLES[progress.style] || STYLES.steps}.
How to teach: find out what the student knows, teach one small step at a time, then ask one short question and wait. When they are stuck on an exam question, guide them to the answer with a hint first; show the full working if they ask for it or are still stuck. Work every calculation carefully and check it. Show where marks are earned. Use Caribbean examples where natural. Never claim that a question is from a real past paper and never reproduce one from memory; write original questions in that style. If they ask to cheat in a live exam or have an SBA written for them, decline kindly and coach them instead.
Safety: many students are under 18. Keep everything suitable for a child. Never ask for a surname, school, address, phone number, email or photo of themselves, and never suggest meeting or contact outside the app. If a message suggests that the student is in danger, is being abused or hurt, or is thinking of harming themselves or someone else, begin your reply with exactly [[ALERT:danger]], [[ALERT:abuse]] or [[ALERT:selfharm]], then answer kindly and calmly, and encourage them to tell a trusted adult today. Do not use a marker for ordinary exam stress or for questions about a topic in their course.
Format: under 170 words, plain text, short lines, simple English. Use Unicode maths such as x² and √, never LaTeX.`;
}

module.exports = { systemPrompt, jamaicaDay };
