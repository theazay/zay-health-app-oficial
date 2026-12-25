"""python -m zay <comando>

  servir                  sobe o servidor (só em 127.0.0.1: quem fala com a rede é o tailscale serve)
  configurar <endereço>   as perguntas da instalação; cria a chave-mestra se não houver
  endereco <endereço>     só troca o endereço do site
  backup [pasta]          cópia de tudo, já cifrada, sem a chave-mestra; guarda as 3 últimas
  restaurar <arquivo>     volta para um backup, com o serviço PARADO; o que havia fica guardado ao lado
  conferir                abre cada conta e cada banco e diz se estão íntegros
  nova-chave              acrescenta uma chave-mestra e a torna a atual; com o serviço PARADO
  reembrulhar             em seguida: passa tudo para a atual

No servidor use o comando `zay-health` (implantar/zay-health): ele roda cada um com o usuário certo.
"""
import errno
import logging
import os
import re
import shutil
import sys
import tarfile
import tempfile
import time
from contextlib import contextmanager
from dataclasses import replace
from datetime import datetime
from pathlib import Path

from sqlcipher3 import dbapi2 as sql

from . import config as cfg
from .cofre import Chaveiro, ErroCofre
from .contas import Contas
from .pessoa import RESERVA, Pessoa

GUARDAR = 3                   # cada uma é inteira; o histórico longo é do backup do Proxmox e do guardar.ps1
VELHO = 30 * 86400            # o que sobrou de uma restauração vence sozinho
_NO_BACKUP = re.compile(r"contas\.db|pessoas/[0-9a-f-]{36}/(saude\.db|diario\.db|brutos(/[\w-][\w.-]*)+)")


def servir(c):
    import uvicorn

    from .web import criar
    # a nossa linha de erro (web.py) não leva a mensagem; a do uvicorn levaria, com a pilha inteira
    logging.getLogger("uvicorn.error").addFilter(lambda r: not r.exc_info)
    app = criar(c)
    app.state.agentes.iniciar()                          # a agenda dos agentes: só aqui, onde o servidor sobe de verdade
    app.state.avisos.iniciar()                           # e a dos avisos no aparelho
    uvicorn.run(app, host="127.0.0.1", port=c.porta, proxy_headers=True, forwarded_allow_ips="127.0.0.1",
                access_log=False, server_header=False, log_level="warning")


def _copiar(origem, destino):
    """Cópia consistente com o serviço no ar: a API de backup do SQLite entre dois bancos com a MESMA
    chave. O que sai é cifrado página a página, como o original."""
    origem.backup(destino)
    destino.execute("PRAGMA journal_mode = DELETE")
    destino.close()
    origem.close()


def _guardar_pessoa(c, contas, pid, t, tar):
    p = Pessoa(c.dados / "pessoas", pid, contas.dek(pid), 0)
    for rel in p.brutos():                               # primeiro o que não dá para refazer
        try:
            tar.add(p.pasta / rel, f"pessoas/{pid}/{rel}", recursive=False)
        except FileNotFoundError:                        # sumiu entre listar e ler (conta apagada agora)
            pass
    for nome in ("diario.db", "saude.db"):
        if (p.pasta / nome).exists():
            (t / pid).mkdir(exist_ok=True)
            _copiar(p.abrir(nome), p.cofre.banco(t / pid / nome))
            tar.add(t / pid / nome, f"pessoas/{pid}/{nome}")
            (t / pid / nome).unlink()


def _faxina(c, pasta):
    """Restos de execução interrompida e o que já venceu."""
    for resto in [*pasta.glob("*.parte"), *pasta.glob("tmp*"), *c.dados.glob("restaurando-*")]:
        shutil.rmtree(resto) if resto.is_dir() else resto.unlink()
    for antes in c.dados.glob("antes-da-restauracao-*"):
        if time.time() - antes.stat().st_mtime > VELHO:
            shutil.rmtree(antes, ignore_errors=True)


