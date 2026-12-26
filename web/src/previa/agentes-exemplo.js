// DADOS INVENTADOS para a prévia do painel de conversa (previa-conversa.html). Nada aqui é de pessoa nenhuma.
// As formas são as do motor comum (GET /api/agentes). No app de verdade tudo isto chega pelo servidor; aqui é só para desenhar.
const n = (rotulo, min, max, padrao) => ({ tipo: 'inteiro', rotulo, min, max, padrao })

export const CATALOGO = {
  icones: ['sono', 'gota', 'coracao', 'treinos', 'atividade', 'hrv', 'balanca', 'habitos', 'tendencias', 'calendario'],
  telas: { sono: 'Sono', treinos: 'Treinos', alimentacao: 'Alimentação', coracao: 'Coração', habitos: 'Hábitos' },
  consultas: {
    sono: { nome: 'Sono', descricao: 'Horas dormidas, sono profundo e REM, e a regularidade da hora de deitar.', params: { dias: n('Quantos dias olhar', 3, 28, 7) } },
    treinos: { nome: 'Treinos', descricao: 'Quantos treinos, minutos, calorias e distância, por tipo de treino.', params: { dias: n('Quantos dias olhar', 3, 28, 7) } },
    agua: { nome: 'Água', descricao: 'Quanto você bebeu hoje, a meta, e os dias anteriores.', params: { dias: n('Quantos dias anteriores olhar', 1, 14, 7) } },
    recuperacao: { nome: 'Recuperação', descricao: 'HRV e coração em repouso contra o seu normal, e o exercício da semana contra o seu costume.', params: {} },
    peso: { nome: 'Peso', descricao: 'O primeiro e o último peso do período e para onde ele está indo.', params: { dias: n('Quantos dias olhar', 14, 180, 30) } },
    atividade: { nome: 'Movimento', descricao: 'Passos, minutos de exercício e calorias ativas, e quanto já fez nesta semana.', params: { dias: n('Quantos dias olhar', 3, 28, 7) } },
    treino_a_treino: { nome: 'Treino a treino', descricao: 'Cada treino do período: dia, hora, tipo, tempo, distância, ritmo, calorias, batimentos, subida e esforço. O mais novo já vem comparado com os anteriores iguais a ele.', params: { dias: n('Quantos dias olhar', 1, 28, 14) } },
    noite_a_noite: { nome: 'Noite a noite', descricao: 'Cada noite do período: a hora de deitar e de acordar, o tempo dormido, o profundo, o REM e o acordado.', params: { dias: n('Quantos dias olhar', 1, 28, 7) } },
    coracao_dia_a_dia: { nome: 'Coração dia a dia', descricao: 'Em cada dia: HRV, batimento em repouso, oxigênio e respiração. Traz também as últimas medidas de VO₂ máx.', params: { dias: n('Quantos dias olhar', 1, 28, 7) } },
    movimento_dia_a_dia: { nome: 'Movimento dia a dia', descricao: 'Em cada dia: passos, minutos de exercício e calorias ativas.', params: { dias: n('Quantos dias olhar', 1, 28, 7) } },
    agua_dia_a_dia: { nome: 'Água dia a dia', descricao: 'Em cada dia com registro: quanto você bebeu.', params: { dias: n('Quantos dias olhar', 1, 28, 7) } },
    comida_dia_a_dia: { nome: 'Comida dia a dia', descricao: 'Em cada dia com alimentos detalhados: calorias, proteína, carboidrato e gordura. Nunca o que você escreveu.', params: { dias: n('Quantos dias olhar', 1, 28, 7) } },
    pesagens: { nome: 'Cada pesagem', descricao: 'Cada peso medido no período, com o dia.', params: { dias: n('Quantos dias olhar', 1, 180, 30) } },
  },
  condicoes: {
    agua_abaixo: { nome: 'Água abaixo da meta', descricao: 'Avisa se, na hora combinada, você bebeu menos que uma parte da meta do dia.', params: { percentual: n('Parte da meta que já devia ter bebido (%)', 10, 100, 50) } },
    exercicio_semana_abaixo: { nome: 'Exercício da semana abaixo da meta', descricao: 'Avisa se os minutos de exercício da semana (segunda a domingo) ainda não chegaram à meta.', params: { minutos: n('Meta de minutos na semana', 30, 1000, 150) } },
    recuperacao_baixa: { nome: 'Corpo pedindo descanso', descricao: 'Avisa se a HRV caiu ou o coração em repouso subiu em relação ao seu normal dos últimos 28 dias.', params: { queda: n('Queda da HRV que já avisa (%)', 5, 50, 15) } },
    sono_curto: { nome: 'Sono curto', descricao: 'Avisa se a média das últimas noites ficou abaixo de um tempo.', params: { noites: n('Quantas noites olhar', 2, 7, 3), minutos: n('Tempo mínimo de sono (minutos)', 240, 540, 390) } },
  },
  modelos: [
    { id: 'resumo-da-semana', nome: 'Resumo da semana', icone: 'sono', descricao: 'Todo domingo à noite: sono e treinos da semana, contra a anterior.',
      instrucao: 'Resuma a minha semana: quanto dormi em média, se a hora de deitar foi regular, quantos treinos e minutos fiz, e compare com a semana anterior. Termine com uma sugestão simples para a próxima semana.',
      consultas: [{ id: 'sono', params: { dias: 7 } }, { id: 'treinos', params: { dias: 7 } }, { id: 'recuperacao', params: {} }],
      quando: { tipo: 'semanal', dias: [0], hora: '20:00' }, condicao: null, avisar: 'sempre' },
    { id: 'agua-abaixo-da-meta', nome: 'Água abaixo da meta', icone: 'gota', descricao: 'Todo dia à tarde: avisa só se você bebeu menos da metade da meta.',
      instrucao: 'Diga quanto de água falta para a minha meta de hoje e em quantos copos de 250 ml isso dá até a noite.',
      consultas: [{ id: 'agua', params: { dias: 7 } }], quando: { tipo: 'diario', hora: '16:00' },
      condicao: { id: 'agua_abaixo', params: { percentual: 50 } }, avisar: 'so_se_importante' },
    { id: 'treino-contra-recuperacao', nome: 'Treino contra recuperação', icone: 'hrv', descricao: 'Toda manhã: avisa só quando o corpo dá sinal de cansaço.',
      instrucao: 'Olhe a minha recuperação de hoje contra o meu normal e o quanto treinei nos últimos dias. Diga se hoje é dia de treino forte, leve ou de descanso, e por quê.',
      consultas: [{ id: 'recuperacao', params: {} }, { id: 'sono', params: { dias: 3 } }, { id: 'treinos', params: { dias: 7 } }],
      quando: { tipo: 'diario', hora: '07:30' }, condicao: { id: 'recuperacao_baixa', params: { queda: 15 } }, avisar: 'so_se_importante' },
    { id: 'meta-da-semana', nome: 'Meta da semana', icone: 'atividade', descricao: 'Quinta à noite: avisa se o exercício da semana está abaixo da meta.',
      instrucao: 'Diga quantos minutos de exercício faltam para a minha meta da semana e como dividir o que falta nos dias que restam.',
      consultas: [{ id: 'atividade', params: { dias: 7 } }], quando: { tipo: 'semanal', dias: [4], hora: '19:00' },
      condicao: { id: 'exercicio_semana_abaixo', params: { minutos: 150 } }, avisar: 'so_se_importante' },
  ],
}

