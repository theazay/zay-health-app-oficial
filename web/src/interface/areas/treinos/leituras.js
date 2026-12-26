// TREINOS, as leituras. Uma função só (`arrumar`) sabe como o servidor manda um treino: campo que falta não vem, percurso
// vazio é [] e o nome pode estar em inglês. O motor (motor/treinos.js) recebe sempre o treino ORIGINAL (`cru`); a tela, o arrumado.
// Regra da casa: número que não existe não aparece. Zero medido aparece.
import {
  FC_MAX, MEDIDAS_EVOLUCAO, ambienteDe, asHoras, cargaDeTreino, chaveDe, colado, comSinal, contraAnteriores, dataCurta, derivaCardiaca, diaDe, diaLongo, diasDe, duracaoH, evolucaoDe,
  guardar, hora, juntar, maiuscula, metrosPorBatimento, mmss, numero, ok, plural, recordesDe, ritmoS, semanasDeTreino, somarDias, tempoPorZona,
  tiposComparaveis, ultimo, zonasDe,
} from '../../leituras/base.js'
import { avulsas } from '../../leituras/medidas.js'
import { curvasDe, rotaEmMetros } from './curvas.js'
import { nomeDoTreino } from './nomes.js'

const NATACAO = 46
const MINIMO = 8 * 60                                       // segundos: menos que isso é deslocamento, o motor não compara
const lista = v => (Array.isArray(v) ? v : [])
/** 754 → '12:34' · 4021 → '1:07:01' */
export const relogio = s => (s >= 3600 ? `${Math.floor(Math.round(s) / 3600)}:${mmss(Math.round(s) % 3600).padStart(5, '0')}` : mmss(s))

/* ------------------------------------------------ o treino, pronto para a tela */
export function arrumar(t) {
  const n = campo => (ok(t[campo]) ? t[campo] : null)
  return {
    cru: t, id: t.id, dia: diaDe(t.inicio), nome: nomeDoTreino(t), codigo: Number(t.tipoCodigo) || null,
    onde: { Indoor: 'dentro', Outdoor: 'fora' }[t.local] || '', ambiente: ambienteDe(t),
    comeco: hora(t.inicio), fim: t.fim ? hora(t.fim) : null, segundos: n('duracaoS'), pausa: n('pausadoS'),
    distancia: n('distancia'), unidade: t.distanciaUnid || 'km', kcal: n('energiaKcal'), kcalTotal: n('energiaTotalKcal'),
    fc: n('fcMedia'), fcMin: n('fcMin'), fcMax: n('fcMax'), esforco: n('esforco'), esforcoEstimado: n('esforcoEstimado'),
    passos: n('passos'), cadencia: n('cadencia'), velocidade: n('velocidadeKmh'), velocidadeMax: n('velocidadeMaxKmh'), mets: n('mets'),
    subida: n('subidaM'), descida: n('descidaM'), temperatura: n('tempC'), umidade: n('umidade'), bracadas: n('bracadas'), swolf: n('swolf'),
    queda1: n('queda1min'), queda2: n('queda2min'), parciais: lista(t.parciais), temPercurso: lista(t.rota).length > 1,
    // treino trazido do histórico do app Saúde: vem só o resumo
    doHistorico: String(t.id).startsWith('x:'),
  }
}
/** O número não se separa da unidade quando a linha quebra: '361 kcal' desce inteiro. */
const juntos = texto => texto.replaceAll(' ', '\u00a0')
const distanciaTxt = (x, casas) => `${numero(x.distancia, casas)} ${x.unidade}`
/** '40 min · 6,5 km · 152 bpm · 407 kcal', só com o que existe. */
export const linhaDoTreino = x => [
  x.segundos !== null && duracaoH(x.segundos / 3600),
  x.distancia !== null && distanciaTxt(x, 1),
  x.fc !== null && `${numero(x.fc)} bpm`,
  x.kcal !== null && `${numero(x.kcal)} kcal`,
].filter(Boolean).map(juntos).join(' · ')

/** Todos os treinos, do mais novo para o mais antigo. */
export const todos = e => guardar(e, 'tr-todos', () => lista(e.dados && e.dados.treinos)
  .filter(t => t.inicio).sort((a, b) => (a.inicio < b.inicio ? 1 : -1)).map(arrumar))

