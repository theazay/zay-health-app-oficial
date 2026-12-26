// IDADE BIOLÓGICA, as contas de tela. A estimativa é do motor (motor/idade.js); aqui ela vira texto, com a margem sempre
// junto, e diz o que falta quando ainda não dá para estimar.
import {
  DE_FORA, FONTES, VO2, colado, comSinal, dataCurta, guardar, haQuanto, historicoDaIdade, idadeEm, juntar, maiuscula, mediana, numero, ok, plural,
  ultimaMedida, ultimo, ultimosDias,
} from '../../leituras/base.js'
import { agoraDe, baseDaIdade, idadeCrua, pesoEm } from '../../leituras/idade.js'
import { comUnidade, medidaDe } from '../../leituras/medidas.js'

const MINIMO = 5                                                // quantos fatores a conta pede
export const MESES = 3                                           // pontos para o mês a mês virar gráfico
const NEUTRO = 0.15                                             // abaixo disso o fator não puxa para lado nenhum


/** '3,1 anos', '1,0 ano' */
export const anos = v => { const t = numero(Math.abs(v), 1); return `${t} ${t === '1,0' ? 'ano' : 'anos'}` }
const frase = t => colado(`${maiuscula(t)}${/[.!?]$/.test(t) ? '' : '.'}`)

const fraca = f => f.forca < 1
const quanto = f => (f.forca === 0.5 ? 'pela metade' : `${numero(Math.round(f.forca * 100))}%`)

/** De onde saiu o valor do fator: a data da medida (e quanto ela ainda conta, se já é velha) ou quantos dias entraram.
 *  `agora`: a conta é a de hoje; num dia passado a medida "contava". */
function baseDe(f, ano, agora) {
  if (f.fixo) return 'Peso das metas, sem data: conta pela metade.'
  if (!f.medidoEm) return f.n ? colado(`${numero(f.n)} ${f.unN}.`) : ''
  const data = dataCurta(f.medidoEm, ano)
  // com mais de uma medida no mês o valor é a mediana delas, e não o da última data
  const base = f.medidas > 1 ? `Mediana de ${numero(f.medidas)} medidas em 30 dias, a última em ${data}` : `Medida de ${data}`
  return colado(fraca(f) ? `${base}: antiga, ${agora ? 'conta' : 'contava'} ${quanto(f)}.${f.validade ? ` Aos ${f.validade} dias sai da conta.` : ''}` : `${base}.`)
}
/**
 * O que fica à vista na linha fechada, só nas medidas raras (VO₂ máx e peso): de quando ela é e, se já está velha, quanto
 * ainda conta. `aviso` pede a cor de atenção: a medida envelheceu, e uma nova mudaria a conta.
 * Com mais de uma medida no mês o valor é a mediana delas: a linha diz isso, para o número não parecer o da última data.
 * `agora`: a tela fala de hoje. Num dia passado o tempo se conta até ele ("14 dias antes"), para não se ler como se fosse de hoje.
 */
function quandoDe(f, ano, agora, dia) {
  if (f.fixo) return { quandoTxt: 'peso das metas, sem data', aviso: true }
  if (!f.medidoEm) return { quandoTxt: '', aviso: false }
  const velha = fraca(f) || !!f.avisar
  const tempo = !velha ? `em ${dataCurta(f.medidoEm, ano)}` : agora ? colado(`há ${plural(f.ha, 'dia', 'dias')}`) : haQuanto(f.medidoEm, dia)
  const oque = f.medidas > 1 ? `mediana de ${numero(f.medidas)} medidas, a última ${tempo}` : `medido ${tempo}`
  return { quandoTxt: fraca(f) ? `${oque}, ${agora ? 'conta' : 'contava'} ${numero(Math.round(f.forca * 100))}%` : oque, aviso: velha }
}
/** O VO₂ máx está velho aqui, mas pode haver um mais novo no iPhone que não chegou: o que fazer. Só vale para hoje.
 *  O caminho dito é o que traz medida de qualquer idade e não mexe em chave nenhuma. A automação de reforço não entra na frase:
 *  ela só busca 7 dias e só se cria ligando um iPhone de novo, e quem desvincula o aparelho antigo para isso para as outras. */
