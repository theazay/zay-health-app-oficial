// IDADE BIOLÓGICA, as contas de tela. A estimativa é do motor (motor/idade.js); aqui ela vira texto, com a margem sempre
// junto, e diz o que falta quando ainda não dá para estimar.
import {
  DE_FORA, FONTES, VO2, colado, comSinal, dataCurta, guardar, historicoDaIdade, idadeEm, juntar, maiuscula, mediana, numero, ok, plural, ultimaMedida,
  ultimosDias,
} from '../../leituras/base.js'
import { idadeCrua, pesoEm } from '../../leituras/idade.js'
import { comUnidade, medidaDe } from '../../leituras/medidas.js'

const MINIMO = 5                                                // quantos fatores a conta pede
export const MESES = 3                                           // pontos para o mês a mês virar gráfico
const NEUTRO = 0.15                                             // abaixo disso o fator não puxa para lado nenhum


/** '3,1 anos', '1,0 ano' */
export const anos = v => { const t = numero(Math.abs(v), 1); return `${t} ${t === '1,0' ? 'ano' : 'anos'}` }
const frase = t => colado(`${maiuscula(t)}${/[.!?]$/.test(t) ? '' : '.'}`)

const fraca = f => f.forca < 1
const quanto = f => (f.forca === 0.5 ? 'pela metade' : `${numero(Math.round(f.forca * 100))}%`)

/** De onde saiu o valor do fator: a data da medida (e quanto ela ainda conta, se já é velha) ou quantos dias entraram. */
function baseDe(f, ano) {
  if (f.fixo) return 'Peso das metas, sem data: conta pela metade.'
  if (!f.medidoEm) return f.n ? colado(`${numero(f.n)} ${f.unN}.`) : ''
  const data = dataCurta(f.medidoEm, ano)
  if (fraca(f)) return colado(`Medida de ${data}: antiga, conta ${quanto(f)}.${f.validade ? ` Aos ${f.validade} dias sai da conta.` : ''}`)
  return f.medidas > 1 ? colado(`Mediana de ${numero(f.medidas)} medidas em 30 dias; a última é de ${data}.`) : `Medida de ${data}.`
}
/**
 * O que fica à vista na linha fechada, só nas medidas raras (VO₂ máx e peso): de quando ela é e, se já está velha, quanto
 * ainda conta. `aviso` pede a cor de atenção: a medida envelheceu, e uma nova mudaria a conta.
 */
function quandoDe(f, ano) {
  if (f.fixo) return { quandoTxt: 'peso das metas, sem data', aviso: true }
  if (!f.medidoEm) return { quandoTxt: '', aviso: false }
  const ha = colado(`medido há ${plural(f.ha, 'dia', 'dias')}`)
  if (fraca(f)) return { quandoTxt: `${ha}, conta ${numero(Math.round(f.forca * 100))}%`, aviso: true }
  return f.avisar ? { quandoTxt: ha, aviso: true } : { quandoTxt: `medido em ${dataCurta(f.medidoEm, ano)}`, aviso: false }
}
function fator(f, ano) {
  const [fonteTxt, fonteUrl] = FONTES[f.fonte]
  const [refFonteTxt, refFonteUrl] = FONTES[f.fonteRef] || []
  return {
    ...f, fonteTxt, fonteUrl, refFonteTxt, refFonteUrl, baseTxt: baseDe(f, ano), dicaTxt: frase(f.dica), ...quandoDe(f, ano),
    valorTxt: `${numero(f.valor, f.casas)}${f.un ? ` ${f.un}` : ''}`, refTxt: `${f.refNome}\u00a0${numero(f.ref, f.casas)}`,
    anosTxt: Math.abs(f.anos) < 0.05 ? '0' : comSinal(f.anos, 1), lado: f.anos > NEUTRO ? 'velho' : f.anos < -NEUTRO ? 'novo' : 'neutro',
  }
}

/** O que falta no perfil para a conta existir, em palavras. */
const faltaNoPerfil = p => [!p.nascimento && 'o nascimento', !['M', 'F'].includes(p.sexo) && 'a tabela de referência'].filter(Boolean)

