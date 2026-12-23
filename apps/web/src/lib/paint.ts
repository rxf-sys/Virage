/** Typical paints; the first word that is part of the name decides, so the more specific ones come first. */
const PAINTS: [words: string[], color: string][] = [
  [['weiß', 'weiss', 'white'], '#eceae4'],
  [['schwarz', 'black'], '#26272b'],
  [['silber', 'silver'], '#b4b7bb'],
  [['orange'], '#d9641e'],
  [['rot', 'red', 'rubin'], '#b3261e'],
  [['blau', 'blue'], '#23569b'],
  [['grün', 'gruen', 'green'], '#33683f'],
  [['gelb', 'yellow'], '#e2b714'],
  [['grau', 'grey', 'gray', 'anthrazit'], '#74787d'],
  [['violett', 'lila', 'purple'], '#5f3f86'],
  [['beige', 'sand', 'gold'], '#b9a27c'],
  [['braun', 'brown', 'bronze'], '#6a4a35'],
];

/** The colour of a car by the name of its paint, such as "Tornadorot"; nothing for names that do not tell. */
export function paintColor(name: string | null): string | undefined {
  const text = name?.toLocaleLowerCase('de') ?? '';
  return PAINTS.find(([words]) => words.some((word) => text.includes(word)))?.[1];
}
