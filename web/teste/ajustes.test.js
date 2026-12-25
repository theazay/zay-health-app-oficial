// AJUSTES (interface/areas/ajustes): o que as abas Conta, Segurança, Aparência, Administração e Sobre dizem sobre o que o
// servidor respondeu, o que só aparece para quem administra e o que pede login recente.
import React from 'react'
import { renderToString } from 'react-dom/server'
import { readFileSync, readdirSync } from 'node:fs'
import { join, sep } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fazerEstado, fingirNavegador, textoDe } from './apoio.js'
import { HISTORICO, ZAY_HEALTH_VERSAO } from '../src/nucleo/versao.js'
import { ondeEsta } from '../src/interface/leituras/texto.js'
import { guardarRascunho } from '../src/nucleo/rascunho.js'
import { diaDe, estadoDaPessoa, maisNovos, nomeDoZip, oQueAconteceu, podeApagar, quandoFoi, resultadoDoConvite, sessoesEmOrdem, situacaoDaChave, situacaoDoBackup, tamanho }
  from '../src/interface/areas/ajustes/textos.js'

// vi.mock sobe para o alto do arquivo: o que ele usa também precisa subir
const { sessao, tela, chamadas, acoes, rede, desenhados } = vi.hoisted(() => {
  const chamadas = []
  const anotar = nome => (...a) => { chamadas.push([nome, ...a]) }
  return {
    sessao: { logins: { email: true, google: true, apple: false }, aviso: '', pessoa: { etiqueta: 'ana' } },
    tela: { e: null, janela: null }, rede: { pegar: null, postar: null }, chamadas, desenhados: [],
    acoes: Object.fromEntries(['abrir', 'avisar', 'sub', 'fechar', 'ir', 'tema'].map(n => [n, anotar(n)])),
  }
})
vi.mock('../src/nucleo/sessao.js', async original => ({ ...await original(), useSessao: () => sessao, fotoSessao: () => sessao }))
vi.mock('../src/interface/loja.js', async original => ({ ...await original(), useLoja: () => tela.e, estado: () => ({ ...tela.e, janela: tela.janela }), acoes }))
vi.mock('../src/nucleo/ponte.js', async original => ({ ...await original(), pegar: rota => rede.pegar(rota), postar: (...a) => rede.postar(...a) }))
// o que cada tela desenhou, com as funções que o HTML não mostra: [tipo, props]
vi.mock('react/jsx-dev-runtime', async original => {
  const r = await original()
  return { ...r, jsxDEV: (tipo, props, ...x) => { desenhados.push([tipo, props]); return r.jsxDEV(tipo, props, ...x) } }
})

const ler = f => readFileSync(new URL(`../src/interface/areas/ajustes/${f}`, import.meta.url), 'utf8')
let ajustes, lidos
beforeAll(async () => {
  fingirNavegador(vi)
  ajustes = (await import('../src/interface/areas/ajustes/index.jsx')).default
  lidos = await import('../src/interface/areas/ajustes/lidos.js')
})
const AGORA = new Date(2026, 11, 20, 15, 20)
const seg = (...x) => new Date(...x).getTime() / 1000
beforeEach(() => { vi.useFakeTimers({ now: AGORA }); chamadas.length = 0; desenhados.length = 0; tela.janela = null })
afterEach(() => vi.useRealTimers())

