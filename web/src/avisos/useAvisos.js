// O gancho da tela Avisos. ESTE ARQUIVO É IGUAL EM TODOS OS APPS ZAY: a tela de cada app (com as peças dela) só desenha o
// que ele entrega. { estado, erro, ocupado, ligar, desligar, desligarOutro, mudar, testar, recarregar, recado }
// `app` é o nome do app, para as frases: useAvisos('Zay Exemplo'). `erro` e `recado` já vêm como texto para a pessoa.
import { useCallback, useEffect, useRef, useState } from 'react'
import * as avisos from './avisos.js'

export function useAvisos(app) {
  const [estado, setEstado] = useState(null)
  const [erro, setErro] = useState('')
  const [recado, setRecado] = useState('')
  const [ocupado, setOcupado] = useState('')
  const vivo = useRef(true)
  useEffect(() => { vivo.current = true; return () => { vivo.current = false } }, [])

  const fazer = useCallback(async (nome, acao) => {
    setOcupado(nome); setErro(''); setRecado('')
    try {
      const r = await acao()
      if (!vivo.current) return null
      if (r && r.estado) { setEstado(r.estado); return r }
      if (r) setEstado(r)
      return r
    } catch (e) {
      if (vivo.current) setErro(e instanceof avisos.ErroAvisos ? avisos.frase(e.motivo, app) : (e && e.message) || avisos.frase('falhou', app))
      return null
    } finally { if (vivo.current) setOcupado('') }
  }, [app])

  const recarregar = useCallback(() => fazer('lendo', avisos.ler), [fazer])
  useEffect(() => { recarregar() }, [recarregar])

  return {
    estado, erro, recado, ocupado,
    recarregar,
    /* chame direto do onClick: o pedido de permissão do iPhone só aparece dentro do toque */
    ligar: () => fazer('ligando', avisos.ligar),
    desligar: () => fazer('desligando', avisos.desligar),
    desligarOutro: id => fazer(`desligando:${id}`, () => avisos.desligarOutro(id)),
    mudar: preferencias => fazer('gravando', () => avisos.mudar(preferencias)),
    testar: async () => {
      const r = await fazer('testando', avisos.testar)
      if (r && vivo.current) setRecado(r.enviados ? 'Teste enviado. Ele chega em alguns segundos.' : 'O teste não saiu: o serviço de avisos do aparelho não respondeu. Tente de novo.')
      return r
    },
  }
}
