import { describe, expect, it } from 'vitest'
import { isoDoTexto, mascarar, textoDe } from '../src/nucleo/data-campo.js'

describe('campo de data', () => {
  it('põe as barras enquanto se digita, e deixa apagar', () => {
    const passo = [['3', '3'], ['31', '31'], ['311', '31/1'], ['31/12', '31/12'], ['31/121', '31/12/1'], ['31121990', '31/12/1990'], ['31/1', '31/1'], ['31/', '31'],
      ['311219905', '31/12/1990'], ['abc', '']]
    for (const [digitado, fica] of passo) expect(mascarar(digitado), digitado).toBe(fica)
  })
  it('aceita um algarismo só, outros separadores e o que o navegador preenche', () => {
    for (const v of ['1/5/1990', '1-5-1990', '1.5.1990', '01051990', '1990-05-01']) expect(mascarar(v), v).toBe('01/05/1990')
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
