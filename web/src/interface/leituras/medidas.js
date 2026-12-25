// AS MEDIDAS: cada número que o relógio manda, com nome, unidade, o que é melhor (1 sobe, -1 desce, 0 não se sabe) e o
// menor desvio que conta como mudança (`piso`). A gramática é uma só: o valor do dia contra o SEU normal dos dias anteriores.
import {
  afastamento, comSinal, dataCurta, difEscrita, difHoras, duracaoH, guardar, linhaDeBase, minutoDoDia, numero, ok, plural, prontidaoCrua, relNoite,
  relogioDe, ultimosDias, valoresAntes, vivo,
} from './base.js'

const doDia = campo => (e, d) => (e.dados.dias[d] || {})[campo]
/** Noite só "na cama" (iPhone sem relógio) não mede sono: fica fora de toda conta de sono. */
const daNoite = f => (e, d) => { const n = e.noites[d]; return n && !n.soNaCama ? f(n) : undefined }
/** Diferença entre duas porcentagens se diz em pontos: 95% contra 96% é 1 ponto. */
const pontos = (v, casas = 0) => `${comSinal(v, casas)} ${Math.abs(v) < 2 ? 'ponto' : 'pontos'}`
/** `conta`: quanto um valor passa do outro, sempre entre os dois números como a tela os escreve (72 contra 65 é 7, e não 8);
 *  `difFmt`: como essa diferença se diz. Quem mostra as duas coisas tira a diferença daqui, para nenhuma tela discordar de outra.
 *  `passo`: a menor diferença que se escreve, na unidade do dado (1 ms, 0,01 °C, 1 minuto de sono). */
const M = (id, nome, grupo, un, casas, melhor, piso, extra = {}) => ({
  id, nome, grupo, un, casas, melhor, piso, passo: 10 ** -casas, ler: doDia(id), conta: (v, ref) => difEscrita(v, ref, casas),
  difFmt: v => (un === '%' ? pontos(v, casas) : `${comSinal(v, casas)}${un ? ` ${un}` : ''}`), ...extra,
})
const DURACAO = { fmt: duracaoH, passo: 1 / 60, conta: difHoras, difFmt: v => `${v > 0 ? '+' : '−'}${duracaoH(Math.abs(v))}` }
/** Em minutos. A hora de dormir e a de acordar não ficam acima nem abaixo do normal: ficam mais tarde ou mais cedo. */
const HORARIO = { horario: true, fmt: relogioDe, conta: (v, ref) => Math.round(v) - Math.round(ref), difFmt: v => `${duracaoH(Math.abs(v) / 60)} mais ${v > 0 ? 'tarde' : 'cedo'}` }
/** Guardada como fração, lida em porcentagem. */
const PARTE = { fmt: v => `${numero(v * 100)}%`, passo: 0.01, conta: (v, ref) => difEscrita(v * 100, ref * 100), difFmt: v => pontos(v) }
/** Medida que não chega todo dia: o normal olha 56 dias e se contenta com 5 medidas. */
const ESPARSA = { janela: 56, minimo: 5 }
/** O dia ainda pode crescer: antes de acabar, estar abaixo não quer dizer nada. */
const PARCIAL = { parcial: true }
/** Tirada de vez em quando (balança, teste do relógio): vale a última, com a data dela; não tem "normal". */
const AVULSA = { avulsa: true }
/** Não entra na conta de "O que mudou em mim?". */
const QUIETA = { quieta: true }
/** Nestas quatro a nota do dia já diz "fora do normal" a partir de 3/4 de desvio (motor/prontidao.js). O corte é o mesmo em toda
 *  tela, e a faixa desenhada também: a medida tem uma leitura só, e não uma na capa e outra na conta. */
const DA_NOTA = { corte: 0.75 }
/** Sair do normal tira pontos da nota para qualquer lado: abaixo também não é bom sinal. */
const DOIS_LADOS = { doisLados: true }
/** Abaixo disso a noite é curta, seja qual for o costume da pessoa: é o que a nota do dia faz. */
export const HORAS_CURTAS = 6