/** Até que dia os treinos contam. O "hoje" do app é o último dia com HRV ou FC em repouso; um treino feito depois dele já
 *  chegou e não pode sumir da lista nem da carga. Num dia passado, vale o próprio dia. */
export function ateQuando(e) {
  if (!ultimo(e)) return e.dia
  const novo = todos(e).find(x => x.dia <= e.real)
  return novo && novo.dia > e.dia ? novo.dia : e.dia
}

/** As cinco zonas de FC no dia. O nascimento muda a conta: entra na memória dela. */
const zonasNoDia = (e, dia) => guardar(e, `tr-zonas-${dia}`, () => zonasDe(e.dados, dia, e.perfil.nascimento), e.perfil.nascimento)
/** O dia das zonas "de agora", para o que se põe no relógio: o último com dado. O "hoje" do app é o último dia com HRV ou FC em
 *  repouso; um treino que chegou depois dele já conta. Não depende do dia que se olha. */
export function diaDasZonas(e) {
  const novo = todos(e).find(x => x.dia <= e.real)
  return novo && novo.dia > e.hoje ? novo.dia : e.hoje
}

/* ------------------------------------------------ a semana */
/** Os últimos `n` dias, contados de verdade (não a semana do calendário) → { treinos, minutos }. */
export function ultimosDiasDeTreino(e, n) {
  const ate = ultimo(e) ? e.real : e.dia                    // no presente a conta é até hoje, mesmo que o último treino seja mais velho
  const ts = todos(e).filter(x => x.dia > somarDias(ate, -n) && x.dia <= ate)
  return { treinos: ts.length, minutos: ts.reduce((s, x) => s + (x.segundos || 0), 0) / 60 }
}
export function carga(e) {
  const ate = ateQuando(e)
  return guardar(e, `tr-carga-${ate}`, () => cargaDeTreino(e.dados, ate, zonasNoDia(e, ate)), e.perfil.nascimento)
}
/** Doze semanas, de segunda a domingo → [{ de, ate, sessoes, min, km, carga }]. A última é a que está em curso. */
export function semanas(e) {
  const ate = ateQuando(e)
  return guardar(e, `tr-semanas-${ate}`, () => semanasDeTreino(e.dados, ate, 12, zonasNoDia(e, ate)), e.perfil.nascimento)
}
/** Há quantos dias foi o último treino (null: nunca houve). */
export function diasSemTreino(e) {
  const x = todos(e).find(t => t.dia <= e.real)
  return x ? diasDe(x.dia, ultimo(e) ? e.real : e.dia) : null
}

/* ------------------------------------------------ evolução: só entre treinos iguais (mesmo tipo e mesmo ambiente) */
const codigoDa = chave => Number(chave.split('|')[0]) || null
/** O ritmo de um tipo se escreve de um jeito só, em todo lugar: por quilômetro; na água, por 100 m. `s`: segundos por quilômetro. */
const tempoDoRitmo = (s, codigo) => mmss(codigo === NATACAO ? s / 10 : s)
const ritmoTxt = (s, codigo) => `${tempoDoRitmo(s, codigo)} ${codigo === NATACAO ? '/100\u00a0m' : '/km'}`
const ESCREVER = {
  eficiencia: v => `${numero(v, 2)} m`, duracao: v => `${numero(v)} min`, distancia: v => `${numero(v, 2)} km`, ritmo: ritmoTxt,
  fc: v => `${numero(v)} bpm`, queda: v => `${numero(v)} bpm`, esforco: v => `${numero(v, 1)} de 10`,
}
/** No eixo de pé o número vai sem a unidade; o que não está aqui vai inteiro, sem casas. */
const NO_EIXO = { eficiencia: v => numero(v, 2), distancia: v => numero(v, 1), ritmo: tempoDoRitmo }
const CURTO = { eficiencia: 'Fôlego', duracao: 'Duração', distancia: 'Distância', ritmo: 'Ritmo', fc: 'FC média', queda: 'Recuperação', esforco: 'Esforço' }
const mudanca = m => (!m.mudou ? 'igual' : m.abs ? comSinal(m.dif, m.id === 'esforco' ? 1 : 0) : `${comSinal(m.dif * 100)}%`)
/** Uma linha da tabela "antes e agora". */
const linhas = (medidas, codigo) => medidas.filter(m => m.dif !== null).map(m => ({
  id: m.id, nome: m.nome, antes: colado(ESCREVER[m.id](m.antes, codigo)), agora: colado(ESCREVER[m.id](m.agora, codigo)), mudanca: mudanca(m), sinal: m.sinal || 0,
}))

