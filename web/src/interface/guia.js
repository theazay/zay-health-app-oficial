// GUIA DAS MEDIDAS — "o que é isso?" em cada medida importante.
// Cada entrada: o que é (uma ou duas frases), como ler, e uma régua com faixas
// e valores de exemplo. Duas origens de faixa:
//   geral   — referência comum para adultos (fontes de saúde pública / sociedades médicas);
//   típico  — a referência da sua idade e sexo, onde ela existe (VO₂ máx); sem a data de nascimento vale a geral;
//   pessoal — feita do SEU normal (a faixa que a tela desenha: ver `corte` em leituras/medidas.js), para medidas
//             que variam tanto de pessoa para pessoa que uma régua geral enganaria (HRV, temperatura).
// Nada aqui é diagnóstico: a régua orienta, o médico decide.
//
// tom: 'bom' (luz do tema) · 'ok' (neutro) · 'atencao' (morno) · 'alto' (vermelho de estado)
// inclui: o próprio limite ainda é desta faixa ("até 70 dB é seguro"); sem isso, já é da seguinte ("95% a 100% é o normal")
// Valores na unidade CRUA do dado (eficiência é fração: 0.85 = 85%).

const z = (ate, nome, tom, inclui = false) => ({ ate, nome, tom, inclui })

/** Faixas a partir do seu normal: abaixo / normal / acima. */
function pessoal(base, { abaixo, acima, k = 1, nomes = ['abaixo do seu normal', 'seu normal', 'acima do seu normal'] }) {
  if (!base) return null
  const d = Math.max(base.desvio, 1e-6) * k
  return {
    dominio: [base.mediana - 3 * d, base.mediana + 3 * d],
    zonas: [z(base.mediana - d, nomes[0], abaixo), z(base.mediana + d, nomes[1], 'ok'), z(Infinity, nomes[2], acima)],
  }
}

