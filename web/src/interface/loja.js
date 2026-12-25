// A LOJA DA TELA: um objeto só (`e`) com tudo o que as perguntas precisam, montado a partir de quem sabe de verdade:
// a ponte (medidas, diário, marcas, preferências), a sessão (quem é) e os agentes (conversa, recados, IA).
// Aqui não nasce conta (motor/*) nem pedido de rede (nucleo/*): só a foto do momento, onde a pessoa está e as ações.
// Toda gravação passa por `gravar`: some o "salvando" escondido, aparece o erro do servidor e, quando existe uma ação
// inversa no servidor, o recado oferece Desfazer.
import { useSyncExternalStore } from 'react'
import { CONTA_MUDOU, assinarPonte, conferir, gravarDiario, gravarMarcas, lerPonte, postar, setDia, setPref } from '../nucleo/ponte.js'
import { acoesDosAgentes, assinarAgentes, fotoAgentes } from '../nucleo/agentes-loja.js'
import { assinarSessao, fotoSessao, mudarPessoa } from '../nucleo/sessao.js'
import { asHoras, calibrar, relogioDe } from '../nucleo/consultas.js'
import { abreDia, colado, dataCurta, esquecerContas, maiuscula, ultimoDia } from './leituras/base.js'
import { criarCaminho } from './caminho.js'
import { enderecoDe, lerEndereco, rotaDe } from './rotas.js'

export const TEMAS = [
  { id: 'monarca', nome: 'Monarca', acento: '#b99cff', cor2: '#6fd8c6' },
  { id: 'prata', nome: 'Prata', acento: '#d6e4ee', cor2: '#b3a1ff' },
  { id: 'despertar', nome: 'Despertar', acento: '#5cd6ff', cor2: '#b3a1ff' },
  { id: 'ambar', nome: 'Âmbar', acento: '#ffbe5c', cor2: '#78c2d6' },
  { id: 'carmesim', nome: 'Carmesim', acento: '#ff6b83', cor2: '#8fb4ff' },
  { id: 'chama', nome: 'Chama', acento: '#ff8a47', cor2: '#7fc8e8' },
]
export const temaDe = pref => TEMAS.find(t => t.id === (pref && pref.fusaoTema)) || TEMAS[0]

/* ------------------------------------------------ o relógio: o dia do calendário e a hora, no fuso de quem olha */
const dois = n => String(n).padStart(2, '0')
const doRelogio = (d = new Date()) => ({ real: `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`, agoraMin: d.getHours() * 60 + d.getMinutes() })
let relogio = doRelogio()

/* ------------------------------------------------ o que é só da tela */
let tela = { sub: {}, janelas: [], recado: null, abriuHoje: null, lugar: lerEndereco(typeof window === 'undefined' ? '' : window.location.hash) }
const ouvintes = new Set()
let foto = null
let soltar = []
const mudou = () => { foto = null; ouvintes.forEach(f => f()) }
// Para sempre, e não só com a tela aberta: a foto tirada depois que a pessoa sai (uma gravação que ainda terminava) precisa
// vencer quando os dados da próxima entrada chegarem, porque o primeiro desenho a usa antes de assinar.
assinarPonte(mudou)
assinarSessao(mudou)
assinarAgentes(mudou)
const por = m => { tela = { ...tela, ...m }; mudou() }

const VAZIO = Object.freeze({})
let anterior = {}
/** O mesmo objeto enquanto as partes forem as mesmas: é por ele que as contas caras sabem que nada mudou. */
function manter(nome, partes, montar) {
  const g = anterior[nome]
  if (g && g.partes.every((p, i) => Object.is(p, partes[i]))) return g.valor
  const valor = montar()
  anterior = { ...anterior, [nome]: { partes, valor } }
  return valor
}