/** Os treinos que o motor compara, até o dia que se olha. */
const comparaveis = (e, ate) => todos(e).filter(x => x.dia <= ate && x.segundos >= MINIMO)
/** 'Corrida', ou 'Corrida dentro' e 'Corrida fora' quando a lista tem as duas. */
function darNomes(ts) {
  const repetido = nome => ts.filter(t => t.nome === nome).length > 1
  return ts.map(({ chave, n, nome, onde, ambiente }) => ({
    chave, n, onde, ambiente, tipo: nome, nome: onde === 'dentro' || (onde && repetido(nome)) ? `${nome} ${onde}` : nome,
  }))
}
/** Os tipos de treino do último ano, cada um com o ambiente quando ele distingue → [{ chave, nome, onde, ambiente, n }]. */
export function tipos(e) {
  const ate = ateQuando(e)
  return guardar(e, `tr-tipos-${ate}`, () => {
    // o motor conta só o último ano; a fase, na mesma tela, pode vir de antes: aqui contam todos, para um número não desmentir o outro
    const quantos = chave => comparaveis(e, ate).filter(x => chaveDe(x.cru) === chave).length
    return darNomes(tiposComparaveis(e.dados, ate).map(x => ({ chave: x.chave, n: quantos(x.chave), ...arrumar(x.exemplo) })))
  })
}
/** Um recorde não vence: além dos tipos do último ano, na mesma ordem, os que a pessoa largou antes disso, do mais novo ao mais velho. */
export function tiposDeRecorde(e) {
  const ate = ateQuando(e)
  return guardar(e, `tr-tipos-rec-${ate}`, () => {
    const porChave = new Map(tipos(e).map(t => [t.chave, { ...t, nome: t.tipo }]))
    for (const x of comparaveis(e, ate)) { const chave = chaveDe(x.cru); if (!porChave.has(chave)) porChave.set(chave, { ...x, chave }) }
    return darNomes([...porChave.values()])
  })
}

export const VEREDITO = {
  evoluindo: ['Evoluindo', 'bom'], estavel: ['Estável', 'normal'], caindo: ['Caindo', 'ruim'], cedo: ['Cedo para dizer', 'normal'], parado: ['Parado', 'normal'],
}
const DIZ = {
  eficiencia: ['o coração rende mais por batida', 'o coração rende menos por batida'], duracao: ['os treinos ficaram mais longos', 'os treinos encurtaram'],
  queda: ['a recuperação ficou mais rápida', 'a recuperação ficou mais lenta'], esforco: ['o mesmo treino pesa menos', 'o mesmo treino pesa mais'],
}
/** A frase do veredito, feita só do que mudou de verdade. */
function fraseDaEvolucao(ev) {
  if (ev.estado === 'cedo') return `Com mais ${plural(ev.faltam, 'treino', 'treinos')} deste tipo já dá para comparar.`
  if (ev.estado === 'parado') return colado(`O último deste tipo foi há ${ev.parado} dias. Volte e a comparação recomeça.`)
  const dizer = (sinal, k) => juntar(ev.medidas.filter(m => m.sinal === sinal && DIZ[m.id]).map(m => DIZ[m.id][k]))
  const bom = dizer(1, 0)
  const ruim = dizer(-1, 1)
  if (!bom && !ruim) return 'Nada mudou além do que já varia de um treino para outro.'
  // um sinal só, e o conjunto é estável: diz também o resto, senão “Estável” parece desmentir a frase
  const resto = ev.estado === 'estavel' && !(bom && ruim) ? 'o resto não mudou' : ''
  return `${maiuscula([bom, ruim, resto].filter(Boolean).join(', mas '))}.`
}
/** Quem voltou de uma pausa tem outra pergunta: já voltei ao que era? */
function fraseDaVolta(e, retorno) {
  const folego = retorno && retorno.medidas.find(m => m.id === 'eficiencia')
  if (!folego || folego.sinal === null) return ''
  if (folego.sinal >= 0) return 'O fôlego já voltou ao de antes da pausa.'
  return `O fôlego ainda está ${numero(-folego.dif * 100)}% abaixo do de ${dataCurta(retorno.ate, e.real)}, antes da pausa.`
}
const sobreDe = (m, codigo) => (m.id === 'ritmo' && codigo === NATACAO ? 'tempo por 100 metros' : m.sobre)
/** Um ponto por treino da fase, em cada medida que tem pelo menos dois. */
const seriesDe = (sessoes, codigo) => MEDIDAS_EVOLUCAO.map(m => ({
  id: m.id, nome: CURTO[m.id], fmt: v => ESCREVER[m.id](v, codigo), eixo: v => (NO_EIXO[m.id] ? NO_EIXO[m.id](v, codigo) : numero(v)),
  sobre: `${maiuscula(sobreDe(m, codigo))}.${m.sentido < 0 ? ' Quanto menor, melhor.' : ''}`,
  pts: sessoes.map(t => ({ dia: diaDe(t.inicio), id: t.id, v: m.ler(t) ?? null })),
})).filter(s => s.pts.filter(p => ok(p.v)).length >= 2)

