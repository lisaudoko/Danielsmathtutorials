// A backstop beside the model's own judgement: clear first-person phrases raise an alert
// even if the AI call fails or the student has no questions left.
const PHRASES = [
  ['selfharm', /\b(kill(ing)? myself|end(ing)? my (own )?life|want(ed)? to die|wanna die|suicidal|(hurt|harm|cut)(ting)? myself)\b/i],
  ['abuse', /\b((is|been|keeps?|was) (abusing|raping|molesting|beating|touching) me|(raped|molested|abused) me|touch(es|ed) me (down there|in my private))\b/i],
  ['danger', /\b((going|threatening|threatened) to (kill|hurt) me|i('m| am) not safe)\b/i]
];
const detect = text => PHRASES.find(([, re]) => re.test(text))?.[0] || null;

// Added by the server, so the numbers are always right.
const HELP = `You do not have to deal with this alone. Please tell a trusted adult today.
SafeSpot, for under-18s, free, any time: 888-723-3776
Suicide prevention helpline: 888-639-5433
If you are in danger now, call 119.`;

module.exports = { detect, HELP };