export const MEDIDAS = [
  M('nota', 'Nota do dia', 'Prontidão', '', 0, 1, 5, { ler: (e, d) => prontidaoCrua(e, d).nota, ...QUIETA }),
  M('vfc', 'HRV', 'Coração', 'ms', 0, 1, 3, { ...DA_NOTA, sobre: 'variação entre uma batida e outra' }),
  M('fcRepouso', 'FC em repouso', 'Coração', 'bpm', 0, -1, 1.5, DA_NOTA),
  M('fcCaminhada', 'FC caminhando', 'Coração', 'bpm', 0, -1, 2),
  M('fcMin', 'FC mínima', 'Coração', 'bpm', 0, 0, 2),
  M('fcMed', 'FC média', 'Coração', 'bpm', 0, 0, 2),
  M('fcMax', 'FC máxima', 'Coração', 'bpm', 0, 0, 6),
  M('dormidoH', 'Tempo dormido', 'Sono', 'h', 2, 1, 0.4, { ...DA_NOTA, curta: HORAS_CURTAS, ler: daNoite(n => n.dormidoH), ...DURACAO }),
  M('reparadorH', 'Profundo + REM', 'Sono', 'h', 2, 1, 0.2, { ...DA_NOTA, ler: daNoite(n => (n.semEstagioH > 0 && !(n.profundoH + n.remH) ? undefined : n.profundoH + n.remH)), ...DURACAO }),
  M('profundoH', 'Sono profundo', 'Sono', 'h', 2, 1, 0.12, { ler: daNoite(n => (n.semEstagioH > 0 && !(n.profundoH + n.remH) ? undefined : n.profundoH)), ...DURACAO, guia: 'reparadorH' }),
  M('remH', 'Sono REM', 'Sono', 'h', 2, 1, 0.15, { ler: daNoite(n => (n.semEstagioH > 0 && !(n.profundoH + n.remH) ? undefined : n.remH)), ...DURACAO, guia: 'reparadorH' }),
  M('eficiencia', 'Eficiência', 'Sono', '%', 0, 1, 0.015, { ler: daNoite(n => n.eficiencia), ...PARTE }),
  M('despertares', 'Despertares', 'Sono', '', 0, -1, 1, { ler: daNoite(n => n.despertares) }),
  M('deitou', 'Hora de dormir', 'Sono', '', 0, 0, 15, { ler: daNoite(n => relNoite(n.inicio)), ...HORARIO }),
  M('acordou', 'Hora de acordar', 'Sono', '', 0, 0, 15, { ler: daNoite(n => { const m = minutoDoDia(n.fim); return m === null ? undefined : m }), ...HORARIO }),
  M('respiracao', 'Respiração dormindo', 'Corpo à noite', 'rpm', 1, -1, 0.4, DOIS_LADOS),
  M('tempPulso', 'Temperatura do pulso', 'Corpo à noite', '°C', 2, -1, 0.15, DOIS_LADOS),
  M('spo2', 'Oxigênio no sangue', 'Corpo à noite', '%', 0, 1, 0.8),
  M('disturbiosResp', 'Distúrbios respiratórios', 'Corpo à noite', '/h', 1, -1, 0.8),
  M('passos', 'Passos', 'Movimento', '', 0, 1, 900, PARCIAL),
  M('distanciaKm', 'Distância', 'Movimento', 'km', 1, 1, 0.6, PARCIAL),
  M('energiaAtiva', 'Energia ativa', 'Movimento', 'kcal', 0, 1, 40, PARCIAL),
  M('energiaBasal', 'Energia em repouso', 'Movimento', 'kcal', 0, 0, 40, { ...PARCIAL, ...QUIETA }),
  M('exercicioMin', 'Exercício', 'Movimento', 'min', 0, 1, 8, PARCIAL),
  M('emPeHoras', 'Horas em pé', 'Movimento', 'h', 0, 1, 1, PARCIAL),
  M('emPeMin', 'Tempo em pé', 'Movimento', 'min', 0, 1, 12, PARCIAL),
  M('andares', 'Andares', 'Movimento', '', 0, 1, 2, { ...PARCIAL, ...ESPARSA }),
  M('luzDiaMin', 'Luz do dia', 'Movimento', 'min', 0, 1, 10, { ...PARCIAL, ...ESPARSA }),
  M('esforco', 'Esforço do dia', 'Movimento', 'MET', 1, 0, 0.2, PARCIAL),
  M('velocidadeCaminhada', 'Velocidade caminhando', 'Marcha', 'km/h', 1, 1, 0.15, ESPARSA),
  M('passadaCm', 'Comprimento do passo', 'Marcha', 'cm', 0, 0, 1, ESPARSA),
  M('apoioDuplo', 'Apoio duplo', 'Marcha', '%', 1, -1, 0.5, ESPARSA),
  M('assimetria', 'Assimetria do passo', 'Marcha', '%', 1, -1, 0.8, ESPARSA),
  M('estabilidade', 'Estabilidade ao caminhar', 'Marcha', '%', 0, 0, 2, { ...ESPARSA, ...QUIETA }),
  M('caminhada6min', 'Caminhada de 6 min', 'Marcha', 'm', 0, 0, 15, { ...ESPARSA, ...QUIETA }),
  M('escadaSubindo', 'Subindo escada', 'Marcha', 'm/s', 2, 0, 0.03, { ...ESPARSA, ...QUIETA }),
  M('escadaDescendo', 'Descendo escada', 'Marcha', 'm/s', 2, 0, 0.03, { ...ESPARSA, ...QUIETA }),
  M('ruido', 'Ruído em volta', 'Ambiente', 'dB', 0, -1, 3),
  M('fones', 'Volume nos fones', 'Ambiente', 'dB', 0, -1, 3, ESPARSA),
  M('velocidadeCorrida', 'Velocidade correndo', 'Corrida', 'km/h', 1, 0, 0.3, { ...ESPARSA, ...QUIETA }),
  M('potenciaCorrida', 'Potência correndo', 'Corrida', 'W', 0, 0, 8, { ...ESPARSA, ...QUIETA }),
  M('passadaCorrida', 'Passada correndo', 'Corrida', 'm', 2, 0, 0.04, { ...ESPARSA, ...QUIETA }),
  M('contatoSolo', 'Contato com o solo', 'Corrida', 'ms', 0, 0, 6, { ...ESPARSA, ...QUIETA }),
  M('oscilacaoVertical', 'Oscilação vertical', 'Corrida', 'cm', 1, 0, 0.3, { ...ESPARSA, ...QUIETA }),
  M('vo2max', 'VO₂ máx', 'Condicionamento', 'ml/kg·min', 1, 1, 0.5, AVULSA),
  M('pesoKg', 'Peso', 'Condicionamento', 'kg', 1, 0, 0.4, AVULSA),
  M('gorduraPct', 'Gordura corporal', 'Condicionamento', '%', 1, 0, 0.5, { ...AVULSA, ...QUIETA }),
  M('massaMagraKg', 'Massa magra', 'Condicionamento', 'kg', 1, 0, 0.4, { ...AVULSA, ...QUIETA }),
]
export const GRUPOS = [...new Set(MEDIDAS.map(m => m.grupo))]
const porId = Object.fromEntries(MEDIDAS.map(m => [m.id, m]))
export const medidaDe = id => porId[id]