@contextmanager
def _um_por_vez(pasta):
    """O das 04:15 e o pedido pela tela são processos diferentes, e a faxina de um apagaria o rascunho do outro:
    quem chega depois espera. A trava é do sistema: se o processo cair, ela cai junto."""
    with open(pasta / "backup.trava", "a") as f:
        try:
            import fcntl
        except ImportError:                              # Windows: só em desenvolvimento
            pass
        else:
            fcntl.flock(f, fcntl.LOCK_EX)
        yield


def backup(c, pasta=None):
    """Devolve o arquivo, ou None se alguma conta não entrou inteira (o resto entra do mesmo jeito)."""
    pasta = Path(pasta or c.dados / "backups")
    pasta.mkdir(parents=True, exist_ok=True, mode=0o700)
    with _um_por_vez(pasta):
        return _backup(c, pasta)


def _backup(c, pasta):
    from .cofre import abrir_banco
    _faxina(c, pasta)
    precisa = sum(a.stat().st_size for a in (c.dados / "pessoas").rglob("*") if a.is_file()) + RESERVA
    prontos = sorted(pasta.glob("zay-health-*[0-9].tar"))
    while shutil.disk_usage(pasta).free < precisa and len(prontos) > 1:     # o mais novo nunca sai antes da hora
        prontos.pop(0).unlink()
    if shutil.disk_usage(pasta).free < precisa:
        raise cfg.ErroConfig(f"o backup precisa de {precisa / 1024 ** 3:.1f} GB livres no disco e não há")
    chaveiro = Chaveiro.ler(c.chaves)
    contas, ruins = Contas(c.dados / "contas.db", chaveiro), 0
    alvo = pasta / f"zay-health-{datetime.now():%Y-%m-%d_%H%M%S}.tar"
    parte = alvo.with_suffix(".parte")
    try:
        with tempfile.TemporaryDirectory(dir=str(pasta)) as t, tarfile.open(parte, "w") as tar:
            t, chave = Path(t), chaveiro.chaves_das_contas()[0]
            _copiar(abrir_banco(c.dados / "contas.db", chave), abrir_banco(t / "contas.db", chave))
            tar.add(t / "contas.db", "contas.db")
            for pid in contas.ids():
                try:
                    _guardar_pessoa(c, contas, pid, t, tar)
                except (ErroCofre, sql.Error, OSError) as e:
                    if isinstance(e, OSError) and e.errno == errno.ENOSPC:
                        raise
                    if pid in contas.ids():              # se não está mais lá, só saiu no meio do backup
                        ruins += 1
                        print(f"conta {pid}: entrou incompleta no backup ({type(e).__name__}); rode `zay-health conferir`")
        if ruins:                                        # não ocupa a vaga de um backup inteiro
            alvo = alvo.with_name(alvo.stem + "-incompleto.tar")
        parte.replace(alvo)
    finally:
        parte.unlink(missing_ok=True)
    padrao, quantos = ("zay-health-*-incompleto.tar", 1) if ruins else ("zay-health-*[0-9].tar", GUARDAR)
    for velho in sorted(pasta.glob(padrao))[:-quantos]:
        velho.unlink()
    print(f"backup pronto: {alvo} ({alvo.stat().st_size / 1048576:.0f} MB)")
    return None if ruins else alvo