function montarFoto() {
  const p = lerPonte()
  const s = fotoSessao()
  const a = fotoAgentes()
  const { real, agoraMin } = relogio
  const diario = p.diario
  // Quando o relógio já virou o dia e ainda não chegou a noite, "hoje" das medidas é ontem, mas a água que se bebe é de hoje.
  // Só quem já abriu o dia de hoje e voltou para ontem quer mesmo o diário de ontem.
  const diaD = p.hoje && p.dia === p.hoje && real > p.hoje && tela.abriuHoje !== real ? real : p.dia
  const pessoa = s.pessoa || VAZIO
  return {
    dados: p.dados, noites: p.noites, dias: p.dias, hoje: p.hoje, dia: p.dia, real, diaD, agoraMin: diaD === real ? agoraMin : null,
    vazio: !p.dias.length,
    diario: manter('diario', [diario], () => ({ refeicoes: [], agua: [], alimentos: [], pesos: [], metasAneis: [], ...diario, metas: diario.metas || {} })),
    marcas: manter('marcas', [p.marcas, p.ignorados], () => ({ marcas: p.marcas || {}, ignorados: p.ignorados || {} })),
    perfil: manter('perfil', [diario.perfil, pessoa.nome], () => ({ nascimento: null, sexo: null, alturaCm: null, ...(diario.perfil || {}), nome: pessoa.nome || '' })),
    pessoa, tema: temaDe(p.pref),
    recepcao: p.recepcao, atualizando: p.atualizando, velha: p.velha,
    agentes: a.estado, conversaErro: a.erro, conversa: a.estado ? a.estado.conversa : [], naoLidos: a.estado ? a.estado.naoLidos : 0,
    ...tela.lugar, sub: tela.sub, janelas: tela.janelas, janela: tela.janelas[tela.janelas.length - 1] || null, recado: tela.recado,
  }
}

export const estado = () => { if (!foto) foto = montarFoto(); return foto }
function assinar(f) {
  if (!ouvintes.size) ligar()
  ouvintes.add(f)
  return () => { ouvintes.delete(f); if (!ouvintes.size) desligar() }
}
export const useLoja = () => useSyncExternalStore(assinar, estado)

/** O que é derivado e caro: os dados, os dias em que o relógio já media e o alerta calibrado com as marcas da pessoa. */
export function derivados(e = estado()) {
  return manter('derivados', [e.dados, e.marcas], () => {
    const dias = Object.keys((e.dados && e.dados.dias) || {}).sort()
    const lerDia = d => e.dados.dias[d]
    const medidos = dias.filter(d => { const o = e.dados.dias[d]; return o && (Number.isFinite(o.fcRepouso) || Number.isFinite(o.vfc)) })
    return { dados: e.dados, dias, medidos, lerDia, modelo: calibrar(lerDia, medidos, e.marcas.marcas) }
  })
}

/* ------------------------------------------------ onde estou */
let caminho = null
function aoMudarCaminho(hash, quantas) {
  const lugar = lerEndereco(hash)
  // a janela presa (a chave que só aparece uma vez) não sai com o voltar: ele é desfeito, como o Esc e o toque no fundo
  if (lugar.rota === tela.lugar.rota && quantas < tela.janelas.length && tela.janelas[tela.janelas.length - 1].presa) {
    for (let i = quantas; i < tela.janelas.length; i++) caminho.abriu()
    return
  }
  // o gesto de voltar fecha a janela de cima; ir para outra tela fecha todas
  const janelas = lugar.rota === tela.lugar.rota ? tela.janelas.slice(0, quantas) : []
  if (!janelas.some(j => j.tipo === 'conversa') && tela.janelas.some(j => j.tipo === 'conversa')) acoesDosAgentes.fechar()
  por({ lugar, janelas })
  if (quantas > janelas.length) caminho.acertar(janelas.length)
}
/** O painel da conversa também abre de fora (o toque num aviso do aparelho): a janela acompanha o que a loja dos agentes diz. */
function acompanharConversa() {
  const painel = fotoAgentes().painel
  const aberta = tela.janelas.some(j => j.tipo === 'conversa')
  // por cima de uma janela presa, e não no lugar dela: a chave que só aparece uma vez se perderia
  const cima = tela.janelas[tela.janelas.length - 1]
  if (painel && !aberta) acoes.abrir('conversa', { aba: painel.aba, empilha: !!cima && cima.presa })
}
let tique = 0
function bater() {
  const r = doRelogio()
  if (r.real === relogio.real && r.agoraMin === relogio.agoraMin) return
  const { dia, hoje } = lerPonte()
  // virou o dia: quem estava no de hoje volta para onde o app abriria agora, com o diário do dia novo
  const virou = r.real !== relogio.real && (dia === hoje || dia === relogio.real)
  relogio = r
  if (virou) setDia(null)
  mudou()
}
function ligar() {
  caminho = caminho || criarCaminho({ aoMudar: aoMudarCaminho })
  tela = { ...tela, lugar: lerEndereco(window.location.hash) }
  saiu = false
  caminho.acertar(tela.janelas.length)
  soltar = [assinarAgentes(acompanharConversa)]
  tique = setInterval(bater, 15000)
  document.addEventListener('visibilitychange', bater)
  soltar.push(() => { clearInterval(tique); document.removeEventListener('visibilitychange', bater) })
  bater()
  foto = null
}
/** Ninguém mais olha (saiu da conta): janela, recado e contas da pessoa de antes não ficam para a próxima. */
function desligar() {
  soltar.forEach(f => f())
  soltar = []
  clearTimeout(some)
  saiu = true
  tela = { ...tela, sub: {}, janelas: [], recado: null, abriuHoje: null }
  anterior = {}
  foto = null
  esquecerContas()
}

