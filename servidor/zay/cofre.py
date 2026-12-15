"""O COFRE: toda chave e toda cifra do servidor passam por aqui, e só por aqui.

Três níveis (envelope encryption):

  chave-mestra   32 bytes em chaves.json, FORA do banco e FORA dos backups. Só o serviço lê.
    └─ chave da pessoa (DEK)   32 bytes sorteados no cadastro; no banco ela só existe embrulhada
       │                       pela mestra (AES-256-GCM, amarrada ao id da pessoa).
       ├─ bancos dela          SQLCipher (AES-256 + HMAC por página), uma chave por arquivo
       └─ arquivos dela        envios do iPhone e exports, AES-256-GCM em blocos

Consequências que valem a pena saber:
- quem leva o disco ou um backup sem o chaves.json não lê nada;
- o dado de uma pessoa não abre com a chave de outra, nem trocando os arquivos de pasta;
- apagar a DEK torna ilegível o que restou dela no disco (backups antigos ainda têm a DEK embrulhada:
  por isso eles têm prazo, ver docs/seguranca.md);
- trocar a mestra só reembrulha as DEKs: segundos, sem recifrar os dados.

O que isto NÃO protege: um invasor com root no servidor LIGADO, que pode ler a memória e o chaves.json.
"""
import base64
import io
import json
import os
import secrets
import struct
from pathlib import Path

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.hashes import SHA256
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from sqlcipher3 import dbapi2 as sql

MAGICO = b"ZAY1"
BLOCO = 1024 * 1024
_SAL, _TAG = 32, 16
_CABECA = len(MAGICO) + _SAL


class ErroCofre(Exception):
    """Chave errada, arquivo adulterado ou cortado. Nunca diz qual dos três."""


def _derivar(chave, info, sal=None):
    return HKDF(algorithm=SHA256(), length=32, salt=sal, info=b"zay-health/" + info.encode()).derive(chave)


def _nova():
    return base64.b64encode(secrets.token_bytes(32)).decode()


# --------------------------------------------------------------- a mestra ---

