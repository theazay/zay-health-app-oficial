# -*- coding: utf-8 -*-
"""
Backups automáticos (1.2, padrão da família: um por dia, `backup_auto_AAAA-MM-DD`, poda como a
do Finance — os 30 mais recentes + o último de cada mês anterior).

O que entra é o que o DONO produz e não tem de onde voltar: o diário (diario.db, copiado pela API
de backup do SQLite — consistente mesmo com o app gravando), as marcas do alerta, o tema, as
escolhas da IA e a configuração. O saude.db NÃO entra: é derivado dos brutos do iPhone
(dados\\recebidos\\ + importacoes\\) e o `python servidor.py reprocessar` o reconstrói inteiro —
copiar 250 MB por dia seria só peso.

Só biblioteca padrão.
"""
import re
import sqlite3
import tempfile
import zipfile
from datetime import date, datetime
from pathlib import Path

PREFIXO = "backup_auto_"
_RE = re.compile(r"^backup_auto_(\d{4}-\d{2}-\d{2})\.zip$")
DIARIOS_MANTIDOS = 30


def pasta(casa):
    return Path(casa) / "backups"


def fazer(casa, pasta_dados, pasta_bancos, arq_config, hoje=None):
    """O backup de hoje, se ainda não existe. → Path do zip (novo) ou None (já havia)."""
    hoje = hoje or date.today()
    destino = pasta(casa) / f"{PREFIXO}{hoje.isoformat()}.zip"
    if destino.exists():
        return None
    destino.parent.mkdir(parents=True, exist_ok=True)
    tmp = destino.with_suffix(".zip.tmp")
    with tempfile.TemporaryDirectory() as t:
        with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as z:
            diario = Path(pasta_bancos) / "diario.db"
            if diario.is_file():
                copia = Path(t) / "diario.db"
                origem = sqlite3.connect(str(diario))
                alvo = sqlite3.connect(str(copia))
                try:
                    origem.backup(alvo)
                finally:
                    alvo.close()
                    origem.close()
                z.write(copia, "diario.db")
            for arq in (Path(pasta_dados) / "marcas.json", Path(pasta_dados) / "interface.json",
                        Path(pasta_dados) / "ia.json"):
                if arq.is_file():
                    z.write(arq, arq.name)
            if arq_config and Path(arq_config).is_file():
                z.write(arq_config, "health-config.json")
            z.writestr("LEIA-ME.txt",
                       f"Backup automático do Zay Health — {datetime.now():%d/%m/%Y %H:%M}.\n"
                       "diario.db: o diário de alimentação e água. marcas.json: o alerta do corpo.\n"
                       "O saude.db não entra: ele se reconstrói dos brutos (servidor.py reprocessar).\n")
    tmp.replace(destino)
    podar(pasta(casa))
    return destino


def listar(pasta_backups):
    saida = []
    p = Path(pasta_backups)
    if not p.is_dir():
        return saida
    for arq in p.iterdir():
        m = _RE.match(arq.name)
        if m and arq.is_file():
            saida.append({"nome": arq.name, "dia": m.group(1), "bytes": arq.stat().st_size})
    return sorted(saida, key=lambda b: b["dia"], reverse=True)


def podar(pasta_backups):
    """Mantém os 30 mais recentes e, dos mais antigos, o último de cada mês. Só mexe em
    arquivos `backup_auto_*.zip` (nunca no que o dono pôs lá)."""
    todos = listar(pasta_backups)
    manter = {b["nome"] for b in todos[:DIARIOS_MANTIDOS]}
    meses = set()
    for b in todos[DIARIOS_MANTIDOS:]:
        mes = b["dia"][:7]
        if mes not in meses:
            meses.add(mes)
            manter.add(b["nome"])
    apagados = []
    for b in todos:
        if b["nome"] not in manter:
            (Path(pasta_backups) / b["nome"]).unlink(missing_ok=True)
            apagados.append(b["nome"])
    return apagados
