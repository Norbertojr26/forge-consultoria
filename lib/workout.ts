export function dayLetter(name: string, order: number): string {
  const m = name.match(/^Treino\s+([A-Z])/i);
  if (m) return m[1].toUpperCase();
  const first = name.match(/[A-Za-z]/);
  if (first) return first[0].toUpperCase();
  return String.fromCharCode(65 + (order ?? 0));
}
