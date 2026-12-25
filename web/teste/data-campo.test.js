import { describe, expect, it } from 'vitest'
import { digitar as tecla, isoDoTexto, mascarar, textoDe } from '../src/nucleo/data-campo.js'

describe('campo de data', () => {
  it('põe as barras enquanto se digita, e deixa apagar', () => {
    const passo = [['3', '3'], ['31', '31'], ['311', '31/1'], ['31/12', '31/12'], ['31/121', '31/12/1'], ['31121990', '31/12/1990'], ['31/1', '31/1'], ['31/', '31'],
      ['311219905', '31/12/1990'], ['abc', '']]
    for (const [digitado, fica] of passo) expect(mascarar(digitado), digitado).toBe(fica)
  })
  it('aceita um algarismo só, outros separadores e o que o navegador preenche', () => {
    for (const v of ['1/5/1990', '1-5-1990', '1.5.1990', '01051990', '1990-05-01']) expect(mascarar(v), v).toBe('01/05/1990')
  })
  /** Cada passo é o que a tecla deixou no campo, com | no cursor (sem ele, no fim); devolve o que o campo mostra no fim. */
  const digitar = (antes, ...passos) => passos.reduce((valor, t) => tecla(t.replace('|', ''), valor, t.includes('|') ? t.indexOf('|') : t.length)[0], antes)
  /** O campo inteiro: `x|y` é o cursor, `x[y]z` a seleção. Letra, '<' (Backspace) ou '>' (Delete), uma por vez; colar é uma lista com o texto. Um número na lista leva o cursor a esse lugar. */
  function campo(inicio, teclas) {
    let recusou = null                                       // onde ficou o cursor do algarismo que não coube
    let [valor, a, b] = [inicio.replace(/[|[\]]/g, ''), inicio.search(/[|[]/), inicio.includes('[') ? inicio.indexOf(']') - 1 : inicio.indexOf('|')]
    for (const t of teclas) {
      if (typeof t === 'number') { a = b = t; continue }
      if (a === b && t === '<') a = Math.max(0, a - 1)
      if (a === b && t === '>') b += 1
      const texto = /[<>]/.test(t) ? '' : t
      const novo = valor.slice(0, a) + texto + valor.slice(b)
      b = undefined
      if (novo !== valor) {
        const cursor = a + texto.length
        const antes = valor;
        const nesteLugar = recusou === cursor - 1;                                      // como em interface/campo-data.jsx
        [valor, a, b] = tecla(novo, antes, cursor, nesteLugar)
        recusou = valor === antes && (/\d/.test(novo[cursor - 1]) || nesteLugar) ? a : null
      }
      b ??= a
    }
    return a === b ? `${valor.slice(0, a)}|${valor.slice(a)}` : `${valor.slice(0, a)}[${valor.slice(a, b)}]${valor.slice(b)}`
  }
  it('consertar um pedaço não mexe nos outros, nem no meio do caminho', () => {
    expect(digitar('20/12/2026', '1/12/2026')).toBe('1/12/2026')
    expect(digitar('20/12/2026', '1/12/2026', '19/12/2026')).toBe('19/12/2026')        // selecionou o 20 e escreveu 19
    expect(digitar('20/12/2026', '20/1/2026', '20/11/2026')).toBe('20/11/2026')
    expect(digitar('20/12/2026', '0/12/2026', '10/12/2026')).toBe('10/12/2026')        // apagou o 2 e escreveu 1
    expect(digitar('20/12/2026', '2/12/2026', '/12/2026', '1/12/2026', '19/12/2026')).toBe('19/12/2026')
    expect(digitar('20/12/2026', '20/12/2', '20/12/20', '20/12/202', '20/12/2025')).toBe('20/12/2025')
    expect(digitar('20/12', '1/12', '19/12', '19/122')).toBe('19/12/2')               // antes de chegar ao ano
    for (const v of ['1/12/2026', '20/1/2026', '/12/2026', '20//2026']) expect(isoDoTexto(v), v).toBe('')
  })
  it('um número a mais no meio não entra, e a barra apagada volta: nada se empurra para virar outra data', () => {
    expect(digitar('20/1/2026', '201|/1/2026')).toBe('20/1/2026')
    expect(digitar('20/12/202', '20/121|/202')).toBe('20/12/202')
    expect(digitar('20/12/2026', '20|12/2026')).toBe('20/12/2026')
    expect(digitar('/12/202', '/12/2025')).toBe('/12/2025')
  })
  it('além de oito números nada muda, e o cursor fica onde estava', () => {
    for (const inicio of ['|20/12/2026', '2|0/12/2026', '20|/12/2026', '20/12/|2026', '20/12/20|26', '20/12/2026|']) expect(campo(inicio, '55'), inicio).toBe(inicio)
    expect(campo('|', '191220265')).toBe('19/12/2026|')
  })
  it('apagar ou trocar o dia e o mês juntos deixa o ano no lugar', () => {
    expect(campo('20/12|/2026', '<<<')).toBe('20|//2026')                            // passa pela barra, que volta
    expect(campo('20/12|/2026', '<<<<<<')).toBe('|//2026')
    expect(campo('|20/12/2026', '>>>')).toBe('|/12/2026')
    expect(campo('20/12/|2026', '<')).toBe('20/12|/2026')
    for (const inicio of ['[20/12]/2026', '[20/12/]2026', '|//2026']) expect(campo(inicio, '1911'), inicio).toBe('19/11|/2026')
    expect(campo('[20/12]/2026', '19/11')).toBe('19/11|/2026')
    expect(campo('[20/]12/2026', '19')).toBe('19|/12/2026')
    expect(campo('[20/12]/2026', '191')).toBe('19/1|/2026')
    expect(campo('[20]/12', '19')).toBe('19|/12')
    expect(campo('20/[12/2026]', '112025')).toBe('20/11/2025|')                      // a seleção vai até o fim: é escrever do começo
    expect(campo('2|0', '5')).toBe('25/0|')                                          // sem barra ainda não há pedaço para guardar
  })
  it('escrever a barra passa ao pedaço seguinte, já selecionado: dá para trocar a data toda por cima do dia', () => {
    expect(campo('[20]/12/2026', '5/')).toBe('5/[12]/2026')
    expect(campo('[20]/12/2026', '5/11/')).toBe('5/11/[2026]')
    for (const separa of ['/', '-', '.']) expect(campo('[20]/12/2026', `5${separa}11${separa}2025`), separa).toBe('05/11/2025|')
    expect(campo('[20/12]/2026', '1/5')).toBe('1/5|/2026')
    expect(['/', '//', '///'].map(b => campo('20|/12/2026', b))).toEqual(['20/[12]/2026', '20/12|/2026', '20/12/[2026]'])      // e andar não mexe em nada
    expect(campo('2|0/12/2026', '/')).toBe('2|0/12/2026')                            // no meio de um número ela não entra
  })
  it('a data inteira escrita ao lado do dia, sem selecionar nada, não troca só o mês e o ano', () => {
    expect(campo('20|/12/2026', '05/11/2025')).toBe('20|/12/2026')
    expect(campo('20|/12/2026', '5/')).toBe('20|/12/2026')
    expect(campo('2|/12/2026', '0/1')).toBe('20/1|/2026')                            // o que coube libera a barra
    expect(campo('20|/12/2026', ['1', 5, ...'/2025'])).toBe('20/12/2025|')           // e ir para outro lugar também
  })
  it('colar: os espaços em volta não comem o ano, e o que não é data não estraga a que está lá', () => {
    for (const t of ['19/12/2026', ' 19/12/2026', '19/12/2026 ', '\n19/12/2026\n', '  19122026', ' 2026-12-19 ', '19-12-2026', '19/12/2026 às 10:30'])
      for (const inicio of ['|', '[20/12/2026]']) expect(campo(inicio, [t]), JSON.stringify([t, inicio])).toBe('19/12/2026|')
    for (const t of ['1911', '19/11', '19-11', ' 19/11 ']) expect(campo('[20/12]/2026', [t]), t).toBe('19/11|/2026')
    for (const t of ['abc', '////', '<b>x</b>', '99999999999', '19/12/2026', 'x'.repeat(5000)]) expect(campo('20/1|2/2026', [t]), t.slice(0, 20)).toBe('20/1|2/2026')
    for (const t of ['abc', '////', '<b>x</b>']) expect(campo('[20/12/2026]', [t]), t).toBe('|')
  })
  it('apagar do fim para o começo esvazia', () => {
    expect(digitar('31/12/1990', '31/12/199', '31/12/19', '31/12/1', '31/12/', '31/12', '31/1', '31/', '3', '')).toBe('')
  })
  it('só vira data quando a data existe e cabe no limite', () => {
    expect(isoDoTexto('29/02/1988')).toBe('1988-02-29')
    for (const v of ['', '29/02/1990', '31/04/1990', '00/01/1990', '10/13/1990', '31/12/199']) expect(isoDoTexto(v), v).toBe('')
    expect(isoDoTexto('31/12/1919', '1920-01-01', '2026-12-15')).toBe('')
    expect(isoDoTexto('16/12/2026', '1920-01-01', '2026-12-15')).toBe('')
    expect(isoDoTexto('15/12/2026', '1920-01-01', '2026-12-15')).toBe('2026-12-15')
  })
  it('vai e volta', () => { expect(isoDoTexto(textoDe('1975-07-04'))).toBe('1975-07-04'); expect(textoDe('lixo')).toBe('') })
})

it('nenhum campo de data do navegador sobrou nas telas', async () => {
  const { readFileSync, readdirSync } = await import('node:fs')
  const { join } = await import('node:path')
  const src = join(import.meta.dirname, '..', 'src')
  for (const f of readdirSync(src, { recursive: true }).filter(x => x.endsWith('.jsx'))) expect(readFileSync(join(src, f), 'utf8'), f).not.toMatch(/type="date"/)
})
