// QUEM A PESSOA É E O PESO DELA, prontos para a tela. Puro. "Sobre mim" vale para hoje (`e.real`), não para o dia que se
// olha: a exceção é a idade biológica, que é a mesma conta da pergunta "Que idade meu corpo tem?" e segue o dia dela.
import { comSinal, dataCurta, difEscrita, numero, ok, pesoAte, somarDias } from '../../leituras/base.js'
import { idadeCrua } from '../../leituras/idade.js'

export const kgTxt = kg => `${numero(kg, 1)}\u00a0kg`

/** Anos completos pelo calendário: muda no dia do aniversário, sem fração. */
export const anosFeitos = (nasceu, hoje) => Number(hoje.slice(0, 4)) - Number(nasceu.slice(0, 4)) - (hoje.slice(5) < nasceu.slice(5) ? 1 : 0)

/** A altura que a pessoa disse ou, na falta, a última do app Saúde, sem arredondar: o IMC daqui é o mesmo da idade biológica. { cm, de: 'voce' | 'saude' } ou null. */
export function altura(e) {
  if (e.perfil.alturaCm) return { cm: e.perfil.alturaCm, de: 'voce' }
  const dia = [...e.dias].reverse().find(d => ok(e.dados.dias[d].alturaCm))
  return dia ? { cm: e.dados.dias[dia].alturaCm, de: 'saude' } : null
}

/** A estimativa do dia que se olha, ou null: { bio, parcial }. `parcial`: saiu sem VO₂ máx recente, como diz a pergunta. */
export function idadeDoCorpo(e) {
  if (!e.dia) return null
  const r = idadeCrua(e)
  return r.estado === 'pronto' ? { bio: r.bio, parcial: r.parcial } : null
}

const semValor = (nome, nota) => ({ nome, v: '—', nota })
/** Os números que definem a pessoa, na ordem da folha: [{ nome, v, nota }]. */
export function numeros(e) {
  const nasceu = e.perfil.nascimento
  const a = altura(e)
  const p = pesoAte(e.dados, e.real, e.dias)
  const bio = idadeDoCorpo(e)
  return [
    nasceu ? { nome: 'Idade', v: `${anosFeitos(nasceu, e.real)} anos`, nota: `desde ${dataCurta(nasceu, '')}` } : semValor('Idade', 'falta o nascimento'),
    a ? { nome: 'Altura', v: `${numero(a.cm)} cm`, nota: a.de === 'voce' ? 'informada por você' : 'do app Saúde' } : semValor('Altura', 'falta preencher'),
    p && a
      ? { nome: 'IMC', v: numero(p.kg / (a.cm / 100) ** 2, 1), nota: 'não separa músculo de gordura' }
      : semValor('IMC', p ? 'precisa da altura' : a ? 'precisa do peso' : 'precisa do peso e da altura'),
    bio === null
      ? semValor('Idade biológica', 'ainda faltam medidas')
      : { nome: 'Idade biológica', v: `${numero(bio.bio)} anos`, nota: bio.parcial ? 'estimativa parcial, sem VO₂ máx' : 'estimativa' },
  ]
}

/* ------------------------------------------------ peso */
const UM_MES = 25                     // "há um mês", com folga: quem se pesa todo dia 1º não cai num mês antes
const UM_ANO = 365
/** { atual, frase, lista (mais novo primeiro), grafico: [{ dia, v }] do último ano }. Os ignorados ficam só na lista. */
export function pesos(e) {
  const todos = e.dados.pesos || []
  const atual = pesoAte(e.dados, e.real, e.dias)
  const antes = atual && pesoAte(e.dados, somarDias(atual.dia, -UM_MES), e.dias)
  const desde = atual && somarDias(atual.dia, -UM_ANO)
  return {
    atual,
    frase: antes ? `${comSinal(difEscrita(atual.kg, antes.kg, 1), 1)} kg desde ${dataCurta(antes.dia, e.real)}` : null,
    lista: [...todos].reverse(),
    grafico: atual ? todos.filter(p => p.kg !== null && p.dia >= desde && p.dia <= atual.dia).map(p => ({ dia: p.dia, v: p.kg })) : [],
  }
}
/** De onde veio aquele peso, na lista. */
export function origemDoPeso(p) {
  if (p.kg === null) return 'ignorado'
  if (p.de === 'saude') return 'app Saúde'
  return p.saude !== null ? `você, no lugar de ${kgTxt(p.saude)}` : 'você'
}