/** Do IMC, só o que falta mesmo: a altura mora no perfil, o peso tem a sua janela. */
function faltaDoImc(e, dia) {
  const altura = ok(e.perfil.alturaCm) || !!ultimaMedida(e.dados, 'alturaCm', dia, 3650)
  const peso = !!pesoEm(e, dia)
  return { pede: `falta ${juntar([!altura && 'a altura', !peso && 'o peso'].filter(Boolean))}`, abrir: altura ? 'peso' : 'perfil' }
}
const faltando = (e, dia) => f => ({ id: f.id, nome: f.nome, pede: colado(`pede ${f.falta}`), ...(f.id === 'imc' ? faltaDoImc(e, dia) : {}) })

/**
 * A idade biológica no dia → { estado, … }
 *   'sem-perfil' { falta: ['o nascimento', …] } · 'menor' · 'sem-dados' { medidos, faltam }
 *   'pronto'     { bio, idade, dif, margem, dentro, tom, fatores, faltam, ganhar, parcial, vo2Txt, bioTxt, idadeTxt, margemTxt }
 * `dentro`: a diferença cabe na margem de erro, então não é melhor nem pior.
 * `parcial`: saiu sem VO₂ máx recente. `vo2Txt`: de quando é o VO₂ máx que entrou, para ficar à vista junto da resposta.
 */
export function idadeBio(e, dia = e.dia) {
  return guardar(e, `idade${dia}`, () => {
    const r = idadeCrua(e, dia)
    if (r.estado === 'sem-perfil') {
      const falta = faltaNoPerfil(e.perfil)
      const idade = idadeEm(e.perfil.nascimento, dia)
      return { estado: !falta.length && idade !== null ? 'menor' : 'sem-perfil', falta: falta.length ? falta : ['o nascimento'] }
    }
    const faltam = r.faltam.map(faltando(e, dia))
    if (r.estado === 'sem-dados') return { estado: 'sem-dados', medidos: r.fatores.map(f => f.nome), faltam, minimo: MINIMO }
    const margem = Math.max(1, Math.round(r.margem))
    const dentro = Math.abs(r.dif) < margem
    const fatores = r.fatores.map(f => fator(f, e.real))
    const vo2 = fatores.find(f => f.id === 'vo2max')
    return {
      estado: 'pronto', bio: r.bio, idade: r.idade, dif: r.dif, margem, dentro, fatores, faltam,
      parcial: r.parcial, vo2Txt: vo2 ? vo2.quandoTxt : `sem medida em ${VO2.fim} dias`,
      tom: dentro ? 'normal' : r.dif < 0 ? 'bom' : 'ruim',
      ganhar: fatores.filter(f => f.anos > 0.3).slice(0, 3),
      bioTxt: numero(r.bio), idadeTxt: numero(r.idade, 1), margemTxt: plural(margem, 'ano', 'anos'),
    }
  }, e.perfil, e.diario.metas.pesoKg)
}

/** A estimativa de 30 em 30 dias, no último ano: [{ dia, bio, idade, n, parcial }]. `parcial`: aquele ponto saiu sem VO₂ máx. */
export const historico = (e, dia = e.dia) => guardar(e, `idadeh${dia}`,
  () => historicoDaIdade(e.dados, e.noites, dia, e.perfil, d => pesoEm(e, d))
    .map(p => ({ dia: p.dia, bio: p.bio, idade: p.idade, n: p.fatores.length, parcial: p.parcial })),
  e.perfil, e.diario.metas.pesoKg)

/** O que o relógio mede e não entra na soma, com o valor típico de 28 dias e o porquê. */
export const deFora = (e, dia = e.dia) => guardar(e, `idadef${dia}`, () => DE_FORA.map(f => {
  const m = medidaDe(f.campo)
  return { id: f.campo, nome: m.nome, porque: frase(f.porque), valorTxt: comUnidade(m, mediana(ultimosDias(dia, 28).map(d => (e.dados.dias[d] || {})[f.campo]))) }
}))

/** O ponto do gráfico pode cair num dia sem registro: abre o último dia com medida antes dele. */
export const diaParaAbrir = (e, dia) => e.dias.filter(d => d <= dia).pop() || null
