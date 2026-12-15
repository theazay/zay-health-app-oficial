"""As perguntas da instalação. Roda no terminal do servidor; o que é segredo não aparece na tela ao digitar.
Pode repetir quando quiser: Enter mantém o que já está."""
import getpass
import json
import os
import re
from pathlib import Path

from .cofre import Chaveiro
from .config import carregar
from .contas import normalizar_email


def _ler(arq):
    try:
        return json.loads(arq.read_text(encoding="utf-8-sig"))
    except FileNotFoundError:
        return {}


def _gravar(arq, d, modo):
    """Inteiro ou nada, e já nasce com a permissão certa."""
    arq.parent.mkdir(parents=True, exist_ok=True)
    novo = arq.with_name(arq.name + ".novo")
    novo.unlink(missing_ok=True)
    with os.fdopen(os.open(str(novo), os.O_CREAT | os.O_EXCL | os.O_WRONLY, modo), "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=1)
    os.chmod(novo, modo)
    os.replace(novo, arq)


def _pedir(pergunta, atual="", vale=lambda v: v, segredo=False):
    ler = getpass.getpass if segredo else input
    dica = " [Enter mantém o atual]" if segredo and atual else f" [{atual}]" if atual else ""
    while True:
        v = ler(f"{pergunta}{dica}: ").strip() or atual
        try:
            return vale(v)
        except ValueError as e:
            print(f"  {e}")


def _emails(texto):
    lista = [normalizar_email(e) for e in re.split(r"[,;\s]+", texto) if e]
    if not lista:
        raise ValueError("pelo menos o seu e-mail precisa estar na lista")
    return lista


def _id_google(v):
    if v and not v.endswith(".apps.googleusercontent.com"):
        raise ValueError("o ID do cliente termina em .apps.googleusercontent.com")
    return v


def _porta(v):
    if str(v) not in ("465", "587"):
        raise ValueError("465 ou 587")
    return int(v)


def configurar(pasta, endereco):
    pasta = Path(pasta)
    c, s = _ler(pasta / "config.json"), _ler(pasta / "segredos" / "segredos.json")
    c["endereco"] = endereco
    print(f"\nO endereço será {endereco}\n")
    print("QUEM PODE CRIAR CONTA. Só estes e-mails conseguem se cadastrar; quem já tem conta continua entrando.")
    c["cadastro"] = "convidados"
    c["convidados"] = _pedir("E-mails, separados por vírgula", ", ".join(c.get("convidados") or []), _emails)

    print("\nENTRAR COM O GOOGLE (docs/servidor.md diz onde criar). Enter sem nada deixa desligado.")
    print(f"  No Google, o URI de redirecionamento é  {endereco}/entrar/google/volta")
    c["google_id"] = _pedir("ID do cliente", c.get("google_id", ""), _id_google)
    if c["google_id"]:
        s["google"] = _pedir("Chave secreta do cliente (não aparece ao digitar)", s.get("google", ""), segredo=True)

    print("\nCÓDIGO POR E-MAIL. No Gmail: smtp.gmail.com, porta 465 e uma senha de app. Enter sem nada deixa desligado.")
    c["smtp_host"] = _pedir("Servidor de e-mail", c.get("smtp_host", ""))
    if c["smtp_host"]:
        c["smtp_porta"] = _pedir("Porta", str(c.get("smtp_porta", 465)), _porta)
        c["smtp_usuario"] = _pedir("Usuário", c.get("smtp_usuario", ""), lambda v: normalizar_email(v) if "@" in v else v)
        c["smtp_de"] = _pedir("Remetente", c.get("smtp_de") or c["smtp_usuario"], normalizar_email)
        s["smtp"] = _pedir("Senha de app (não aparece ao digitar)", s.get("smtp", ""), lambda v: v.replace(" ", ""), segredo=True)

    _gravar(pasta / "config.json", c, 0o644)
    _gravar(pasta / "segredos" / "segredos.json", s, 0o600)
    chaves = pasta / "segredos" / "chaves.json"
    if not chaves.exists():
        Chaveiro.criar(chaves)
        print("\nCHAVE-MESTRA criada. Sem ela ninguém abre os dados, nem você: guarde a cópia que o guia pede.")
    conf = carregar(pasta)
    if not (conf.google() or conf.email()):
        print("\nATENÇÃO: nenhuma forma de entrar está ligada. Rode  zay-health configurar  de novo.")