const CONTA = {
  recente: true, pessoa: { email: 'ana@exemplo.com', nome: 'Ana Lima' }, logins: [{ provedor: 'google', email: 'ana@gmail.exemplo' }], hub: null,
  sessoes: [{ id: 'b', onde: 'site · Windows', usada_em: seg(2026, 11, 19, 21, 17), esta: false }, { id: 'a', onde: 'aplicativo · Windows', usada_em: seg(2026, 11, 20, 15), esta: true }],
  acessos: [{ quando: seg(2026, 11, 20, 9), evento: 'entrou', detalhe: 'site · iPhone' }],
}
const SERVIDOR = {
  endereco: 'https://saude.exemplo.ts.net', aberto: false, central: null, backup: { andando: false, erro: '' }, backups: [{ quando: seg(2026, 11, 20, 4, 15), mb: 61, inteiro: true }],
  servidor: { versao: '0.7.0', desde: seg(2026, 11, 18, 8), naFila: 0, dadosMb: 62, livreGb: 431.2, totalGb: 924 }, convites: [{ email: 'leo@exemplo.com', criado_em: 1 }],
  pessoas: [
    { nome: 'Ana Lima', email: 'ana@exemplo.com', estado: 'ativa', dono: true, bloqueada: false, criada_em: seg(2026, 10, 1) },
    { nome: 'Bia', email: 'bia@exemplo.com', estado: 'ativa', dono: false, bloqueada: false, criada_em: seg(2026, 10, 2) },
    { nome: 'Caio', email: 'caio@exemplo.com', estado: 'ativa', dono: false, bloqueada: true, criada_em: seg(2026, 10, 3) },
  ],
}
const aba = (id, conta, servidor, mais) => {
  tela.e = fazerEstado({ n: 3, sub: { conta: conta && { lido: conta }, servidor: servidor && { lido: servidor } }, ...mais })
  return renderToString(React.createElement(ajustes.abas[id]))
}

describe('em frase', () => {
  it('quando foi, no relógio de quem olha', () => {
    expect(quandoFoi(seg(2026, 11, 20, 0, 5), AGORA)).toBe('hoje às 00:05')
    expect(quandoFoi(seg(2026, 11, 19, 21, 17), AGORA)).toBe('ontem às 21:17')
    expect(quandoFoi(seg(2026, 11, 15, 14, 30), AGORA)).toBe('15 dez às 14:30')
    expect(quandoFoi(seg(2025, 11, 15, 14, 30), AGORA)).toBe('15 dez 2025 às 14:30')
    expect(quandoFoi(null, AGORA)).toBe('nunca')
    expect(diaDe(seg(2025, 2, 1, 9), AGORA)).toBe('1 mar 2025')
  })
  it('tamanho e nome do arquivo', () => {
    expect(tamanho(61)).toBe('61 MB')
    expect(tamanho(1536)).toBe('1,5 GB')
    expect(nomeDoZip('2026-12-20')).toBe('zay-health-2026-12-20.zip')
  })
  it('a sessão diz o aparelho e por onde; a de agora vem primeiro', () => {
    expect(ondeEsta('site · iPhone')).toEqual({ nome: 'iPhone', por: 'pelo site' })
    expect(ondeEsta('aplicativo · Windows')).toEqual({ nome: 'Windows', por: 'pelo aplicativo' })
    expect(ondeEsta('')).toEqual({ nome: 'Aparelho desconhecido', por: '' })
    expect(sessoesEmOrdem(CONTA.sessoes).map(s => s.id)).toEqual(['a', 'b'])
    expect(CONTA.sessoes[0].id).toBe('b')
  })
  it('os acontecimentos começam com maiúscula, menos o iPhone', () => {
    expect(oQueAconteceu({ evento: 'entrou', detalhe: 'site · iPhone' })).toBe('Entrou · site · iPhone')
    expect(oQueAconteceu({ evento: 'iPhone vinculado', detalhe: '' })).toBe('iPhone vinculado')
  })
  it('o backup: em dia, velho, nenhum, andando; o que não entrou inteiro não conta', () => {
    const com = (backups, andando = false) => situacaoDoBackup({ backups, backup: { andando } }, AGORA)
    expect(com(SERVIDOR.backups)).toEqual({ nome: 'Em dia', nota: 'último: hoje às 04:15, 61 MB', ruim: false })
    expect(com([{ quando: seg(2026, 11, 18, 4, 15), mb: 61, inteiro: true }])).toMatchObject({ nome: 'O último backup está velho', ruim: true })
    expect(com([{ quando: seg(2026, 11, 20, 4, 15), mb: 61, inteiro: false }])).toMatchObject({ nome: 'Ainda não há backup', ruim: true })
    expect(com([], true)).toMatchObject({ nome: 'Copiando…', ruim: false })
  })
  it('a pessoa: só o que o termo promete que quem administra vê', () => {
    expect(SERVIDOR.pessoas.map(p => estadoDaPessoa(p, AGORA))).toEqual(['administra o servidor', 'desde 2 nov', 'acesso suspenso'])
    expect(estadoDaPessoa({ estado: 'nova' }, AGORA)).toBe('ainda não terminou o cadastro')
  })
  it('o convite que não saiu por e-mail diz o endereço para mandar', () => {
    expect(resultadoDoConvite({ para: 'a@b.co', email: 'enviado' }, 'https://x')).toEqual({ bom: true, texto: 'E-mail enviado para a@b.co.' })
    expect(resultadoDoConvite({ para: 'a@b.co', email: 'desligado' }, 'https://x').texto).toBe('a@b.co já pode entrar, mas o e-\u2060mail não saiu: o envio não está configurado neste servidor. Mande o endereço você: https://x')
    expect(resultadoDoConvite({ para: 'a@b.co', email: 'falhou' }, 'https://x').bom).toBe(false)
    expect(maisNovos([{ email: 'a', criado_em: 1 }, { email: 'b', criado_em: 2 }]).map(c => c.email)).toEqual(['b', 'a'])
  })
  it('a chave: desde quando e o último uso', () => {
    expect(situacaoDaChave(null, 'Ligado', 'Desligado.', AGORA)).toBe('Desligado.')
    expect(situacaoDaChave({ criada_em: seg(2026, 11, 19, 8), usada_em: null }, 'Ligado', '', AGORA)).toBe('Ligado desde ontem às 08:00. Ainda não usado.')
    expect(situacaoDaChave({ criada_em: seg(2026, 11, 19, 8), usada_em: seg(2026, 11, 20, 9) }, 'Ligado', '', AGORA)).toContain('Último uso: hoje às 09:00.')
  })
})