export const formatar = (m, v) => (!ok(v) ? '—' : m.fmt ? m.fmt(v) : numero(v, m.casas))
export const comUnidade = (m, v) => (!ok(v) ? '—' : `${formatar(m, v)}${m.un && !m.fmt ? `${m.un === '%' ? '' : ' '}${m.un}` : ''}`)

/** Todas as medidas de uma avulsa, em ordem: [{ dia, v }]. O peso vem com o registrado à mão por cima. */
export function avulsas(e, id) {
  return guardar(e, `av${id}`, () => {
    if (id === 'pesoKg' && e.dados.pesos) return e.dados.pesos.filter(p => ok(p.kg)).map(p => ({ dia: p.dia, v: p.kg }))
    return Object.keys(e.dados.dias).sort().filter(d => ok(e.dados.dias[d][id])).map(d => ({ dia: d, v: e.dados.dias[d][id] }))
  })
}

/**
 * A medida num dia, contra o seu normal → { id, m, valor, base, z, dif, lado, tom, leitura, quanto, normalTxt, faltam, medidoEm }
 * dif:  a conta dos dois números escritos (`conta`, lá em cima), e `quanto` é ela em palavras. Fora do normal por menos do que se escreve: "um pouco acima".
 * lado: 'dentro' | 'acima' | 'abaixo' | 'parcial' (o dia ainda não acabou) | 'avulsa' | 'sem' (sem medida, ou ainda sem normal)
 * tom:  'bom' | 'ruim' | 'normal' | 'sem' (sem medida). Sem normal formado NUNCA é bom nem ruim: `lado` diz 'sem'.
 * `base.desvio` já vem no corte da medida: é a meia largura do "seu normal", e `z` passa de 1 exatamente onde ela acaba.
 * `desvios` é o afastamento cru, sem o corte.
 * `regra`: { janela, minimo } do normal, para quem não usa o da própria medida ("O que falta hoje?" olha 28 dias em tudo).
 */
