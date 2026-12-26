// Allergies typed or spoken in the chat. They can only add restrictions, never remove one.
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
