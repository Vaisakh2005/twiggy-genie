// Allergies typed or spoken in the chat. Mentions add restrictions at once.
// Removing one needs a clear request and then a "yes".
const WORDS: [string, RegExp][] = [
  ["dairy", /\b(milk|dairy|lactose|doodh)\b/i],
  ["peanut", /\b(peanuts?|ground ?nuts?|moongphali|mungfali|nuts?)\b/i],
  ["tree_nut", /\b(tree[ _-]?nuts?|nuts?|cashews?|almonds?|kaju|badam)\b/i],
  ["gluten", /\b(gluten|wheat)\b/i],
  ["soy", /\b(soy|soya)\b/i],
  ["egg", /\b(eggs?|anda)\b/i],
  ["shellfish", /\b(shell ?fish|prawns?|shrimps?|crabs?)\b/i],
];
const MENTION = /allerg|intoleran|\bcan(no|')?t (eat|have)\b|[- ]free\b/i;

export const saidAllergens = (message: string) =>
  MENTION.test(message) ? WORDS.filter(([, re]) => re.test(message)).map(([name]) => name) : [];

export const ALLERGENS = WORDS.map(([name]) => name);

const ITEM = "(?:tree[ _-]?nuts?|ground ?nuts?|peanuts?|nuts?|cashews?|almonds?|kaju|badam|moongphali|mungfali|milk|dairy|lactose|doodh|gluten|wheat|soya?|eggs?|anda|shell ?fish|prawns?|shrimps?|crabs?)";
const LIST = `(${ITEM}(?:\\s*(?:,|&|and|or)\\s*${ITEM})*)`;
const ALLERGY = "allerg(?:y|ies)";
const HAVE_NOT = "i (?:don'?t|do not) have";
const NOT_ALLERGIC = "(?:i'?m|i am) not allergic";
const whole = (body: string) => new RegExp(`^(?:please |pls )?(?:${body})(?: any ?more| now)?(?: please| pls)?$`);

const ANY = [
  `(?:i (?:have|ve got) )?no (?:food )?${ALLERGY}`,
  `${HAVE_NOT} (?:any )?(?:food )?${ALLERGY}`,
  `(?:remove|clear|delete) (?:all )?(?:(?:my|the) )?${ALLERGY}`,
  `${NOT_ALLERGIC}(?: to anything)?`,
  `(?:mujhe )?koi ${ALLERGY} nahin?(?: hai)?`,
].map(whole);

const NAMED = [
  `(?:i (?:have|ve got) )?no ${LIST} ${ALLERGY}`,
  `${HAVE_NOT} (?:a |an |any )?${LIST} ${ALLERGY}`,
  `(?:remove|clear|delete) (?:(?:my|the) )?${LIST} ${ALLERGY}`,
  `(?:remove|clear|delete) ${LIST} from (?:my )?${ALLERGY}`,
  `${NOT_ALLERGIC} to ${LIST}`,
].map(whole);

// Only a whole message counts, so "no peanuts, I have an allergy" never removes anything.
export function removalAsked(message: string): "all" | string[] | null {
  const text = message.toLowerCase().replace(/’/g, "'").replace(/[.!]+$/, "").replace(/\s+/g, " ").trim();
  if (ANY.some((re) => re.test(text))) return "all";
  for (const re of NAMED) {
    const found = text.match(re)?.[1];
    if (found) return WORDS.filter(([, word]) => word.test(found)).map(([name]) => name);
  }
  return null;
}
