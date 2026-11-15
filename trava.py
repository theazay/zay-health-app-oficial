# -*- coding: utf-8 -*-
"""
Zay Health — trava entre PROCESSOS (arquivo com lock do sistema operacional).

Quem segura o quê, na pasta de dados:
- servidor.lock   o receptor, enquanto estiver no ar (um por casa, qualquer porta);
- importacao.lock o importador do export.zip, enquanto importa;
- reprocessar     segura os DOIS: nunca reconstrói o banco com alguém gravando.

O lock some sozinho quando o processo morre (o SO solta), então não existe
"trava presa" depois de uma queda.
"""
import os
from pathlib import Path


class TravaCasa:
    def __init__(self, arq):
        self.arq = Path(arq)
        self._fh = None

    def tomar(self):
        """True se conseguiu (sem esperar); False se outro processo segura."""
        if self._fh is not None:
            return True
        self.arq.parent.mkdir(parents=True, exist_ok=True)
        fh = open(self.arq, "a+b")
        try:
            if os.name == "nt":
                import msvcrt
                fh.seek(0)
                msvcrt.locking(fh.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(fh.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            fh.close()
            return False
        self._fh = fh
        return True

    def livre(self):
        """Ninguém segura agora? (toma e solta na hora)"""
        if self._fh is not None:
            return False
        if self.tomar():
            self.soltar()
            return True
        return False

    def soltar(self):
        if self._fh is None:
            return
        try:
            if os.name == "nt":
                import msvcrt
                self._fh.seek(0)
                msvcrt.locking(self._fh.fileno(), msvcrt.LK_UNLCK, 1)
            else:
                import fcntl
                fcntl.flock(self._fh.fileno(), fcntl.LOCK_UN)
        except OSError:
            pass
        self._fh.close()
        self._fh = None

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.soltar()


def do_servidor(pasta_dados):
    return TravaCasa(Path(pasta_dados) / "servidor.lock")


def da_importacao(pasta_dados):
    return TravaCasa(Path(pasta_dados) / "importacao.lock")