/* ------------------------------------------------ recados e gravações */
let n = 0
let some = 0
let saiu = false
export function avisar(texto, { desfazer = null, erro = false } = {}) {
  // a pessoa saiu antes da resposta: o recado não espera por quem entrar depois, e o pedido dela não vira recado de quem entrou
  if (saiu || texto === comoFrase(CONTA_MUDOU)) return
  clearTimeout(some)
  const este = ++n
  por({ recado: { texto, desfazer, erro, n: este } })
  if (erro && desfazer) return                         // o Desfazer que falhou: a refeição apagada só volta por este botão, e ele espera
  some = setTimeout(() => { if (tela.recado && tela.recado.n === este) por({ recado: null }) }, erro ? 9000 : desfazer ? 7000 : 3600)
}
/** Frase solta do servidor vira frase inteira: ele escreve em minúsculas e sem ponto, para caberem no meio de outra. */
export function comoFrase(texto) {
  const t = maiuscula(String(texto || '').trim())
  return !t || /[.!?…:]$/.test(t) ? t : `${t}.`
}
/** Sem rede não se sabe: a conexão pode ter caído antes de o pedido chegar ou depois de o servidor gravar. */
const mensagemDe = err => (err instanceof TypeError ? 'Sem conexão com o servidor. Confira se gravou antes de repetir.' : comoFrase((err && err.message) || err))
/** O botão Desfazer. Se ele falha, o recado diz por quê e continua oferecendo. */
const deQuem = () => { const { pessoa } = fotoSessao(); return (pessoa && pessoa.etiqueta) || '' }
function desfazerCom(inverso) {
  let indo = false
  const de = deQuem()
  return async function tentar() {
    if (indo || de !== deQuem()) return                 // o que é de uma conta nunca volta em outra
    indo = true
    try {
      await inverso()
      avisar('Desfeito.')
    } catch (err) {
      avisar(mensagemDe(err), { erro: true, desfazer: tentar })
    } finally { indo = false }
  }
}
/** Grava, avisa e, se houver volta, oferece Desfazer. Devolve o que o servidor respondeu, ou null se não gravou (e o erro aparece). */
async function gravar(fazer, texto, inverso) {
  try {
    const r = await fazer()
    if (texto) avisar(texto, { desfazer: inverso ? desfazerCom(inverso) : null })
    return r === undefined ? true : r
  } catch (err) {
    avisar(mensagemDe(err), { erro: true })
    return null
  }
}
const diz = (acao, dados) => () => gravarDiario(acao, dados)