export const AGORA = new Date(2026, 11, 17, 15, 20)            // quinta-feira, 17/12/2026, 15:20

const modelo = id => CATALOGO.modelos.find(m => m.id === id)
const doModelo = (id, mais) => { const { descricao, ...m } = modelo(id); return { ...m, modelo: id, revisao: 1, criadoEm: '2026-12-01T12:00:00Z', pausadoPor: null, ...mais } }

export const AGENTES = [
  doModelo('agua-abaixo-da-meta', { id: 'a1', ativo: true, uso: { execucoes: 12, tokens: 8421 } }),
  doModelo('resumo-da-semana', { id: 'a2', ativo: true, uso: { execucoes: 2, tokens: 3960 } }),
  { id: 'a3', nome: 'Dormi pouco?', icone: 'calendario', modelo: null, revisao: 3, criadoEm: '2026-12-05T23:10:00Z', ativo: false, pausadoPor: 'falhas',
    instrucao: 'Se eu dormi menos de seis horas e meia nas últimas três noites, me lembre de deitar mais cedo hoje.',
    consultas: [{ id: 'sono', params: { dias: 3 } }], quando: { tipo: 'diario', hora: '21:00' },
    condicao: { id: 'sono_curto', params: { noites: 3, minutos: 390 } }, avisar: 'so_se_importante', uso: { execucoes: 5, tokens: 640 } },
]