describe('as abas', () => {
  it('Conta: enquanto lê, quem é a pessoa e o sair já estão lá', () => {
    const t = textoDe(aba('conta'))
    expect(t).toContain('Ana Lima ana@exemplo.com')
    expect(t).toContain('Sair desta conta')
    expect(t).toMatch(/Lendo a sua conta …/)
  })
  it('Conta: o Google ligado não tem botão, a Apple que o servidor não oferece não aparece', () => {
    const t = textoDe(aba('conta', CONTA))
    expect(t).toContain('Google ana@gmail.exemplo ligada')
    expect(t).not.toContain('Apple')
    expect(t).toContain('Digite ana@exemplo.com para confirmar')
  })
  it('Conta: o nome é um título do mesmo nível dos blocos (h2, logo abaixo do h1 da tela), e nenhum botão é lido com outro nome', () => {
    const html = aba('conta', CONTA)
    expect(html).toContain('<h2>Ana Lima</h2>')
    expect(html).not.toMatch(/<h[3-6]/)
    // Controle por Voz: o nome lido precisa conter o que está escrito no botão
    for (const [, rotulo, dentro] of html.matchAll(/<(?:button|a)[^>]*aria-label="([^"]*)"[^>]*>([\s\S]*?)<\/(?:button|a)>/g)) expect(rotulo).toContain(textoDe(dentro))
  })
  it('Conta: com login antigo o campo de apagar some e os botões continuam vivos, para explicar', () => {
    const html = aba('conta', { ...CONTA, recente: false, logins: [] })
    expect(html).not.toContain('para confirmar')
    expect(html).not.toContain('/entrar/google?vincular=1')
    expect(html).not.toMatch(/disabled/)
    expect(aba('conta', { ...CONTA, logins: [] })).toContain('href="/entrar/google?vincular=1"')
  })
  it('Conta: o Hub ligado oferece outra chave e desligar', () => {
    const t = textoDe(aba('conta', { ...CONTA, hub: { criada_em: seg(2026, 11, 19, 8), usada_em: null } }))
    expect(t).toContain('Criar outra chave')
    expect(t).toContain('Desligar')
    expect(t).toContain('só a sua água')
  })
  it('Segurança: a sessão de agora não se encerra; com uma só, não há "todas as outras"', () => {
    const t = textoDe(aba('seguranca', CONTA))
    expect(t).toMatch(/Windows pelo aplicativo esta aqui Windows pelo site, último uso ontem às 21:17 Encerrar/)
    expect(t).toContain('Encerrar todas as outras')
    expect(textoDe(aba('seguranca', { ...CONTA, sessoes: CONTA.sessoes.slice(1) }))).not.toContain('Encerrar')
  })
  it('Administração: nada para quem não administra, nem um pedaço', () => {
    expect(aba('administracao', CONTA, SERVIDOR, { pessoa: { nome: 'Bia', email: 'bia@exemplo.com', dono: false } })).toBe('')
  })
  it('Administração: só a conta suspensa pode ser apagada, e a dona não tem botões', () => {
    const html = aba('administracao', CONTA, SERVIDOR)
    expect(html).toContain('aria-label="Suspender Bia"')
    expect(html).not.toContain('aria-label="Apagar a conta de Bia"')
    expect(html).toContain('aria-label="Devolver o acesso de Caio"')
    expect(html).toContain('aria-label="Apagar a conta de Caio"')
    expect(html).not.toMatch(/aria-label="[^"]*Ana Lima"/)
    expect(textoDe(html)).toContain('Só quem está aqui consegue criar conta.')
  })
  it('Administração: tirar um convite pergunta antes, porque convidar de novo manda outro e-mail', () => {
    const html = aba('administracao', CONTA, SERVIDOR)
    expect(html).toContain('aria-label="Tirar o convite de leo@exemplo.com"')
    expect(ler('administracao.jsx')).toMatch(/<Confirmar pergunta="Tirar este convite\?"[^>]*\s+onSim=\{\(\) => agir\('\/api\/admin\/convidar', \{ email: c\.email, vale: false \}/)
  })
  it('Sobre: o link da AZAY tem 44 px de área de toque no telefone, para os dois lados', () => {
    const regra = /\.p-perguntas\.estreita \.aj-fora \{([^}]*)\}/.exec(ler('estilo.css'))[1]
    for (const lado of ['width', 'height']) expect(Number(new RegExp(`min-${lado}: (\\d+)px`).exec(regra)[1]), lado).toBeGreaterThanOrEqual(44)
  })
  it('Aparência: seis cores, uma marcada, só ela no caminho do Tab', () => {
    const html = aba('aparencia')
    expect(html.match(/role="radio"/g)).toHaveLength(6)
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1)
    expect(html.match(/tabindex="0"/gi)).toHaveLength(1)
  })
  it('Sobre: o histórico começa na versão de agora, e o número dela aparece uma vez', () => {
    expect(HISTORICO[0].versao).toBe(ZAY_HEALTH_VERSAO)
    const t = textoDe(aba('sobre'))
    expect(t.split(ZAY_HEALTH_VERSAO)).toHaveLength(2)
    expect(t).toContain('Ver a conta de hoje')
    expect(textoDe(aba('sobre', null, null, { dia: '2026-12-18' }))).toContain('Ver a conta de')
  })
})

