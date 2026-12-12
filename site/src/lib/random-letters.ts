// The spam bot that began on Dec 10, 2026 fills every box with strings like "PpKnCEpaafHpxoncwGoS": one word,
// 10 or more letters, with capitals jumping in mid-word. It types a stranger's real email address too, hoping
// the form emails them (a way to flood someone's inbox). Every bot send had 3 to 20 boxes like that; none of
// the 23 real sends before it had even one. Two or more such boxes means the bot: the form refuses the send
// and nothing is emailed or saved, but the send is still recorded in the form log with a "maybe bot" tag
// (management's call, 2026-12-11: stop it, don't just label it).

const ONE_WORD = /^[A-Za-z]{10,}$/;

/** One box that looks like the bot's random letters. */
export function isRandomLetters(value: string): boolean {
  const t = value.trim();
  return ONE_WORD.test(t) && (t.match(/[a-z][A-Z]/g) ?? []).length >= 2;
}

/** Why this send looks like the random-letter bot, or null if it doesn't. Takes formFields() output. */
export function randomLetterBot(fields: Record<string, string | string[]>): string | null {
  const hits = Object.entries(fields)
    .filter(([k, v]) => !k.startsWith('_') && typeof v === 'string' && isRandomLetters(v))
    .map(([k]) => k);
  if (hits.length < 2) return null;
  return `Random letters in ${hits.length} boxes (${hits.slice(0, 4).join(', ')}${hits.length > 4 ? ', …' : ''})`;
}

/** What a person sees if their send is refused. A real person who somehow trips it can fix it and resend. */
export const SCRAMBLED = 'Some of the boxes look scrambled. Please check them and send it again.';
