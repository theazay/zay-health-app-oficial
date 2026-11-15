// Versão do Zay Health e o HISTÓRICO (quem mostra é Sistema · Sobre).
// Regra da família: funcionalidade nova visível = bump aqui + entrada no TOPO do histórico.
// A versão do receptor (servidor.py, VERSAO_APP) anda junto: é o mesmo app.
export const ZAY_HEALTH_VERSAO = '1.1'

export const HISTORICO = [
  {
    versao: '1.1', data: '15/11/2026', titulo: 'Alimentação e água',
    itens: [
      'Nova área Alimentação: o diário de água (copo, garrafa ou outra quantidade) e de refeições.',
      'Refeição em dois níveis: rápida (o que comeu, porção leve/normal/pesada e uma nota de qualidade) ou detalhada em alimentos e gramas, com calorias e macros por uma tabela embutida de alimentos brasileiros (valores aproximados) e os seus próprios alimentos.',
      'Meta de água pelo peso (35 ml por kg, ajustável) mais um acréscimo nos dias de treino, ou uma meta fixa; meta de calorias opcional.',
      'Lembretes para bater as metas: o ritmo da água ao longo do dia (fechando 2 h antes da sua hora de deitar de costume), refeições pelo horário, jantar perto de dormir e o alerta do corpo.',
      'Padrões do seu histórico: jantar tarde, pouca água e noite pesada comparados com o sono e a HRV seguintes (aparecem com dias suficientes de diário).',
      'A IA opcional também comenta o dia do diário — vai só o resumo em números, nunca o que você escreveu.',
      'Na Central, o cartão Água e refeições com os botões rápidos.',
    ],
  },
  {
    versao: '1.0', data: '15/11/2026', titulo: 'A interface',
    itens: [
      'O app ganha a interface desenhada no laboratório (a "fusão"): Central do dia com a nota de prontidão, Sono, Coração, Hábitos, Treinos, Tendências e Sistema, nos seis temas da família.',
      'Os dados vêm direto do receptor e a tela se atualiza sozinha quando chega envio novo do iPhone (confere a cada 30 segundos e ao voltar para a aba).',
      'Alerta do corpo: a chance de você estar "ficando mal", calculada com os seus sinais contra o seu normal. Suas respostas ("bem", "fiquei mal") calibram a conta e ficam guardadas neste PC.',
      'IA opcional e desligada por padrão para explicar o alerta em texto; com o Ollama, nada sai do computador.',
      '"O que é isso?" nas medidas importantes, com exemplos do que é bom e do que pede atenção.',
      'Iniciar com o Windows (opcional, desligado por padrão): o receptor sobe sozinho e o iPhone sempre tem para onde mandar.',
      'O painel de diagnóstico do receptor continua em /painel (vincular o iPhone, envios recusados, cabeçalhos).',
    ],
  },
  {
    versao: '0.4', data: '15/11/2026', titulo: 'IA no receptor',
    itens: ['Rotas locais da IA (/api/ia/*), chave no Gerenciador de Credenciais do Windows, resumo do alerta validado campo a campo.'],
  },
  {
    versao: '0.3', data: '14/11/2026', titulo: 'Receptor e importador',
    itens: [
      'O iPhone manda os dados do relógio pela rede de casa (Health Auto Export); o bruto é guardado antes de responder e o banco é reconstruível.',
      'O export.zip do app Saúde entra no banco: quatro anos de histórico ao lado do que chega do iPhone.',
    ],
  },
]

export const PROJETO = 'https://github.com/theazay/zay-health-app'
export const OWNER = { nome: 'AZAY', github: 'https://github.com/theazay' }
export const CO_OWNERS = []      // colaboradores entram aqui (e no Sobre) quando aparecerem no git