export const GUIA = {
  nota: {
    oque: 'A nota do dia (0 a 100) é uma conta deste app: parte de 68 e soma ou tira pontos conforme a sua HRV, a FC em repouso e o sono da noite ficaram em relação ao SEU normal.',
    ler: ['75 ou mais: o corpo voltou bem, dá para puxar mais.', '55 a 74: dia comum.', 'Abaixo de 55: o corpo está pedindo calma (sono curto, HRV baixa ou FC alta).'],
    dominio: [20, 100],
    zonas: [z(55, 'pegue leve', 'atencao'), z(75, 'normal', 'ok'), z(Infinity, 'pronto', 'bom')],
  },
  vfc: {
    oque: 'HRV é a variação, em milissegundos, do tempo entre uma batida e outra. Um coração descansado não bate como metrônomo: varia mais. O Apple Watch mede o SDNN em leituras curtas ao longo do dia.',
    ler: ['Mais alta que o seu normal costuma acompanhar boa recuperação.', 'Vários dias abaixo do normal: cansaço, pouco sono, álcool, estresse ou o corpo combatendo algo.', 'Em adultos, 20 a 60 ms é comum no relógio; o que vale é você contra você.', 'Na idade biológica entra só a HRV da noite: por isso o número de lá pode ser outro.'],
    exemplo: 'Ex.: se o seu normal é 40 ms, 50 ms é um bom dia; 28 ms por três dias seguidos pede descanso.',
    pessoal: base => pessoal(base, { abaixo: 'atencao', acima: 'bom' }),
  },
  fcRepouso: {
    oque: 'Quantas vezes o coração bate por minuto quando você está parado há um tempo. É uma das medidas mais estáveis: muda devagar com o condicionamento.',
    ler: ['Mais baixa costuma indicar coração mais condicionado.', 'Subir 5 bpm ou mais sobre o seu normal por alguns dias: cansaço, pouco sono, álcool, calor ou começo de doença.', 'Acima de 100 bpm em repouso, se repetir, vale conversar com um médico.'],
    exemplo: 'Ex.: 58 bpm é ótimo; 72 bpm é comum; 90 bpm é alto para repouso.',
    dominio: [40, 110],
    zonas: [z(60, 'ótimo', 'bom'), z(70, 'bom', 'bom'), z(80, 'comum', 'ok'), z(100, 'alto', 'atencao', true), z(Infinity, 'muito alto', 'alto')],
  },
  fcCaminhada: {
    oque: 'A média de batimentos enquanto você caminha. Como o esforço é parecido todo dia, ela mostra o condicionamento: quanto mais em forma, mais baixa.',
    ler: ['Caindo com o tempo: o condicionamento está melhorando.', 'Subindo sem motivo (calor, ladeira, pressa): cansaço ou doença.'],
    exemplo: 'Ex.: 95 bpm caminhando é bom; 120 bpm é puxado para uma caminhada comum.',
    dominio: [70, 150],
    zonas: [z(100, 'bom', 'bom'), z(115, 'comum', 'ok'), z(Infinity, 'puxado', 'atencao')],
  },
  fcMin: {
    oque: 'A batida mais baixa do dia, quase sempre durante o sono. Fica abaixo da FC em repouso.',
    ler: ['Entre 40 e 60 bpm dormindo é comum em adultos.', 'Subindo várias noites seguidas: o corpo não descansou direito.'],
    dominio: [35, 90],
    zonas: [z(40, 'muito baixa', 'atencao'), z(60, 'comum dormindo', 'bom', true), z(70, 'alta', 'ok'), z(Infinity, 'bem alta', 'atencao')],
  },
  fcMed: {
    oque: 'A média de todas as batidas do dia, parado e em movimento. Sobe nos dias de treino e de correria; serve mais para comparar dias do que como meta.',
    ler: ['Compare com o seu normal: dia de treino puxa para cima, dia parado puxa para baixo.'],
  },
  fcMax: {
    oque: 'A batida mais alta do dia. Em treino forte chega perto do seu máximo (referência grosseira: 220 menos a idade).',
    ler: ['Picos altos em treino são esperados.', 'Picos altos parado, sem motivo, aparecem também como alerta de FC alta em Avisos do relógio.'],
  },
  respiracao: {
    oque: 'Quantas vezes por minuto você respira dormindo. É bem estável de uma noite para outra, por isso uma subida chama atenção.',
    ler: ['Em adultos, 12 a 20 respirações por minuto em repouso é o comum.', 'Subir 1 a 2 rpm sobre o seu normal por algumas noites costuma acompanhar febre, infecção ou noite ruim.'],
    exemplo: 'Ex.: 15 rpm é tranquilo; 22 rpm dormindo é alto.',
    dominio: [8, 28],
    zonas: [z(12, 'baixa', 'atencao'), z(20, 'comum', 'bom', true), z(24, 'alta', 'atencao'), z(Infinity, 'muito alta', 'alto')],
  },
  spo2: {
    oque: 'Oxigênio no sangue: quanto da hemoglobina está levando oxigênio. O relógio mede pelo pulso, quase sempre à noite; é uma estimativa, não um oxímetro de hospital.',
    ler: ['95% a 100% é o normal.', '90% a 94% merece atenção se repetir (pode ser leitura ruim do relógio também).', 'Abaixo de 90% com frequência: converse com um médico.'],
    exemplo: 'Ex.: 97% é ótimo; 93% numa noite isolada não preocupa; 88% várias noites, sim.',
    dominio: [85, 100],
    zonas: [z(90, 'baixo', 'alto'), z(95, 'atenção', 'atencao'), z(Infinity, 'normal', 'bom')],
  },
  tempPulso: {
    oque: 'A temperatura da pele do pulso durante o sono. O número em si varia de pessoa para pessoa; o que conta é o quanto ela se afasta do SEU normal.',
    ler: ['Pequenas diferenças de uma noite para outra são comuns: a faixa do seu normal é o quanto a sua costuma variar.', 'Mais de 0,5 °C acima do normal: febre começando, álcool, quarto quente ou ciclo hormonal.', 'Bem abaixo do normal costuma ser quarto frio ou braço para fora da coberta.'],
    exemplo: 'Ex.: se o seu normal é 35,4 °C, 35,5 °C é comum; 36,1 °C chama atenção.',
    // a faixa do meio é a mesma da tela; "bem mais quente" começa sempre depois dela, também em quem varia muito
    pessoal: base => {
      if (!base) return null
      const { mediana: m, desvio: d } = base
      const quente = Math.max(0.6, d + 0.3)
      return {
        dominio: [m - Math.max(1, d + 0.5), m + quente + 0.6],
        zonas: [z(m - d, 'mais fria', 'atencao'), z(m + d, 'seu normal', 'bom'), z(m + quente, 'mais quente', 'atencao'), z(Infinity, 'bem mais quente', 'alto')],
      }
    },
  },
  disturbiosResp: {
    oque: 'Quantas vezes por hora de sono a respiração foi interrompida ou ficou rasa, pelo que o relógio percebe no movimento do pulso. É a mesma ideia do índice usado em exames de sono.',
    ler: ['Abaixo de 5 por hora é o comum.', 'Entre 5 e 15 por hora, com frequência, merece atenção.', 'Acima de 15 por hora de forma repetida: vale conversar com um médico sobre apneia do sono.'],
    exemplo: 'Ex.: 2/h é tranquilo; 12/h todas as noites é motivo para investigar.',
    dominio: [0, 30],
    zonas: [z(5, 'comum', 'bom'), z(15, 'atenção', 'atencao', true), z(Infinity, 'alto', 'alto')],
  },
  dormidoH: {
    oque: 'Quanto tempo você dormiu de fato (sem contar o tempo acordado na cama).',
    ler: ['Adultos precisam de 7 a 9 horas.', 'Menos de 6 horas com frequência pesa na HRV, no humor e na fome.'],
    exemplo: 'Ex.: 7h30 é bom; 5h40 é pouco.',
    dominio: [3, 11],
    zonas: [z(6, 'pouco', 'atencao'), z(7, 'curto', 'ok'), z(9, 'bom', 'bom', true), z(Infinity, 'longo', 'ok')],
  },
  reparadorH: {
    oque: 'Soma do sono profundo (o que recupera o corpo) com o REM (o dos sonhos, que ajuda memória e humor). As fases são estimadas pelo relógio.',
    ler: ['Numa noite de 7 a 8 horas, 2 a 3 horas somadas é o comum.', 'Álcool e dormir tarde costumam roubar profundo e REM.'],
    exemplo: 'Ex.: 2h40 é bom; 1h10 é pouco.',
    dominio: [0, 4.5],
    zonas: [z(1.5, 'pouco', 'atencao'), z(2.25, 'ok', 'ok'), z(Infinity, 'bom', 'bom')],
  },
  eficiencia: {
    oque: 'Do tempo que você passou na cama, quanto foi dormindo.',
    ler: ['85% ou mais é bom.', 'Abaixo de 75%: muito tempo acordado na cama (demorou a dormir ou acordou no meio).'],
    exemplo: 'Ex.: 8 h na cama e 7 h dormindo = 88%.',
    dominio: [0.5, 1],
    zonas: [z(0.75, 'baixa', 'atencao'), z(0.85, 'ok', 'ok'), z(Infinity, 'boa', 'bom')],
  },
  despertares: {
    oque: 'Quantas vezes o relógio viu você acordar durante a noite. Acordar algumas vezes é normal; a maioria nem lembra.',
    ler: ['Poucos despertares e curtos: noite contínua.', 'Muitos, noite após noite: sono picado (barulho, luz, calor, álcool, bexiga).'],
    dominio: [0, 15],
    zonas: [z(3, 'contínua', 'bom'), z(6, 'comum', 'ok'), z(Infinity, 'picada', 'atencao')],
  },
  regularidade: {
    nome: 'Regularidade',
    oque: 'O quanto o seu horário de dormir e de acordar se repete, de 0 a 100, contado nas últimas 28 noites.',
    ler: ['100 é dormir e acordar sempre na mesma hora; cada meia hora de vaivém derruba o índice.', 'Regularidade pesa na saúde tanto quanto a duração: ela mantém o relógio biológico no lugar.'],
  },
  deitou: {
    oque: 'A hora em que você pegou no sono.',
    ler: ['Mais importante que a hora em si é a regularidade: dormir sempre perto do mesmo horário (±30 min) ajuda o relógio biológico.'],
  },
  acordou: {
    oque: 'A hora em que você acordou.',
    ler: ['Acordar sempre perto do mesmo horário, inclusive no fim de semana, deixa o sono mais fácil de vir à noite.'],
  },
  passos: {
    oque: 'Passos contados pelo relógio (e pelo iPhone, quando ele está no bolso).',
    ler: ['Abaixo de 5 mil por dia é considerado sedentário.', 'Entre 7 e 10 mil por dia já traz a maior parte do benefício para a saúde.'],
    exemplo: 'Ex.: 3 mil é pouco; 8 mil é bom; 12 mil é muito ativo.',
    dominio: [0, 15000],
    zonas: [z(5000, 'sedentário', 'atencao'), z(7500, 'pouco', 'ok'), z(10000, 'ativo', 'bom'), z(Infinity, 'muito ativo', 'bom')],
  },
  exercicioMin: {
    oque: 'Minutos em ritmo de pelo menos uma caminhada rápida: é o anel verde do relógio.',
    ler: ['A OMS recomenda 150 a 300 minutos por semana de atividade moderada (uns 20 a 45 por dia).', 'A meta padrão do anel é 30 minutos por dia.'],
    dominio: [0, 90],
    zonas: [z(10, 'pouco', 'atencao'), z(30, 'alguma coisa', 'ok'), z(Infinity, 'bom', 'bom')],
  },
  emPeHoras: {
    oque: 'Em quantas horas do dia você ficou em pé e se mexeu por pelo menos 1 minuto: é o anel azul.',
    ler: ['A meta do relógio é 12 horas: levantar um pouco a cada hora quebra o tempo sentado.'],
    dominio: [0, 16],
    zonas: [z(6, 'pouco', 'atencao'), z(12, 'ok', 'ok'), z(Infinity, 'bom', 'bom')],
  },
  energiaAtiva: {
    oque: 'Calorias gastas com movimento (além do que o corpo gasta parado). É o anel vermelho do relógio; a meta é a que você definiu nele.',
    ler: ['Serve para comparar dias seus; o valor absoluto é uma estimativa.'],
  },
  energiaBasal: {
    oque: 'Calorias que o corpo gasta só para funcionar (respirar, manter a temperatura), estimadas pelo relógio a partir de idade, peso e altura.',
    ler: ['Muda pouco de um dia para outro; não é algo para “melhorar”.'],
  },
  esforco: {
    oque: 'Esforço físico médio do dia em MET (1 MET = você sentado em repouso).',
    ler: ['Até 1,5: parado.', '3 a 6: atividade moderada (caminhada rápida).', 'Acima de 6: vigoroso (corrida).'],
  },
  vo2max: {
    oque: 'VO₂ máx é o máximo de oxigênio que o corpo consegue usar no esforço: o melhor número único de condicionamento cardiorrespiratório. O relógio estima em caminhadas e corridas ao ar livre.',
    ler: ['Varia com idade e sexo; as faixas são uma média grosseira para adultos.', 'Sobe com treino aeróbico regular: é uma das medidas que mais respondem a exercício.'],
    exemplo: 'Ex.: 28 é baixo; 38 é médio; 48 é bom.',
    dominio: [15, 60],
    zonas: [z(30, 'baixo', 'atencao'), z(40, 'médio', 'ok'), z(50, 'bom', 'bom'), z(Infinity, 'excelente', 'bom')],
    // com idade e sexo a régua é a da idade biológica: o típico (motor/idade.js, vo2Esperado) e 1 MET, 3,5 ml/kg·min, para cada lado
    tipico: t => ({
      dominio: [15, 60],
      zonas: [z(t - 3.5, 'abaixo do típico', 'atencao'), z(t + 3.5, 'típico da sua idade', 'ok'), z(t + 7, 'acima do típico', 'bom'), z(Infinity, 'bem acima do típico', 'bom')],
      ler: ['O típico é a mediana da sua idade e sexo num estudo da Apple, entre participantes que usam o relógio e não relataram doença do coração nem do pulmão. A faixa do meio vai de 3,5 abaixo a 3,5 acima dele.', 'Sobe com treino aeróbico regular: é uma das medidas que mais respondem a exercício.'],
      nota: 'Faixas pela sua idade e sexo, as mesmas da idade biológica.',
    }),
  },
  recuperacaoFc: {
    oque: 'Quanto a FC cai no primeiro minuto depois de parar o exercício. Coração condicionado desacelera rápido.',
    ler: ['Queda de 12 bpm ou menos em 1 minuto é baixa.', 'Mais de 20 bpm é ótima.'],
    dominio: [0, 50],
    zonas: [z(12, 'baixa', 'atencao'), z(20, 'boa', 'ok'), z(Infinity, 'ótima', 'bom')],
  },
  ruido: {
    oque: 'O volume do som em volta de você, em decibéis, medido pelo microfone do relógio (ele não grava nada, só mede).',
    ler: ['Até 70 dB de média é seguro para o ouvido.', 'Acima de 80 dB por muitas horas na semana pode prejudicar a audição com o tempo.'],
    exemplo: 'Ex.: conversa ≈ 60 dB; trânsito pesado ≈ 85 dB; show ≈ 100 dB.',
    dominio: [30, 100],
    zonas: [z(70, 'seguro', 'bom', true), z(80, 'atenção', 'atencao', true), z(Infinity, 'alto', 'alto')],
  },
  fones: {
    oque: 'O volume que chegou aos seus ouvidos pelos fones (AirPods e compatíveis).',
    ler: ['Até 80 dB, em média, é seguro.', 'Acima disso por muito tempo na semana cansa e pode prejudicar a audição.'],
    dominio: [40, 100],
    zonas: [z(80, 'seguro', 'bom', true), z(90, 'alto', 'atencao'), z(Infinity, 'muito alto', 'alto')],
  },
  luzDiaMin: {
    oque: 'Minutos de luz do dia que o relógio percebeu (pelo sensor de luz). Luz natural de manhã ajusta o relógio biológico.',
    ler: ['Não há meta oficial; 30 a 60 minutos ao ar livre por dia é uma referência comum para sono e humor.'],
    dominio: [0, 120],
    zonas: [z(15, 'pouca', 'atencao'), z(45, 'alguma', 'ok'), z(Infinity, 'boa', 'bom')],
  },
  velocidadeCaminhada: {
    oque: 'A sua velocidade média caminhando, medida pelo iPhone no bolso.',
    ler: ['Adultos andam, em média, entre 4 e 5 km/h.', 'Velocidade caindo com o tempo pode indicar cansaço ou dor.'],
    dominio: [1.5, 7],
    zonas: [z(3, 'devagar', 'atencao'), z(4, 'tranquila', 'ok'), z(Infinity, 'boa', 'bom')],
  },
  apoioDuplo: {
    oque: 'Que parte de cada passo você passa com os dois pés no chão. Quanto mais firme e confiante a caminhada, menor.',
    ler: ['Entre 20% e 40% é o comum em adultos.', 'Subindo com o tempo: marcha mais cautelosa.'],
    dominio: [15, 50],
    zonas: [z(40, 'comum', 'bom', true), z(Infinity, 'alto', 'atencao')],
  },
  assimetria: {
    oque: 'O quanto um passo difere do outro (tempo do lado esquerdo contra o direito).',
    ler: ['Perto de 0% é o esperado.', 'Alta por vários dias: pode ser dor, lesão ou sapato. Vale observar.'],
    dominio: [0, 30],
    zonas: [z(10, 'comum', 'bom'), z(Infinity, 'alta', 'atencao')],
  },
  passadaCm: {
    oque: 'O comprimento médio de cada passo caminhando.',
    ler: ['Depende da altura; serve para comparar você com você. Passo encurtando com o tempo pode indicar cansaço ou dor.'],
  },
  distanciaKm: { oque: 'Distância andada e corrida no dia.', ler: ['Serve para comparar dias; acompanha os passos.'] },
  andares: { oque: 'Lances de escada (ou ladeira) subidos, cada um ≈ 3 metros de altura.', ler: ['Subir escada é um bom exercício curto: 10 andares por dia já contam.'] },
  emPeMin: { oque: 'Minutos em pé ao longo do dia.', ler: ['Quebrar o tempo sentado ajuda a circulação; compare com os seus dias.'] },
  pesoKg: { oque: 'Peso do app Saúde (balança ou à mão) ou registrado por você.', ler: ['Uma medida avulsa não diz muito; a tendência ao longo de semanas, sim.'] },
}

/** A régua a usar para esta medida (geral, feita do seu normal ou, onde existe, do típico da sua idade e sexo), ou null.
 *  A do típico leva o texto que a explica (`ler`, `nota`), no lugar do geral. */
export function reguaDe(campo, base, tipico = null) {
  const g = GUIA[campo]
  if (!g) return null
  if (g.tipico && Number.isFinite(tipico)) return { ...g.tipico(tipico), pessoal: false }
  if (g.pessoal) {
    const r = g.pessoal(base)
    return r ? { ...r, pessoal: true } : null
  }
  return g.zonas ? { dominio: g.dominio, zonas: g.zonas, pessoal: false } : null
}

/** Em que faixa cai o valor (para escrever "hoje: 41 ms — seu normal"). `conta`: a da medida, que compara os números como a tela
 *  os escreve: 94,6% aparece como 95%, e 95% já é "normal". */
export function zonaDe(regua, v, conta = (a, b) => a - b) {
  if (!regua || !Number.isFinite(v)) return null
  return regua.zonas.find(zz => { const d = conta(v, zz.ate); return d < 0 || (zz.inclui && d === 0) }) || regua.zonas[regua.zonas.length - 1]
}