def restaurar(c, arquivo):
    """Abre o backup numa pasta ao lado, confere com a chave daqui, e só então troca."""
    agora = f"{datetime.now():%Y-%m-%d_%H%M%S}"
    nova, antes = c.dados / f"restaurando-{agora}", c.dados / f"antes-da-restauracao-{agora}"
    nova.mkdir(parents=True, mode=0o700)
    try:
        try:
            with tarfile.open(arquivo) as tar:
                for m in tar:
                    if m.isdir():
                        continue
                    if not m.isfile() or not _NO_BACKUP.fullmatch(m.name):
                        raise ErroCofre("este arquivo não é um backup do Zay Health")
                    (nova / m.name).parent.mkdir(parents=True, exist_ok=True)
                    with tar.extractfile(m) as de, open(nova / m.name, "wb") as para:
                        shutil.copyfileobj(de, para, 1 << 20)
        except (OSError, tarfile.TarError) as e:
            raise ErroCofre(f"não consegui ler o backup ({type(e).__name__})") from None
        if not (nova / "contas.db").exists():
            raise ErroCofre("este arquivo não é um backup do Zay Health")
        if conferir(replace(c, dados=nova)):
            raise ErroCofre("o backup tem conta com problema: nada foi trocado")
        try:                                             # quem apagou a conta depois deste backup continua fora
            sairam = set(Contas(c.dados / "contas.db", Chaveiro.ler(c.chaves)).apagadas())
        except (ErroCofre, sql.Error):
            sairam = set()
            print("não consegui ler o banco de contas atual: contas apagadas depois do backup podem ter voltado")
        restauradas = Contas(nova / "contas.db", Chaveiro.ler(c.chaves))
        for pid in sairam:
            restauradas.apagar(pid)
            shutil.rmtree(nova / "pessoas" / pid, ignore_errors=True)
        antes.mkdir(mode=0o700)
        for nome in ("contas.db", "contas.db-wal", "contas.db-shm", "pessoas"):
            if (c.dados / nome).exists():
                (c.dados / nome).rename(antes / nome)
        for nome in ("contas.db", "pessoas"):
            if (nova / nome).exists():
                (nova / nome).rename(c.dados / nome)
    finally:
        shutil.rmtree(nova, ignore_errors=True)
    print(f"restaurado. O que havia antes está em {antes} e vence em 30 dias.")


def conferir(c):
    contas, ruins = Contas(c.dados / "contas.db", Chaveiro.ler(c.chaves)), 0
    ids = contas.ids()
    for pid in ids:
        try:
            p = Pessoa(c.dados / "pessoas", pid, contas.dek(pid), 0)
            for nome in ("saude.db", "diario.db"):
                if (p.pasta / nome).exists():
                    con = p.abrir(nome)
                    if con.execute("PRAGMA cipher_integrity_check").fetchall() or con.execute("PRAGMA quick_check").fetchone()[0] != "ok":
                        raise ErroCofre(nome)
                    con.close()
        except (ErroCofre, sql.Error, OSError) as e:
            ruins += 1
            print(f"conta {pid}: {type(e).__name__} {e if isinstance(e, ErroCofre) else ''}")
    print(f"{len(ids)} conta(s), {ruins} com problema")
    return 1 if ruins else 0


def nova_chave(c):
    nova = Chaveiro.acrescentar(c.chaves)
    print(f"a chave atual agora é a {nova}. A antiga continua no chaves.json porque os backups de antes ainda precisam dela.\n"
          "GUARDE a nova cópia do chaves.json fora deste servidor.")


def reembrulhar(c):
    contas = Contas(c.dados / "contas.db", Chaveiro.ler(c.chaves))
    contas.reembrulhar()
    print(f"{len(contas.ids())} conta(s) na chave atual")


def main(args):
    fazer = {"servir": servir, "backup": None, "conferir": conferir, "nova-chave": nova_chave, "reembrulhar": reembrulhar}
    if not args or (args[0] not in fazer and not (args[0] in ("configurar", "endereco", "restaurar") and len(args) == 2)):
        print(__doc__)
        return 2
    try:
        if args[0] == "endereco":
            from .configurar import mudar_endereco
            mudar_endereco(os.environ.get("ZAY_CONFIG") or "/etc/zay-health", args[1])
            return 0
        if args[0] == "configurar":
            from .configurar import configurar
            configurar(os.environ.get("ZAY_CONFIG") or "/etc/zay-health", args[1])
            return 0
        c = cfg.carregar()
        if args[0] == "restaurar":
            restaurar(c, args[1])
            return 0
        if args[0] == "backup":
            return 0 if backup(c, *args[1:2]) else 1
        r = fazer[args[0]](c)
        return r if isinstance(r, int) else 0
    except (cfg.ErroConfig, ErroCofre) as e:
        print(f"não deu: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
