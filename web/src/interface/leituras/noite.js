// A NOITE DO DIA, antes de qualquer conta: houve relógio, houve só o iPhone "na cama", ou não houve nada?
import { dasHoras, duracaoH, hora, ok, ultimo } from './base.js'

/** → { estado: 'relogio' | 'na-cama' | 'nao-chegou' | 'sem', noite, valorTxt, un, horario, frase } */
export function noiteDoDia(e, dia = e.dia) {
  const n = e.noites[dia]
  if (n) {
    const horario = `${hora(n.inicio)} a ${hora(n.fim)}`
    if (!n.soNaCama) return { estado: 'relogio', noite: n, valorTxt: duracaoH(n.dormidoH), un: 'dormido', horario, frase: '' }
    return {
      estado: 'na-cama', noite: n, valorTxt: ok(n.naCamaH) ? duracaoH(n.naCamaH) : '—', un: 'na cama', horario,
      frase: `Só o horário na cama do iPhone, ${dasHoras(hora(n.inicio), hora(n.fim))}. Sem fases, a noite fica fora da nota.`,
    }
  }
  if (!Object.keys(e.noites).length) {
    return { estado: 'sem', noite: null, valorTxt: '—', un: '', horario: '', frase: 'Ainda não chegou nenhuma noite do relógio. Quem dorme com ele no pulso vê a noite aqui.' }
  }
  const esperando = ultimo({ ...e, dia })
  return {
    estado: esperando ? 'nao-chegou' : 'sem', noite: null, valorTxt: '—', un: '', horario: '',
    frase: esperando
      ? 'A noite ainda não chegou do iPhone. Com ele desbloqueado, o Health Auto Export manda no próximo envio.'
      : 'O relógio não registrou sono que terminasse neste dia.',
  }
}