/** O servidor aceita o id feito aqui: é o que permite desfazer sem adivinhar qual registro foi criado. */
export function novoId() {
  const b = new Uint8Array(8)
  crypto.getRandomValues(b)
  return [...b].map(x => x.toString(16).padStart(2, '0')).join('')
}
/** Num dia que não é hoje não há "agora": vale o meio-dia. */
const horaPadrao = dia => (dia === relogio.real ? relogioDe(relogio.agoraMin) : '12:00')
/** O dia ao lado: só dias com alguma medida (o vizinho de um buraco é o próximo que existe), até o último, que pode ainda não ter a noite. */
function vizinho(d) {
  const { dias, dia } = estado()
  const i = dias.indexOf(dia)
  return i < 0 ? undefined : dias[i + d]
}
/** Abre o dia que a pessoa escolheu. Quem já abriu o de hoje e volta para o da última noite quer mesmo aquele: a tela e o diário ficam nele. */
function abrirDia(dia) {
  const { hoje, real } = estado()
  if (dia === real && real > hoje) por({ abriuHoje: real })
  setDia(dia, dia === hoje && tela.abriuHoje === real)
}
const limpa = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined))

export const acoes = {
  /* ---- andar */
  ir(nome) { const rota = rotaDe(nome); caminho.ir(enderecoDe(rota), !rota) },
  sub(area, m) { por({ sub: { ...tela.sub, [area]: { ...(tela.sub[area] || {}), ...m } } }) },
  irDia(dia, nome) {
    const e = estado()
    if (!dia || !e.hoje) return
    const fim = ultimoDia(e)
    const alvo = dia > fim ? fim : dia
    // um peso ou uma refeição podem ser de um dia sem relógio: dizer, em vez de ir para hoje sem avisar
    if (!abreDia(e, alvo)) { avisar('O relógio não mediu nada nesse dia.'); return }
    abrirDia(alvo)
    if (nome !== undefined) acoes.ir(nome)
    else if (tela.janelas.length) caminho.ir(enderecoDe(tela.lugar.rota), !tela.lugar.rota)
  },
  /** O presente: as medidas da última noite que chegou e o diário de hoje. */
  irHoje(nome) {
    por({ abriuHoje: null })
    acoes.irDia(estado().hoje, nome)
  },
  andar(d) { const alvo = vizinho(d); if (alvo) abrirDia(alvo) },
  temVizinho: d => !!vizinho(d),
  abrir(tipo, m = {}) {
    const nova = { tipo, ...m, n: ++n }
    delete nova.empilha
    const troca = tela.janelas.length > 0 && !m.empilha
    if (!troca) caminho.abriu()
    por({ janelas: [...(troca ? tela.janelas.slice(0, -1) : tela.janelas), nova] })
    if (!tela.janelas.some(j => j.tipo === 'conversa') && fotoAgentes().painel) acoesDosAgentes.fechar()
  },
  fechar() {
    if (!tela.janelas.length) return
    const janelas = tela.janelas.slice(0, -1)
    if (!janelas.some(j => j.tipo === 'conversa')) acoesDosAgentes.fechar()
    por({ janelas })
    caminho.fechou()
  },
  limparRecado() { por({ recado: null }) },
  avisar,
  tema: id => gravar(() => setPref({ fusaoTema: id })),
  recarregar() { window.location.reload() },

  /* ---- água e comida: vão para o dia do diário */
  agua(ml, hora) {
    bater()                                            // o dia e a hora saem do mesmo relógio, também na virada da meia-noite
    const { diaD, real } = estado()
    const id = novoId()
    const q = Math.round(ml)
    const h = hora || horaPadrao(diaD)
    // num dia que não é hoje, quem escolheu o dia e a hora foi o app: o recado diz quais
    const onde = diaD !== real ? ` em ${dataCurta(diaD, real)}, ${asHoras(h)}` : hora ? ` ${asHoras(h)}` : ''
    return gravar(diz('agua', { id, dia: diaD, hora: h, ml: q }), colado(`Água: +${q} ml${onde}.`), diz('apagar-agua', { id }))
  },
  apagarAgua(id) {
    const a = estado().diario.agua.find(x => x.id === id)
    return gravar(diz('apagar-agua', { id }), 'Registro de água apagado.', a && diz('agua', limpa({ id: a.id, dia: a.dia, hora: a.hora, ml: a.ml })))
  },
  async refeicao(r) {
    const e = estado()
    const antes = r.id ? e.diario.refeicoes.find(x => x.id === r.id) : null
    const id = r.id || novoId()
    const nova = limpa({ ...r, id, dia: r.dia || e.diaD })
    const ok = await gravar(diz('refeicao', nova), antes ? 'Refeição atualizada.' : 'Refeição registrada.', antes ? diz('refeicao', antes) : diz('apagar-refeicao', { id }))
    return ok ? id : null
  },
  apagarRefeicao(id) {
    const antes = estado().diario.refeicoes.find(x => x.id === id)
    return gravar(diz('apagar-refeicao', { id }), 'Refeição apagada.', antes && diz('refeicao', antes))
  },
  async alimento(a) {
    const novo = { ...a, id: a.id || novoId() }
    const antes = a.id ? estado().diario.alimentos.find(x => x.id === a.id) : null
    const j = await gravar(diz('alimento', novo), antes ? `“${a.nome}” atualizado.` : `“${a.nome}” entrou nos seus alimentos.`, antes ? diz('alimento', antes) : diz('apagar-alimento', { id: novo.id }))
    return j ? (j.alimentos || []).find(x => x.id === novo.id) || novo : null
  },
  apagarAlimento(id) {
    const antes = estado().diario.alimentos.find(x => x.id === id)
    return gravar(diz('apagar-alimento', { id }), 'Alimento apagado. As refeições que já o usaram não mudam.', antes && diz('alimento', antes))
  },
  metasDiario(m) {
    // vai o objeto inteiro: o servidor troca as metas todas, e o que faltasse (o peso fixo de quem já o tinha) se perderia
    const antes = estado().diario.metas
    return gravar(diz('metas', { ...antes, ...m }), 'Metas salvas.', Object.keys(antes).length ? diz('metas', antes) : null)
  },
  metaAneis(m) {
    const antes = estado().diario.metasAneis.find(x => x.desde === m.desde)
    return gravar(diz('metas-aneis', m), 'Metas dos anéis salvas.', antes ? diz('metas-aneis', antes) : diz('apagar-metas-aneis', { desde: m.desde }))
  },
  apagarMetaAneis(desde) {
    const antes = estado().diario.metasAneis.find(x => x.desde === desde)
    return gravar(diz('apagar-metas-aneis', { desde }), 'Meta removida.', antes && diz('metas-aneis', antes))
  },
  /* ---- peso e perfil */
  peso(dia, kg) {
    const antes = estado().diario.pesos.find(p => p.dia === dia)
    return gravar(diz('peso', { dia, kg }), kg === null ? 'Peso ignorado neste dia.' : 'Peso registrado.', antes ? diz('peso', { dia, kg: antes.kg }) : diz('apagar-peso', { dia }))
  },
  apagarPeso(dia) {
    const antes = estado().diario.pesos.find(p => p.dia === dia)
    return gravar(diz('apagar-peso', { dia }), antes && antes.kg === null ? 'O peso do app Saúde voltou a valer.' : 'Registro removido.', antes && diz('peso', { dia, kg: antes.kg }))
  },
  perfil(f) {
    return gravar(async () => {
      const r = await postar('/api/conta/perfil', f)
      mudarPessoa({ nome: r.nome || f.nome })
      await conferir()                                   // o diário traz o perfil novo, e as contas mudam junto
      return r
    }, 'Perfil salvo.')
  },
  /* ---- alerta do corpo: vai só o que mudou */
  marcar(dia, como) {
    const antes = estado().marcas.marcas[dia] || null
    const novo = antes === como ? null : como
    const diaDito = novo === 'mal' ? 'ficando mal' : 'bem'
    const { real } = estado()
    return gravar(() => gravarMarcas({ marcas: { [dia]: novo } }), novo ? `Marcado${dia === real ? '' : ` em ${dataCurta(dia, real)}`}: ${diaDito}. O alerta se ajusta com isso.` : 'Marca retirada.', () => gravarMarcas({ marcas: { [dia]: antes } }))
  },
  naoLembro(dia) {
    return gravar(() => gravarMarcas({ ignorados: { [dia]: true } }), 'Certo, não pergunto mais deste.', () => gravarMarcas({ ignorados: { [dia]: null } }))
  },
}
