// Versão do Zay Health e o HISTÓRICO (quem mostra é Sistema · Sobre).
// Regra da família: funcionalidade nova visível = bump aqui + entrada no TOPO do histórico.
// A versão do servidor (servidor/zay/__init__.py) anda junto: servidor/teste/test_app.py confere.
export const ZAY_HEALTH_VERSAO = '0.1.0'

export const HISTORICO = [
  {
    versao: '0.1.0', data: '15/12/2026', titulo: 'O Zay Health com conta',
    itens: [
      'Cadastro no primeiro uso, com Google ou código por e-mail. O login da Apple está pronto e liga quando houver a conta de desenvolvedor.',
      'Os seus dados moram no servidor, cifrados com uma chave só sua. O aplicativo do PC e o site mostram a mesma coisa.',
      'Conta: aparelhos e acessos, sair de todos, baixar tudo o que é seu e apagar a conta.',
      'Meu iPhone: vincular com um toque e importar o histórico do app Saúde pela própria tela.',
      'As telas e as contas vêm do Zay Health 1.5.',
    ],
  },
]

export const PROJETO = 'https://github.com/theazay/zay-health-cloud'
export const OWNER = { nome: 'AZAY', github: 'https://github.com/theazay' }
export const CO_OWNERS = []      // colaboradores entram aqui (e no Sobre) quando aparecerem no git
