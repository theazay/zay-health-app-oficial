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

// Tipos de treino (HKWorkoutActivityType), em pt-BR: primeiro os mais comuns
export const TREINOS = {
  52: 'Caminhada', 37: 'Corrida', 13: 'Ciclismo', 46: 'Natação', 24: 'Trilha',
  20: 'Força funcional', 50: 'Musculação', 63: 'HIIT', 57: 'Yoga', 59: 'Core',
  16: 'Elíptico', 35: 'Remo', 73: 'Cardio misto', 3000: 'Outro',
  1: 'Futebol americano', 2: 'Arco e flecha', 3: 'Futebol australiano', 4: 'Badminton', 5: 'Beisebol', 6: 'Basquete', 7: 'Boliche', 8: 'Boxe',
  9: 'Escalada', 10: 'Críquete', 11: 'Treino cruzado', 12: 'Curling', 14: 'Dança', 15: 'Dança', 17: 'Equitação', 18: 'Esgrima', 19: 'Pesca',
  21: 'Golfe', 22: 'Ginástica', 23: 'Handebol', 25: 'Hóquei', 26: 'Caça', 27: 'Lacrosse', 28: 'Artes marciais', 29: 'Corpo e mente',
  30: 'Cardio misto', 31: 'Remada', 32: 'Brincadeira', 33: 'Preparação e recuperação', 34: 'Raquetebol', 36: 'Rúgbi', 38: 'Vela', 39: 'Patinação',
  40: 'Esporte na neve', 41: 'Futebol', 42: 'Softbol', 43: 'Squash', 44: 'Simulador de escada', 45: 'Surfe', 47: 'Tênis de mesa', 48: 'Tênis',
  49: 'Atletismo', 51: 'Vôlei', 53: 'Hidroginástica', 54: 'Polo aquático', 55: 'Esporte aquático', 56: 'Luta', 58: 'Barre',
  60: 'Esqui de fundo', 61: 'Esqui alpino', 62: 'Alongamento', 64: 'Pular corda', 65: 'Kickboxing', 66: 'Pilates', 67: 'Snowboard', 68: 'Escadas',
  69: 'Step', 70: 'Cadeira de rodas, andando', 71: 'Cadeira de rodas, correndo', 72: 'Tai chi', 74: 'Bicicleta de mão', 75: 'Esporte com disco',
  76: 'Jogo com exercício', 77: 'Dança cardio', 78: 'Dança social', 79: 'Pickleball', 80: 'Desaquecimento', 82: 'Triatlo', 83: 'Transição', 84: 'Mergulho',
}
export * from '../motor/alerta.js'
export * from '../motor/diario.js'
export * from '../motor/alimentos.js'
