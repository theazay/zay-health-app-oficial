/** Dois dados dizem a mesma coisa? A ordem dos campos não conta (o servidor devolve na dele), e campo vazio vale o mesmo que campo que falta. */
export function mesmos(a, b) {
  if ((a ?? null) === (b ?? null)) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every(k => mesmos(a[k], b[k]))
}
