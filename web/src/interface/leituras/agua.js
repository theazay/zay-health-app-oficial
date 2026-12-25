// A ÁGUA DO DIA: meta, quanto já foi e o ritmo. Fica no dia do DIÁRIO (`diaD`), que é o do calendário quando se olha "hoje":
// o relógio pode ainda não ter mandado nada de hoje, mas o copo que se bebe agora é de hoje.
import { aguaDoDia, janelaDoDia, litros, metaAgua, ritmoAgua } from './base.js'

export function agua(e) {
  const dia = e.diaD
  const meta = metaAgua(e.diario.metas, e.dados, dia, e.dias)
  const { ml, lista } = aguaDoDia(e.diario, dia)
  const janela = janelaDoDia(e.noites, dia)
  const ritmo = e.agoraMin === null ? null : ritmoAgua(meta.metaMl, ml, e.agoraMin, janela)
  const fr = meta.metaMl ? ml / meta.metaMl : 0
  const batida = ml >= meta.metaMl
  const atras = !!ritmo && ritmo.faltaAgoraMl >= 250
  return { dia, meta, ml, lista, fr, janela, ritmo, batida, atras, falta: Math.max(0, meta.metaMl - ml), metaTxt: litros(meta.metaMl) }
}
