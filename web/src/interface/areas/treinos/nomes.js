// O NOME DE CADA TIPO DE TREINO, em português, pelo código do iPhone (HKWorkoutActivityType). O nome que vem junto do
// treino depende do idioma do aparelho ("Outdoor Run"), então ele só vale quando o código não diz nada.
import { TREINOS } from '../../leituras/base.js'

export const nomeDoTreino = t => TREINOS[Number(t.tipoCodigo)] || t.nome || 'Treino'