class Chaveiro:
    """As chaves-mestras: a atual (cifra) e as antigas (só abrem o que ainda não foi reembrulhado)."""

    def __init__(self, atual, chaves):
        if atual not in chaves or any(len(c) != 32 for c in chaves.values()):
            raise ErroCofre("chaves.json inválido")
        self.atual, self._chaves = atual, chaves

    @classmethod
    def ler(cls, arq):
        try:
            d = json.loads(Path(arq).read_text(encoding="utf-8"))
            return cls(d["atual"], {k: base64.b64decode(v, validate=True) for k, v in d["chaves"].items()})
        except (OSError, ValueError, KeyError, TypeError, AttributeError) as e:
            raise ErroCofre(f"não consegui ler o chaves.json ({type(e).__name__})") from None

    @staticmethod
    def criar(arq):
        """Primeira vez. Recusa passar por cima: chave perdida = dados de todo mundo perdidos."""
        Chaveiro._gravar(arq, {"atual": "k1", "chaves": {"k1": _nova()}}, novo=True)

    @staticmethod
    def acrescentar(arq):
        """Uma mestra nova vira a atual; a antiga fica até o `reembrulhar` terminar."""
        d = json.loads(Path(arq).read_text(encoding="utf-8"))
        nome = f"k{max(int(k[1:]) for k in d['chaves']) + 1}"
        d["chaves"][nome] = _nova()
        d["atual"] = nome
        Chaveiro._gravar(arq, d)
        return nome

    @staticmethod
    def _gravar(arq, d, novo=False):
        arq = Path(arq)
        alvo = arq if novo else arq.with_name(arq.name + ".novo")
        if not novo:
            alvo.unlink(missing_ok=True)
        with os.fdopen(os.open(str(alvo), os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w", encoding="utf-8") as f:
            json.dump(d, f, indent=1)
            f.flush()
            os.fsync(f.fileno())
        if not novo:
            os.replace(alvo, arq)

    def chaves_das_contas(self):
        """As chaves possíveis do banco de contas, a atual primeiro."""
        ordem = [self.atual] + [k for k in self._chaves if k != self.atual]
        return [_derivar(self._chaves[k], "contas").hex() for k in ordem]

    def segredo(self, para):
        """Chave de uso interno (ex.: resumo dos códigos de e-mail)."""
        return _derivar(self._chaves[self.atual], "segredo/" + para)

    def embrulhar(self, dek, pessoa_id):
        n = secrets.token_bytes(12)
        kek = _derivar(self._chaves[self.atual], "embrulho")
        return self.atual, n + AESGCM(kek).encrypt(n, dek, f"dek|{self.atual}|{pessoa_id}".encode())

    def desembrulhar(self, chave_id, pacote, pessoa_id):
        if chave_id not in self._chaves:
            raise ErroCofre("a chave-mestra desta pessoa não está no chaves.json")
        try:
            return AESGCM(_derivar(self._chaves[chave_id], "embrulho")).decrypt(
                pacote[:12], pacote[12:], f"dek|{chave_id}|{pessoa_id}".encode())
        except InvalidTag:
            raise ErroCofre("não consegui abrir a chave da pessoa") from None


# ---------------------------------------------------------- banco cifrado ---

def abrir_banco(arq, chave_hex):
    """Conexão SQLCipher. A chave vai crua (já é aleatória: não há senha para esticar)."""
    con = sql.connect(str(arq), timeout=30, check_same_thread=False)
    try:
        con.execute("PRAGMA cipher_log_level = NONE")   # chave errada já vira ErroCofre; o log dele só assusta
        con.execute(f"PRAGMA key = \"x'{chave_hex}'\"")
        con.execute("PRAGMA temp_store = MEMORY")       # ordenação grande não vai em claro para o disco
        con.execute("PRAGMA foreign_keys = ON")
        con.execute("SELECT COUNT(*) FROM sqlite_master").fetchone()
        con.execute("PRAGMA journal_mode = WAL")
    except sql.DatabaseError as e:
        con.close()
        if isinstance(e, sql.OperationalError) and "locked" in str(e):
            raise
        raise ErroCofre("não consegui abrir o banco") from None
    con.row_factory = sql.Row
    return con


# ----------------------------------------------------- o cofre da pessoa ----

class CofrePessoa:
    def __init__(self, dek):
        self._dek = dek

    def __repr__(self):
        return "<CofrePessoa>"                           # a chave nunca aparece em log nem em erro

    def banco(self, arq):
        return abrir_banco(arq, _derivar(self._dek, "banco/" + Path(arq).name).hex())

    def _aead(self, sal, rotulo):
        return AESGCM(_derivar(self._dek, "arquivo/" + rotulo, sal))

    def gravar(self, arq, rotulo, pedacos):
        """Cifra um fluxo de bytes em `arq` (atômico). Cada arquivo tem a própria chave (sal sorteado),
        então o contador de blocos pode ser o nonce. O último bloco leva uma marca: arquivo cortado,
        com blocos trocados ou trazido de outro `rotulo` não abre."""
        arq = Path(arq)
        arq.parent.mkdir(parents=True, exist_ok=True)
        sal = secrets.token_bytes(_SAL)
        aead, i, sobra, total = self._aead(sal, rotulo), 0, bytearray(), 0
        tmp = arq.with_name(arq.name + ".parte")
        try:
            with open(tmp, "wb") as f:
                f.write(MAGICO + sal)
                for p in pedacos:
                    sobra += p
                    total += len(p)
                    while len(sobra) > BLOCO:            # > e não >=: o último bloco nunca sai antes da hora
                        f.write(aead.encrypt(_nonce(i), bytes(sobra[:BLOCO]), b"meio"))
                        del sobra[:BLOCO]
                        i += 1
                f.write(aead.encrypt(_nonce(i), bytes(sobra), b"fim"))
                f.flush()
                os.fsync(f.fileno())
            os.replace(tmp, arq)
        finally:
            tmp.unlink(missing_ok=True)
        return total

    def ler(self, arq, rotulo):
        with self.leitor(arq, rotulo) as f:
            return f.read()

    def leitor(self, arq, rotulo):
        """O arquivo aberto para leitura, decifrando só o bloco pedido (o zipfile anda para a frente e
        para trás): nada em claro vai para o disco."""
        return io.BufferedReader(_Leitor(self, Path(arq), rotulo), BLOCO)


def _nonce(i):
    return struct.pack(">IQ", 0, i)


class _Leitor(io.RawIOBase):
    def __init__(self, cofre, arq, rotulo):
        super().__init__()
        self._f = open(arq, "rb")                        # fechado em close()
        cabeca = self._f.read(_CABECA)
        corpo = arq.stat().st_size - _CABECA
        if cabeca[:len(MAGICO)] != MAGICO or corpo < _TAG:
            self._f.close()
            raise ErroCofre("arquivo cifrado inválido")
        self._aead = cofre._aead(cabeca[len(MAGICO):], rotulo)
        self._ultimo = (corpo - 1) // (BLOCO + _TAG)
        self._tam = corpo - (self._ultimo + 1) * _TAG
        self._pos, self._i, self._bloco = 0, None, b""

    def readable(self):
        return True

    def seekable(self):
        return True

    def tell(self):
        return self._pos

    def seek(self, pos, de=0):
        self._pos = max(0, pos + (0 if de == 0 else self._pos if de == 1 else self._tam))
        return self._pos

    def _carregar(self, i):
        if i != self._i:
            self._f.seek(_CABECA + i * (BLOCO + _TAG))
            try:
                self._bloco = self._aead.decrypt(_nonce(i), self._f.read(BLOCO + _TAG),
                                                 b"fim" if i == self._ultimo else b"meio")
            except InvalidTag:
                raise ErroCofre("arquivo cifrado inválido") from None
            self._i = i

    def readinto(self, b):
        if self._pos >= self._tam:
            if self._tam == 0:
                self._carregar(0)                        # vazio também é conferido
            return 0
        self._carregar(self._pos // BLOCO)
        d = self._pos % BLOCO
        n = min(len(b), len(self._bloco) - d)
        b[:n] = self._bloco[d:d + n]
        self._pos += n
        return n

    def close(self):
        if not self.closed:
            self._f.close()
        super().close()
