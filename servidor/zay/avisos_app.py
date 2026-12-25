"""O que o ZAY HEALTH avisa no aparelho. O motor (avisos.py) é igual em todos os apps Zay; aqui mora só o que é deste:
um tipo de aviso, as duas frases dele, a tela que o toque abre e de onde sai o fato.

- SÓ EXISTE UM AVISO: um agente da pessoa terminou na hora marcada. Nada mais sai do Health por aqui.
- A TELA BLOQUEADA É PÚBLICA, e aqui o assunto é saúde: a frase é fixa. Não leva número, medida, nome do agente nem o que
  ele disse, e `DETALHES = False` tira a opção "Mostrar detalhes" (o motor recusa a preferência e nunca usa `detalhe`).
  O recado em si continua dentro do app, na conversa: é a mesma regra de `agentes_app.DISCORD = False`.
- O fato é o mesmo que acende o número na conversa: resultado da agenda que deu certo e a pessoa ainda não leu. Teste,
  "rodar agora" e o que falhou não avisam. Nada aqui grava: só lê os resultados dos agentes.
"""
NOME = "Zay Health"
REPOSITORIO = "https://github.com/theazay/zay-health-app-oficial"      # o `sub` da assinatura: endereço público, nunca e-mail
DETALHES = False
CAMINHO = "/"
CONVERSA = "/#/conversa"                                 # o toque abre a conversa, onde o recado está (web/src/nucleo/aparelho.js)

TIPOS = {
    "agente": {"nome": "Resultado de agente", "descricao": "Quando um agente seu termina na hora marcada e tem algo a dizer."},
}

UM = "Um agente terminou."
VARIOS = "Seus agentes terminaram."                      # sem a conta de quantos: nenhum número sai daqui


def fatos(p, agora, servicos):
    """O que há para avisar AGORA. O motor cuida de não repetir, de juntar e do silêncio."""
    agentes = servicos.get("agentes")
    if agentes is None:
        return []
    return [{"tipo": "agente", "chave": f"agente:{e['id']}", "titulo": NOME, "texto": UM, "caminho": CONVERSA}
            for e in agentes.resultados(p)["resultados"] if not e["lida"] and e["situacao"] == "ok"]


def juntar(fatos, detalhes):
    """Vários de uma vez viram um aviso só, com a mesma frase fixa."""
    return {"titulo": NOME, "texto": VARIOS}