const NAO_CHEGOU = 'Se o app Saúde mostra medida mais nova, ela não chegou aqui: “Trazer o histórico”, em Ajustes > iPhone, traz as que faltam.'
function fator(f, ano, agora, dia) {
  const [fonteTxt, fonteUrl] = FONTES[f.fonte]
  const [refFonteTxt, refFonteUrl] = FONTES[f.fonteRef] || []
  return {
    chegouTxt: agora && f.id === 'vo2max' && (fraca(f) || f.avisar) ? NAO_CHEGOU : '',
    // a medida que já conta pouco não leva a dica de que "está entre os que mais pesam"
    ...f, fonteTxt, fonteUrl, refFonteTxt, refFonteUrl, baseTxt: baseDe(f, ano, agora), dicaTxt: frase(fraca(f) && f.dicaFraca ? f.dicaFraca : f.dica), ...quandoDe(f, ano, agora, dia),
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
 * `agora`: a conta é a de hoje; num dia passado, os tempos se contam até ele.
 */
export function idadeBio(e, dia = e.dia) {
  const agora = ultimo(e) && dia === e.dia
  const ate = agoraDe(e, dia)                                    // até quando se conta a idade do VO₂ máx e do peso
  return guardar(e, `idade${dia}`, () => {
    const r = idadeCrua(e, dia)
    if (r.estado === 'sem-perfil') {
      const falta = faltaNoPerfil(e.perfil)
      const idade = idadeEm(e.perfil.nascimento, ate)
      return { estado: !falta.length && idade !== null ? 'menor' : 'sem-perfil', falta: falta.length ? falta : ['o nascimento'] }
    }
    const faltam = r.faltam.map(faltando(e, ate))
    if (r.estado === 'sem-dados') return { estado: 'sem-dados', medidos: r.fatores.map(f => f.nome), faltam, minimo: MINIMO }
    const margem = Math.max(1, Math.round(r.margem))
    const dentro = Math.abs(r.dif) < margem
    const fatores = r.fatores.map(f => fator(f, e.real, agora, ate))
    const vo2 = fatores.find(f => f.id === 'vo2max')
    return {
      estado: 'pronto', bio: r.bio, idade: r.idade, dif: r.dif, margem, dentro, fatores, faltam, agora,
      parcial: r.parcial, vo2Txt: vo2 ? vo2.quandoTxt : agora ? `sem medida em ${VO2.fim} dias` : `sem medida nos ${VO2.fim} dias até este`,
      tom: dentro ? 'normal' : r.dif < 0 ? 'bom' : 'ruim',
      ganhar: fatores.filter(f => f.anos > 0.3).slice(0, 3),
      bioTxt: numero(r.bio), idadeTxt: numero(r.idade, 1), margemTxt: plural(margem, 'ano', 'anos'),
    }
  }, e.perfil, e.diario.metas.pesoKg, agora, e.real, e.hoje)
}

/**
 * A estimativa de 30 em 30 dias, no último ano: [{ dia, ate, bio, idade, n, parcial, vo2Pct }]. `ate`: o dia de que o último
 * ponto fala, quando os dados param antes dele. `parcial`: aquele ponto saiu sem
 * VO₂ máx. `vo2Pct`: quanto o VO₂ máx contava ali, quando já era antigo (null: contava inteiro ou não entrou).
 */
export const historico = (e, dia = e.dia) => guardar(e, `idadeh${baseDaIdade(e, dia)}-${agoraDe(e, dia)}`,
  () => historicoDaIdade(e.dados, e.noites, baseDaIdade(e, dia), e.perfil, d => pesoEm(e, d), 12, agoraDe(e, dia)).map(p => {
    const vo2 = p.fatores.find(f => f.id === 'vo2max')
    return { dia: p.dia, ate: p.ate, bio: p.bio, idade: p.idade, n: p.fatores.length, parcial: p.parcial, vo2Pct: vo2 && vo2.forca < 1 ? Math.round(vo2.forca * 100) : null }
  }),
  e.perfil, e.diario.metas.pesoKg)

/** O que o relógio mede e não entra na soma, com o valor típico de 28 dias e o porquê. */
export const deFora = (e, dia = e.dia) => guardar(e, `idadef${baseDaIdade(e, dia)}`, () => DE_FORA.map(f => {
  const m = medidaDe(f.campo)
  return { id: f.campo, nome: m.nome, porque: frase(f.porque), valorTxt: comUnidade(m, mediana(ultimosDias(baseDaIdade(e, dia), 28).map(d => (e.dados.dias[d] || {})[f.campo]))) }
}))

/** O ponto do gráfico pode cair num dia sem registro: abre o último dia com medida antes dele. */
export const diaParaAbrir = (e, dia) => e.dias.filter(d => d <= dia).pop() || null
