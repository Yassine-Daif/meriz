/**
 * Rend autonome un SVG capturé dans la page. Hors de l'application, les
 * variables CSS du thème n'existent plus : un `var(--c-line-strong)` resté
 * dans un attribut ou un style n'a plus de valeur, et le trait disparaît
 * ou s'affiche mal. On les remplace par leur valeur, et on pose le fond
 * sous tout le dessin.
 */
export function standaloneSvg(svg: string, resolveVariable: (name: string) => string, background: string): string {
  const resolved = svg.replace(/var\((--[\w-]+)\)/g, (match, name: string) => resolveVariable(name).trim() || match)
  return resolved.replace(/(<svg\b[^>]*>)/, `$1<rect width="100%" height="100%" fill="${background}"/>`)
}