export function medida(e, id, dia = e.dia, regra = null) {
  const agora = vivo({ ...e, dia })
  return guardar(e, `m${id}${dia}${regra ? `r${regra.janela}-${regra.minimo}` : ''}`, () => {
    const m = porId[id]
    if (m.avulsa) {
      const u = avulsas(e, id).filter(x => x.dia <= dia).pop()
      if (!u) return { m, id, valor: null, base: null, z: null, dif: null, lado: 'sem', tom: 'sem', leitura: 'sem medida' }
      return { m, id, valor: u.v, medidoEm: u.dia, base: null, z: null, dif: null, lado: 'avulsa', tom: 'normal', leitura: u.dia === dia ? 'medido neste dia' : `medido em ${dataCurta(u.dia, e.real)}` }
    }
    const lido = m.ler(e, dia)
    const valor = ok(lido) ? lido : null
    const op = { piso: m.piso, janela: m.janela || 28, minimo: m.minimo || 7, ...regra }
    const lerV = d => { const v = m.ler(e, d); return ok(v) ? { v } : undefined }
    const crua = linhaDeBase(lerV, 'v', dia, op)
    const corte = m.corte || 1
    const base = crua && { ...crua, desvio: crua.desvio * corte }
    const normalTxt = base ? formatar(m, base.mediana) : null
    const faltam = base ? 0 : op.minimo - valoresAntes(lerV, 'v', dia, op.janela).length
    if (valor === null) return { m, id, valor: null, base, normalTxt, faltam, z: null, dif: null, lado: 'sem', tom: 'sem', leitura: 'sem medida' }
    if (!base) return { m, id, valor, base: null, normalTxt, faltam, z: null, dif: null, lado: 'sem', tom: 'normal', leitura: `${faltam === 1 ? 'falta' : 'faltam'} ${plural(faltam, 'dia', 'dias')} para o seu normal` }
    const desvios = afastamento(valor, crua)
    const z = desvios / corte
    const dif = m.conta(valor, base.mediana)
    const parcial = !!m.parcial && agora && z < 0
    const lado = parcial ? 'parcial' : z > 1 ? 'acima' : z < -1 ? 'abaixo' : 'dentro'
    const curta = !!m.curta && valor < m.curta
    const tom = curta ? (lado === 'acima' ? 'normal' : 'ruim')
      : lado === 'dentro' || lado === 'parcial' || !m.melhor ? 'normal' : !m.doisLados && (z > 0) === (m.melhor > 0) ? 'bom' : 'ruim'
    const quanto = dif ? m.difFmt(dif) : lado === 'acima' || lado === 'abaixo' ? `um pouco ${lado}` : 'igual ao seu normal'
    const onde = parcial ? 'o dia ainda não acabou' : lado === 'dentro' ? 'no seu normal' : m.horario ? quanto : `${dif ? '' : 'um pouco '}${lado} do seu normal`
    const leitura = curta ? `menos de ${m.curta} horas, ${onde}` : onde
    return { m, id, valor, base, normalTxt, faltam: 0, desvios, z, dif, lado, tom, quanto, leitura }
  }, agora)
}
/** A série de `n` dias até `ate`: [{ dia, v }], com null onde não houve medida. */
export function serieDe(e, id, n, ate = e.dia) {
  return guardar(e, `s${id}${n}${ate}`, () => ultimosDias(ate, n).map(d => { const v = porId[id].ler(e, d); return { dia: d, v: ok(v) ? v : null } }))
}
