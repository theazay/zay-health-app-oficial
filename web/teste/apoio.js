// APOIO DOS TESTES DE TELA: o estado que a loja entrega às perguntas (`e`), feito de dados INVENTADOS e sempre iguais.
//   const e = fazerEstado({ n: 60, mudar: (o, dia, i, faltam) => { if (!faltam) o.vfc = 20 } })
// `faltam`: quantos dias faltam para o último (0 = o último). Para uma tela inteira em HTML: `desenhar(<Coisa/>, e)`.
import { juntarPesos, noitesDosTrechos, noitesPorDia, somarDias } from '../src/nucleo/consultas.js'

const dois = n => String(n).padStart(2, '0')
const instante = (dia, min) => { const d = somarDias(dia, Math.floor(min / 1440)); const m = ((min % 1440) + 1440) % 1440; return `${d} ${dois(Math.floor(m / 60))}:${dois(Math.round(m % 60))}:00 -0300` }
/** Um número entre -1 e 1 que é sempre o mesmo para a mesma semente. */
export const ruido = (i, semente = 1) => { const x = Math.sin(i * 12.9898 + semente * 78.233) * 43758.5453; return (x - Math.floor(x)) * 2 - 1 }

/** Os trechos de uma noite que termina em `dia`. `deitou`: minutos a partir da meia-noite (23h = -60). */
export function noite(dia, { deitou = -45, horas = 7.4, fonte = 'Relógio de teste', soNaCama = false } = {}) {
  const fim = deitou + horas * 60
  if (soNaCama) return [{ inicio: instante(dia, deitou), fim: instante(dia, fim), estagio: 'In Bed', fonte: 'iPhone de teste' }]
  const saida = []
  const ciclo = [['Core', 50], ['Deep', 20], ['Core', 22], ['REM', 25], ['Awake', 3]]
  for (let t = deitou, k = 0; t < fim; k += 1) {
    const [estagio, min] = ciclo[k % ciclo.length]
    const ate = Math.min(fim, t + min)
    saida.push({ inicio: instante(dia, t), fim: instante(dia, ate), estagio, fonte })
    t = ate
  }
  return saida
}
const DIA = (i, s) => ({
  passos: Math.round(8200 + 1500 * ruido(i, s)), energiaAtiva: Math.round(520 + 70 * ruido(i, s + 1)), energiaBasal: 1650, distanciaKm: 6 + ruido(i, s + 2), emPeMin: 150,
  emPeHoras: 11, exercicioMin: Math.round(32 + 8 * ruido(i, s + 3)), andares: 9, luzDiaMin: 45, vfc: 55 + 4 * ruido(i, s + 4), fcRepouso: 54 + 1.5 * ruido(i, s + 5),
  respiracao: 14.6 + 0.3 * ruido(i, s + 6), spo2: 96 + 0.5 * ruido(i, s + 7), tempPulso: 35.7 + 0.1 * ruido(i, s + 8), fcCaminhada: 92 + 3 * ruido(i, s + 9), esforco: 2.4,
  ruido: 62 + 3 * ruido(i, s + 10), fones: 64, velocidadeCaminhada: 5.1, passadaCm: 72, apoioDuplo: 26.5, assimetria: 2.6, fcMin: 48, fcMax: 128, fcMed: 71,
  aneis: { mover: 520, moverMeta: 500, exercicio: 32, exercicioMeta: 30, emPe: 11, emPeMeta: 12 },
})

export const DIARIO_VAZIO = { refeicoes: [], agua: [], alimentos: [], pesos: [], metasAneis: [], metas: {} }
/** opções: n (dias), ate, dia (o que se olha), real (o do calendário), agoraMin, mudar(dia, data, i, faltam), sono(data, i, faltam) → opções da noite ou null, treinos, eventos, diario, marcas, perfil, … */
export function fazerEstado({ n = 60, ate = '2026-12-20', dia = ate, real = ate, agoraMin = 920, semente = 1, mudar, sono, treinos = [], eventos = [], diario = {}, marcas = {}, ignorados = {}, perfil = {}, ...resto } = {}) {
  const dias = {}
  const horas = {}
  const trechos = []
  for (let i = 0; i < n; i += 1) {
    const d = somarDias(ate, -(n - 1 - i))
    const faltam = n - 1 - i
    const o = DIA(i, semente)
    const r = mudar ? mudar(o, d, i, faltam) : undefined
    if (r !== null) dias[d] = o                                             // `mudar` devolve null: dia sem nenhuma medida
    horas[d] = Array.from({ length: 24 }, (_, h) => ({ passos: h > 7 && h < 22 ? 500 : 0, energia: h > 7 && h < 22 ? 32 : 2, fc: [50 + h, 58 + h, 70 + h] }))
    // a HRV chega por hora: três leituras de madrugada, dentro do sono (é delas que sai a HRV da noite), iguais à do dia
    if (Number.isFinite(o.vfc)) for (const h of [1, 3, 5]) horas[d][h].vfc = o.vfc
    const s = sono ? sono(d, i, faltam) : { deitou: -45 + 15 * ruido(i, semente + 20), horas: 7.4 + 0.4 * ruido(i, semente + 21) }
    if (s) trechos.push(...noite(d, s))
  }
  const noites = noitesPorDia(noitesDosTrechos(trechos))
  const dados = juntarPesos({ dias, horas, trechosSono: trechos, treinos, eventos }, diario.pesos || [])
  const lista = Object.keys(dias).sort()
  return {
    dados, noites, dias: lista, hoje: ate, dia, real, diaD: dia === ate && real > ate ? real : dia, agoraMin: (dia === ate && real > ate ? real : dia) === real ? agoraMin : null,
    vazio: !lista.length, diario: { ...DIARIO_VAZIO, ...diario }, marcas: { marcas, ignorados }, perfil: { nascimento: '1990-05-10', sexo: 'F', alturaCm: 170, nome: 'Ana Lima', ...perfil },
    pessoa: { nome: 'Ana Lima', email: 'ana@exemplo.com', etiqueta: 'ana', dono: true }, tema: { id: 'monarca', acento: '#b99cff', cor2: '#6fd8c6' }, recepcao: null, atualizando: false, velha: false,
    agentes: null, conversaErro: '', conversa: [], naoLidos: 0, rota: '', tela: 'inicio', q: 'hoje', area: 'central', aba: null,
    sub: {}, janelas: [], janela: null, recado: null, ...resto,
  }
}
/** As telas leem `window` ao carregar: chame antes de importar qualquer coisa de src/interface (dentro de beforeAll, com import()). */
export function fingirNavegador(vi) {
  const nada = { addEventListener() {}, removeEventListener() {} }
  vi.stubGlobal('window', { ...nada, location: { hash: '', pathname: '/' }, history: { state: null, pushState() {}, replaceState() {}, go() {} }, matchMedia: () => ({ matches: false, ...nada }), innerWidth: 1440, innerHeight: 900 })
  vi.stubGlobal('document', { ...nada, hidden: false, visibilityState: 'visible', activeElement: null, documentElement: { classList: { contains: () => false, add() {}, remove() {}, toggle() {} }, style: { setProperty() {} } } })
}
/** O texto de um HTML, sem as marcas. */
export const textoDe = html => html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/\s+/g, ' ').trim()
