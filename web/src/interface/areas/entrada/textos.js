// O que as telas de fora conferem antes de mandar. Puro.

/** O dia de hoje no relógio de quem olha, em AAAA-MM-DD. */
export function diaLocal(d = new Date()) {
  const dois = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`
}

export const CADASTRO_VAZIO = Object.freeze({ nome: '', nascimento: '', sexo: '', alturaCm: '' })

/** O primeiro que falta, na ordem da tela: { campo, texto } ou null. */
export function faltaNoCadastro(f, aceite) {
  if (!f.nome.trim()) return { campo: 'nome', texto: 'Preencha o seu nome.' }
  if (!f.nascimento) return { campo: 'nascimento', texto: 'Preencha a data de nascimento.' }
  if (!f.sexo) return { campo: 'sexo', texto: 'Escolha a tabela de referência.' }
  if (!aceite) return { campo: 'aceite', texto: 'Para guardar dado de saúde, precisamos do seu consentimento.' }
  return null
}
export const paraEnviar = f => ({ ...f, nome: f.nome.trim(), alturaCm: f.alturaCm ? Number(f.alturaCm) : null })