const recado = (id, agente, fim, situacao, lida, texto, telas = [], titulo = '') => {
  const a = AGENTES.find(x => x.id === agente)
  return { id, de: 'agente', agente, nome: a.nome, icone: a.icone, fim, situacao, lida, texto, telas, titulo, importante: situacao === 'ok' }
}

// a conversa, da mais antiga para a mais nova: o que a pessoa escreveu, o que o sistema respondeu e os recados assinados
export const CONVERSA = [
  recado('m1', 'a2', '2026-12-13T23:00:09Z', 'ok', true,
    'Na semana você dormiu 6h52 em média, 20 minutos a menos que na anterior, e a hora de deitar variou 48 minutos. Foram 3 treinos e 120 minutos, o mesmo da semana passada. Para a próxima: tente deitar no mesmo horário nos dias de treino.', ['sono', 'treinos'], 'A sua semana'),
  { id: 'm2', de: 'pessoa', texto: 'e o sono profundo, como foi?' },
  { id: 'm3', de: 'sistema', texto: 'O sono profundo e o REM somaram 3h10 por noite em média, perto do seu costume. A noite mais curta teve 5h40.' },
  recado('m4', 'a3', '2026-12-15T00:00:11Z', 'falhou', true, 'A IA recusou a chave: confira em Ajustes > IA. Foi a terceira falha seguida, então pausei este agente.'),
  recado('m5', 'a1', '2026-12-16T19:00:04Z', 'ok', false,
    'Você bebeu 900 ml até agora, de uma meta de 2.500 ml. Faltam 1.600 ml: são pouco mais de 6 copos de 250 ml. Um copo por hora até as 21h fecha a meta sem pesar à noite.', ['alimentacao'], 'Faltam 1.600 ml de água'),
]

export const HISTORICO = [
  { id: 'e3', origem: 'agenda', fim: '2026-12-16T19:00:04Z', situacao: 'ok', texto: 'Você bebeu 900 ml até agora, de uma meta de 2.500 ml. Faltam 1.600 ml para hoje.' },
  { id: 'e2', origem: 'teste', fim: '2026-12-15T21:10:00Z', situacao: 'ok', texto: 'Você bebeu 1.100 ml até agora, de uma meta de 2.500 ml.' },
  { id: 'e1', origem: 'agenda', fim: '2026-12-15T19:00:02Z', situacao: 'nada', texto: 'Nada a avisar.' },
]

export const TESTE = { situacao: 'ok', texto: 'Exemplo de resposta: você bebeu 900 ml até agora, de uma meta de 2.500 ml. Faltam 1.600 ml para hoje.' }
export const RESPOSTA = 'Exemplo de resposta: nos últimos 7 dias você dormiu 6h52 em média, com 1 noite abaixo de 6 horas.'