export function evolucao(e, chave) {
  const ate = ateQuando(e)
  return guardar(e, `tr-evolucao-${chave}-${ate}`, () => {
    const ev = evolucaoDe(e.dados, ate, chave)
    const codigo = codigoDa(chave)
    const [nome, tom] = VEREDITO[ev.estado]
    const comparar = []
    if (ev.medidas.length) {
      comparar.push({ id: 'fase', nome: 'Começo da fase', antes: `${ev.k} primeiros`, agora: `${ev.k} últimos`, medidas: linhas(ev.medidas, codigo) })
    }
    if (ev.retorno) {
      comparar.push({ id: 'pausa', nome: 'Antes da pausa', antes: `Até ${dataCurta(ev.retorno.ate, e.real)}`, agora: 'Agora', medidas: linhas(ev.retorno.medidas, codigo) })
    }
    return {
      estado: ev.estado, nome, tom, parado: ev.parado, faltam: ev.faltam, frase: fraseDaEvolucao(ev), volta: fraseDaVolta(e, ev.retorno),
      desde: ev.inicioFase || null, n: ev.sessoes.length, comparar, series: seriesDe(ev.sessoes, codigo),
    }
  }, e.real)
}

const RECORDE = {
  min: v => duracaoH(v / 60), km: v => `${numero(v, 2)} km`, ritmo: ritmoTxt,
  efic: v => `${numero(v, 2)} m por batimento`, kcal: v => `${numero(v)} kcal`, bpm: v => `${numero(v)} bpm`,
}
export function recordes(e, chave) {
  const ate = ateQuando(e)
  const escrever = r => ({ id: r.id, nome: r.nome, dia: r.dia, valor: colado(RECORDE[r.fmt](r.valor, codigoDa(chave))) })
  return guardar(e, `tr-recordes-${chave}-${ate}`, () => recordesDe(e.dados, ate, chave).map(escrever))
}
/** VO₂ máx e peso: as medidas soltas até o dia que se olha. No dia mais novo entra o que chegou depois dele (o peso anotado hoje). */
export const soltas = (e, id) => avulsas(e, id).filter(p => p.dia <= (ultimo(e) ? e.real : e.dia))