describe('apagar uma conta', () => {
  it('só com o e-mail dela digitado inteiro; espaço e maiúscula do teclado não contam', () => {
    for (const bom of ['bia@exemplo.com', ' Bia@Exemplo.com ']) expect(podeApagar(bom, 'bia@exemplo.com'), bom).toBe(true)
    for (const nao of ['', ' ', 'bia', 'bia@exemplo.co', 'ana@exemplo.com', null, undefined]) expect(podeApagar(nao, 'bia@exemplo.com'), String(nao)).toBe(false)
  })
  it('sem saber de quem é a conta, nada se apaga', () => {
    for (const email of ['', null, undefined]) expect(podeApagar('', email), String(email)).toBe(false)
  })
  it('quem desiste no cadastro lê sobre as cópias de segurança a mesma frase do termo, que ele acabou de ler', () => {
    const frase = 'As cópias de segurança vencem depois, no prazo de quem administra o servidor.'
    expect(ler('../entrada/termo.jsx')).toContain(frase)
    expect(ler('../entrada/cadastro.jsx')).toContain(`foiEmbora('A conta foi apagada. ${frase}')`)
  })
  it('a própria e a de outra pessoa nascem com o botão desligado, e o que vai ao servidor é o que foi digitado', () => {
    const desligado = nome => new RegExp(`<button type="submit"[^>]*disabled=""[^>]*><span>${nome}</span>`)
    expect(aba('conta', CONTA)).toMatch(desligado('Apagar a minha conta'))
    tela.e = fazerEstado({ n: 3 })
    expect(renderToString(ajustes.janelas.apagarPessoa({ nome: 'Caio', email: 'caio@exemplo.com' }).corpo)).toMatch(desligado('Apagar para sempre'))
    expect(ler('comum.jsx')).toMatch(/if \(confere && !s\.indo\) rodar\(\(\) => apagar\(digitado\)/)
    expect(ler('janelas.jsx')).toMatch(/apagar = async confirma => \{\s+await postar\('\/api\/admin\/apagar', \{ email, confirma \}\)/)
  })
})

describe('a resposta demora', () => {
  /** Desenha a janela `tipo`, que é a de número 4, e devolve os props do que `qual` escolher. */
  const props = (tipo, dados, qual) => {
    tela.e = fazerEstado({ n: 3 })
    tela.janela = { tipo, n: 4 }
    renderToString(ajustes.janelas[tipo]({ n: 4, ...dados }).corpo)
    return desenhados.findLast(([t, p]) => qual(t, p))[1]
  }
  /** Um servidor que só responde quando mandam. */
  const segurar = resposta => {
    let soltar
    rede.postar = vi.fn(() => new Promise(ok => { soltar = () => ok(resposta) }))
    rede.pegar = async () => CONTA
    return () => soltar()
  }
  const trocarEmail = () => {
    guardarRascunho('trocar-email', { novo: 'ana.nova@exemplo.com', pediu: true })
    return props('trocarEmail', {}, (t, p) => t === 'form' && p.onSubmit)
  }
  const enviar = f => f.onSubmit({ preventDefault() {} })
  const fechou = () => chamadas.filter(c => c[0] === 'fechar').length
  it('trocar o e-mail fecha a sua janela, e não a que a pessoa abriu enquanto esperava', async () => {
    for (const [aberta, fechadas] of [[{ tipo: 'trocarEmail', n: 4 }, 1], [{ tipo: 'refeicao', n: 5 }, 0], [null, 0]]) {
      chamadas.length = 0
      const soltar = segurar({ email: 'ana.nova@exemplo.com' })
      const indo = enviar(trocarEmail())
      tela.janela = aberta
      soltar()
      await indo
      expect(fechou(), String(aberta && aberta.tipo)).toBe(fechadas)
      expect(chamadas).toContainEqual(['avisar', 'E-mail trocado. Na próxima vez, entre com o novo.'])
    }
  })
  it('apagar a conta de outra pessoa também', async () => {
    for (const [aberta, fechadas] of [[{ tipo: 'apagarPessoa', n: 4 }, 1], [{ tipo: 'refeicao', n: 5 }, 0]]) {
      chamadas.length = 0
      const soltar = segurar({ ok: true })
      const indo = props('apagarPessoa', { nome: 'Caio', email: 'caio@exemplo.com' }, (_, p) => p.apagar).apagar('caio@exemplo.com')
      tela.janela = aberta
      soltar()
      await indo
      expect(fechou(), aberta.tipo).toBe(fechadas)
    }
  })
  it('Enter duas vezes manda uma vez só', async () => {
    const soltar = segurar({ email: 'ana.nova@exemplo.com' })
    const f = trocarEmail()
    const indo = [enviar(f), enviar(f)]
    soltar()
    await Promise.all(indo)
    expect(rede.postar).toHaveBeenCalledTimes(1)
  })
})

describe('o que o servidor recusou num formulário', () => {
  it('sai da tela quando a pessoa mexe no que foi recusado, em todo formulário desta área e das telas de entrada', () => {
    for (const f of ['administracao.jsx', 'comum.jsx', 'janelas.jsx', '../entrada/entrar.jsx', '../entrada/codigo.jsx', '../entrada/cadastro.jsx']) {
      const fonte = ler(f)
      expect(fonte, f).toMatch(/\[s, rodar, limpar\] = useAcao\(\)/)
      expect(fonte.match(/limpar\(\)/g).length, f).toBeGreaterThan(0)
    }
  })
  it('a recusa do convite não acusa o e-mail: só o que se confere aqui marca o campo', () => {
    expect(ler('administracao.jsx')).toContain('<Campo rotulo="E-mail da pessoa" erro={falta}>')
  })
})

describe('a regra de areas/index.js', () => {
  it('nenhuma área importa de dentro de outra, e de fora só se entra pelas três portas que o comentário diz', () => {
    const src = join(import.meta.dirname, '..', 'src')
    const portas = []
    for (const f of readdirSync(src, { recursive: true }).map(String).filter(x => /\.jsx?$/.test(x))) {
      const [, , area] = f.startsWith(join('interface', 'areas') + sep) ? f.split(sep) : []
      if (area === 'index.js') continue
      for (const [, de] of readFileSync(join(src, f), 'utf8').matchAll(/(?:from|import) '(\.[^']+)'/g)) {
        const alvo = join(f, '..', de).split(sep)
        if (alvo[1] !== 'areas' || alvo[2] === 'index.js' || alvo[2] === area) continue
        portas.push(`${f.split(sep).join('/')} > ${alvo.slice(2).join('/')}`)
      }
    }
    expect(portas.sort()).toEqual(['interface/index.jsx > conversa/perguntar.jsx', 'main.jsx > entrada/index.jsx', 'main.jsx > iphone/primeiros.jsx'])
  })
})

describe('ler e gravar', () => {
  it('a resposta que chega depois de a pessoa trocar não entra na tela', async () => {
    rede.pegar = async () => { sessao.pessoa = { etiqueta: 'outra' }; return CONTA }
    await lidos.lerConta()
    expect(chamadas).toEqual([])
    sessao.pessoa = { etiqueta: 'ana' }
    rede.pegar = async () => CONTA
    await lidos.lerConta()
    expect(chamadas).toEqual([['sub', 'conta', { lido: CONTA }]])
  })
  it('login antigo abre a janela que explica; outra recusa vira aviso', () => {
    lidos.recusou(Object.assign(new Error('entre de novo'), { motivo: 'entre-de-novo' }), 'baixar tudo')
    lidos.recusou(new Error('o disco está cheio'))
    expect(chamadas).toEqual([['abrir', 'entrarDeNovo', { para: 'baixar tudo', empilha: false }], ['avisar', 'O disco está cheio.', { erro: true }]])
    expect(() => lidos.loginAntigo('x')(new Error('outro'))).toThrow('outro')
  })
  it('"entre de novo" fica no lugar da janela que pediu; por cima de outra que a pessoa abriu enquanto esperava', () => {
    const recusa = Object.assign(new Error('entre de novo'), { motivo: 'entre-de-novo' })
    tela.janela = { tipo: 'trocarEmail', n: 4 }
    expect(lidos.loginAntigo('trocar o e-mail', 4)(recusa)).toBe(null)
    tela.janela = { tipo: 'refeicao', n: 5 }
    lidos.loginAntigo('trocar o e-mail', 4)(recusa)
    expect(chamadas.map(c => c[2].empilha)).toEqual([false, true])
  })
  it('a janela da chave não fecha sem querer: nem com Esc, nem com o voltar do telefone, e não toma o lugar de outra janela', () => {
    expect(ajustes.janelas.chaveUnica({ titulo: 'A chave', onde: 'aqui', chave: 'abc' }).presa).toBe(true)
    // o voltar só respeita o que vai nos dados da janela
    for (const f of ['administracao.jsx', 'conta.jsx']) {
      const abre = ler(f).split('\n').filter(l => l.includes("acoes.abrir('chaveUnica'"))
      expect(abre, f).toHaveLength(1)
      expect(abre[0], f).toContain('presa: true, empilha: true')
    }
  })
})

describe('a recusa que chega com a janela já fechada', () => {
  it('vai no recado de quem pediu; trocou de conta ou saiu no meio, não vai para ninguém', async () => {
    const { recusaSemJanela, SEM_REDE } = await import('../src/interface/acao.js')
    const { CONTA_MUDOU } = await import('../src/nucleo/ponte.js')
    tela.e = fazerEstado()
    recusaSemJanela(new Error('esse e-mail já é de outra conta'), 'ana')
    recusaSemJanela(new TypeError('Failed to fetch'), 'ana')
    expect(chamadas).toEqual([['avisar', 'Esse e-mail já é de outra conta.', { erro: true }], ['avisar', SEM_REDE, { erro: true }]])
    chamadas.length = 0
    recusaSemJanela(Object.assign(new Error('a conta mudou no meio do pedido'), { motivo: CONTA_MUDOU }), 'ana')
    recusaSemJanela(new Error('não deu'), 'bia')
    recusaSemJanela(new Error('não deu'), '')
    expect(chamadas).toEqual([])
  })
})
