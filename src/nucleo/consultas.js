// O motor real, reexportado para as propostas (importem daqui, não de src/).
export * from '../motor/tempo.js'
export * from '../motor/base.js'
export * from '../motor/sono.js'
export * from '../motor/prontidao.js'
export * from '../motor/atividade.js'
export * from '../motor/formatar.js'
export * from '../motor/treinos.js'
export * from '../motor/idade.js'

// Rótulos em pt-BR dos campos do dia (dados.dias[d]) — vocabulário único das propostas.
export const CAMPOS = {
  passos: { rotulo: 'Passos', unidade: '', casas: 0 },
  energiaAtiva: { rotulo: 'Energia ativa', unidade: 'kcal', casas: 0 },
  energiaBasal: { rotulo: 'Energia em repouso', unidade: 'kcal', casas: 0 },
  exercicioMin: { rotulo: 'Exercício', unidade: 'min', casas: 0 },
  emPeHoras: { rotulo: 'Horas em pé', unidade: 'h', casas: 0 },
  emPeMin: { rotulo: 'Tempo em pé', unidade: 'min', casas: 0 },
  distanciaKm: { rotulo: 'Distância', unidade: 'km', casas: 1 },
  andares: { rotulo: 'Andares', unidade: '', casas: 0 },
  luzDiaMin: { rotulo: 'Luz do dia', unidade: 'min', casas: 0 },
  fcMin: { rotulo: 'FC mínima', unidade: 'bpm', casas: 0 },
  fcMed: { rotulo: 'FC média', unidade: 'bpm', casas: 0 },
  fcMax: { rotulo: 'FC máxima', unidade: 'bpm', casas: 0 },
  fcRepouso: { rotulo: 'FC em repouso', unidade: 'bpm', casas: 0 },
  fcCaminhada: { rotulo: 'FC caminhando', unidade: 'bpm', casas: 0 },
  vfc: { rotulo: 'HRV', descricao: 'variabilidade da frequência cardíaca (SDNN)', unidade: 'ms', casas: 0 },
  respiracao: { rotulo: 'Respiração', unidade: 'rpm', casas: 1 },
  spo2: { rotulo: 'Oxigênio no sangue', unidade: '%', casas: 0 },
  tempPulso: { rotulo: 'Temperatura do pulso', unidade: '°C', casas: 2 },
  disturbiosResp: { rotulo: 'Distúrbios respiratórios', unidade: '/h', casas: 1 },
  esforco: { rotulo: 'Esforço físico', unidade: 'MET', casas: 1 },
  ruido: { rotulo: 'Ruído ambiente', unidade: 'dB', casas: 0 },
  fones: { rotulo: 'Volume nos fones', unidade: 'dB', casas: 0 },
  velocidadeCaminhada: { rotulo: 'Velocidade caminhando', unidade: 'km/h', casas: 1 },
  passadaCm: { rotulo: 'Comprimento do passo', unidade: 'cm', casas: 0 },
  apoioDuplo: { rotulo: 'Apoio duplo', unidade: '%', casas: 0 },
  assimetria: { rotulo: 'Assimetria da marcha', unidade: '%', casas: 0 },
  vo2max: { rotulo: 'VO₂ máx', unidade: 'ml/kg·min', casas: 1 },
  recuperacaoFc: { rotulo: 'Recuperação cardíaca', unidade: 'bpm', casas: 0 },
  pesoKg: { rotulo: 'Peso', unidade: 'kg', casas: 1 },
  // 1.5: o relógio e o app Saúde já mandavam; a tela não mostrava
  alturaCm: { rotulo: 'Altura', unidade: 'cm', casas: 0 },
  gorduraPct: { rotulo: 'Gordura corporal', unidade: '%', casas: 1 },
  massaMagraKg: { rotulo: 'Massa magra', unidade: 'kg', casas: 1 },
  caminhada6min: { rotulo: 'Caminhada de 6 min', unidade: 'm', casas: 0 },
  estabilidade: { rotulo: 'Estabilidade ao caminhar', unidade: '%', casas: 0 },
  escadaSubindo: { rotulo: 'Subindo escada', unidade: 'm/s', casas: 2 },
  escadaDescendo: { rotulo: 'Descendo escada', unidade: 'm/s', casas: 2 },
  velocidadeCorrida: { rotulo: 'Velocidade correndo', unidade: 'km/h', casas: 1 },
  potenciaCorrida: { rotulo: 'Potência correndo', unidade: 'W', casas: 0 },
  passadaCorrida: { rotulo: 'Passada correndo', unidade: 'm', casas: 2 },
  contatoSolo: { rotulo: 'Contato com o solo', unidade: 'ms', casas: 0 },
  oscilacaoVertical: { rotulo: 'Oscilação vertical', unidade: 'cm', casas: 1 },
}

// Eventos (dados.eventos[].secao) em pt-BR
export const EVENTOS = {
  high_heart_rate_event: 'Alerta de FC alta',
  low_heart_rate_event: 'Alerta de FC baixa',
  irregular_heart_rhythm_event: 'Ritmo irregular',
  hypertension_event: 'Alerta de hipertensão',
  audio_exposure_event: 'Ruído alto no ambiente',
  headphone_audio_exposure_event: 'Volume alto nos fones',
  mindful_session: 'Atenção plena',
  ecg: 'ECG',
  heartRateNotifications: 'Alerta de frequência cardíaca',
}

// Tipos de treino (HKWorkoutActivityType) mais comuns, em pt-BR
export const TREINOS = {
  52: 'Caminhada', 37: 'Corrida', 13: 'Ciclismo', 46: 'Natação', 24: 'Trilha',
  20: 'Força funcional', 50: 'Musculação', 63: 'HIIT', 57: 'Yoga', 59: 'Core',
  16: 'Elíptico', 35: 'Remo', 73: 'Cardio misto', 3000: 'Outro',
}
export * from '../motor/alerta.js'
export * from '../motor/diario.js'
export * from '../motor/alimentos.js'