/* ------------------------------------------------ um treino aberto */
const deriva = v => (v > 8 ? 'cansou na 2ª metade' : v > 4 ? 'cansou um pouco' : 'fôlego constante')
/** Os números do treino, na ordem de ler → [{ nome, v, nota }]. Só entra o que o relógio mandou. */
function numerosDe(x) {
  const efic = metrosPorBatimento(x.cru)
  const ritmo = ritmoS(x.cru)
  const der = derivaCardiaca(x.cru)
  const um = (nome, existe, v, nota) => (existe ? { nome, v: v(), nota: nota || null } : null)
  const tem = v => v !== null
  const esforco = x.esforco ?? x.esforcoEstimado
  return [
    um('Duração', tem(x.segundos), () => relogio(x.segundos), x.pausa > 30 && `mais ${relogio(x.pausa)} em pausa`),
    um('Distância', tem(x.distancia), () => distanciaTxt(x, 2), tem(x.passos) && plural(x.passos, 'passo', 'passos')),
    um('Passos', !tem(x.distancia) && tem(x.passos), () => numero(x.passos)),
    um('Ritmo médio', ritmo, () => ritmoTxt(ritmo, x.codigo)),
    um('Velocidade', tem(x.velocidade), () => `${numero(x.velocidade, 1)} km/h`, tem(x.velocidadeMax) && `máx. ${numero(x.velocidadeMax, 1)}`),
    um('Energia ativa', tem(x.kcal), () => `${numero(x.kcal)} kcal`, tem(x.kcalTotal) && `total ${numero(x.kcalTotal)} kcal`),
    um('FC média', tem(x.fc), () => `${numero(x.fc)} bpm`, tem(x.fcMin) && tem(x.fcMax) && `de ${numero(x.fcMin)} a ${numero(x.fcMax)}`),
    um('Esforço', tem(esforco), () => `${numero(esforco)} de 10`, tem(x.esforco) ? 'a sua nota' : 'estimado pelo relógio'),
    um('Cadência', tem(x.cadencia), () => `${numero(x.cadencia)} ppm`, 'passos por minuto'),
    um('Fôlego', ok(efic), () => `${numero(efic, 2)} m`, 'por batimento'),
    um('Deriva da FC', ok(der), () => `${comSinal(der, 1)}%`, deriva(der)),
    um('Intensidade', tem(x.mets), () => `${numero(x.mets, 1)} MET`),
    um('Subida', tem(x.subida), () => `${numero(x.subida)} m`, tem(x.descida) && `descida ${numero(x.descida)} m`),
    um('Braçadas', tem(x.bracadas), () => numero(x.bracadas), tem(x.swolf) && `SWOLF ${numero(x.swolf)}`),
    um('Clima', tem(x.temperatura), () => `${numero(x.temperatura)} °C`, tem(x.umidade) && `umidade ${numero(x.umidade)}%`),
  ].filter(Boolean)
}
/** A curva cuja média já está nos números não a repete embaixo do gráfico. */
const jaDita = { fc: 'fc', vel: 'velocidade', cad: 'cadencia' }

/** Da máxima para a leve → [{ n, nome, fracao, tempo, limites }], ou null sem curva de FC ou sem zonas. */
function zonasDoTreino(x, z) {
  const tz = tempoPorZona(x.cru, z)
  if (!tz) return null
  const limites = k => (k.de === null ? `até ${k.ate - 1}` : k.ate === null ? `${k.de} ou mais` : `${k.de} a ${k.ate - 1}`)
  return [...tz].reverse().map(k => ({ n: k.n, nome: k.nome, fracao: k.fracao, tempo: k.seg ? relogio(k.seg) : null, limites: limites(k) }))
}
/** De onde vem a FC máxima das zonas. Quando ela fica abaixo da fórmula, a frase diz a prova: os treinos em que a pessoa foi ao
 *  limite. `ano`: de que ano se fala ("no último ano"; num treino antigo, "no ano até o dia deste treino"). */
function fcMaximaEmTexto(z, ano) {
  const bpm = `FC máxima ${numero(z.fcMax)}`
  if (z.origem === 'idade') return `${bpm}, pela sua idade.`
  if (z.origem === 'vista') return `${bpm}, a maior vista em treino ${ano}.`
  const prova = `Pela idade seria ${numero(z.formula)}, mas você marcou esforço ${FC_MAX.limite} ou 10 em ${numero(z.noLimite)} treinos aeróbicos`
  return z.fcMax === z.vista
    ? `${bpm}, a maior vista em treino ${ano}. ${prova} e o coração não chegou lá.`
    : `${bpm}. ${prova} ${ano} e o coração não passou de ${numero(z.vista)}. O app baixa no máximo ${FC_MAX.folga} bpm.`
}
/** O que as zonas dizem de si: quem fez a conta e, com as zonas de AGORA (as de um treino antigo podem ser outras), o que pôr no relógio.
 *  `ate`: de quando são os dados de agora ("de hoje", "até 10 nov"). `ano`: o ano da FC máxima de `z`, que é contado até o dia
 *  do treino. O caminho é o da página de ajuda da Apple; no modo manual o relógio só pede as zonas 2, 3 e 4. */
export function zonasEmTexto(z, hoje, temNascimento, ate = 'de hoje', ano = 'no último ano') {
  if (!z) return null
  const faixa = k => `zona ${k.n} de ${k.de} a ${k.ate - 1}`
  const [z2, z3, z4] = hoje ? hoje.zonas.slice(1, 4) : []
  return {
    origem: `Zonas calculadas pelo app; as do relógio não entram. ${fcMaximaEmTexto(z, ano)} `
      + `Repouso ${numero(z.fcRepouso)}.${temNascimento ? '' : ' Com a data de nascimento em Sobre mim, as zonas ficam mais certas.'}`,
    relogio: hoje ? `Para o relógio usar as zonas do app: no iPhone, app Watch > Exercício > Zonas de Batimentos Cardíacos > Manual. Com os dados ${ate}: ${faixa(z2)}, ${faixa(z3)} e ${faixa(z4)}.` : null,
  }
}
/** Quilômetro a quilômetro. O mais rápido só se escolhe entre quilômetros inteiros, e com dois ou mais. */
export function quilometros(parciais) {
  const ritmos = parciais.map(p => p.ritmoS).filter(ok)
  const inteiros = parciais.filter(p => !p.parcial && ok(p.ritmoS))
  const melhor = inteiros.length > 1 ? inteiros.reduce((a, b) => (b.ritmoS < a.ritmoS ? b : a)) : null
  const [rapido, lento] = [Math.min(...ritmos), Math.max(...ritmos)]
  return parciais.map(p => ({
    n: p.n, rotulo: p.parcial ? `${numero(p.km, 2)} km` : `km ${p.n}`, melhor: p === melhor,
    // a barra maior é a do quilômetro mais rápido
    barra: ok(p.ritmoS) ? 40 + 60 * (lento === rapido ? 1 : (lento - p.ritmoS) / (lento - rapido)) : 0,
    ritmo: ok(p.ritmoS) ? mmss(p.ritmoS) : null, tempo: p.parcial && ok(p.seg) ? relogio(p.seg) : null,
    fc: ok(p.fcMed) ? `${numero(p.fcMed)} bpm` : null, kcal: ok(p.kcal) ? `${numero(p.kcal)} kcal` : null,
  }))
}
function recuperacaoDe(x) {
  if (x.queda1 === null && x.queda2 === null) return null
  const um = (nome, v) => (v === null ? null : { nome, v: `${comSinal(-v)} bpm` })
  return {
    medidas: [um('em 1 min', x.queda1), um('em 2 min', x.queda2)].filter(Boolean),
    nota: x.queda1 !== null && x.queda1 < 12
      ? 'Queda pequena. Se você seguiu andando depois de encerrar, ela não vale: a medida pede 1 minuto sem andar.'
      : 'Quanto mais a FC cai logo depois do treino, melhor o condicionamento.',
  }
}
function quando(x) {
  const horas = x.fim ? `${x.comeco} ${asHoras(x.fim)}` : x.comeco
  return `${maiuscula(diaLongo(x.dia))} ${x.dia.slice(0, 4)}, ${horas}`
}
/** O treino inteiro, com os vizinhos no tempo; null se ele não existe mais. As zonas são as do dia DO TREINO. */
export function treino(e, id) {
  const ts = todos(e)
  const i = ts.findIndex(t => t.id === id)
  if (i < 0) return null
  const ate = diaDasZonas(e)
  return guardar(e, `tr-treino-${id}`, () => {
    const x = ts[i]
    const z = zonasNoDia(e, x.dia)
    const contra = contraAnteriores(e.dados, x.cru)
    return {
      ...x, quando: quando(x), numeros: numerosDe(x), zonasFc: z, zonas: zonasDoTreino(x, z), quilometros: quilometros(x.parciais), recuperacao: recuperacaoDe(x),
      zonasTxt: zonasEmTexto(z, zonasNoDia(e, ate), !!e.perfil.nascimento, ate === e.real ? 'de hoje' : `até ${dataCurta(ate, e.real)}`,
        x.dia === ate && diasDe(ate, e.real) <= 7 ? 'no último ano' : 'no ano até o dia deste treino'),
      curvas: curvasDe(x.cru).map(c => ({ ...c, media: x[jaDita[c.id]] === null || !jaDita[c.id] ? c.media : null })), percurso: rotaEmMetros(x.cru.rota),
      contra: contra && { n: contra.n, medidas: linhas(contra.medidas, x.codigo) }, anterior: ts[i + 1] ? ts[i + 1].id : null, proximo: ts[i - 1] ? ts[i - 1].id : null,
    }
  }, e.perfil.nascimento, ate, e.real)
}
