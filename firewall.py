# -*- coding: utf-8 -*-
"""
O Firewall do Windows deixa o iPhone chegar? (1.3.2, 15/11/2026)

O que aconteceu: a regra "Zay Health - receptor (8810)" ficou presa ao python.exe (o receptor
antigo); quando o receptor passou a morar no Zay Health.exe, o Windows (rede Pública) descartou as
conexões em silêncio e o iPhone esgotou o tempo — nenhum envio entrou por horas, sem aviso nenhum.

Aqui o app SÓ LÊ as regras (PowerShell, NetSecurity) e diz se a porta está liberada para ESTE
programa no perfil de rede atual; se não, devolve o comando que o dono roda como administrador.
Nunca mexe no Firewall (configuração de segurança é do dono).

`avaliar(...)` é a regra pura (testável); `conferir(...)` junta os dados do Windows; `Conferidor`
guarda o resultado por um minuto (a consulta leva alguns segundos).
"""
import json
import os
import subprocess
import sys
import threading
import time

NOME_REGRA = "Zay Health - receptor ({porta})"
_PERFIS = {"public": "Public", "private": "Private", "domainauthenticated": "Domain", "domain": "Domain"}


def _norm(p):
    return os.path.normcase(os.path.expandvars(str(p or "")).strip().strip('"'))


def _vale_para(campo, valor):
    """`campo` do Windows ('Any', '8810', ['80','8810'], 'Public, Private'...) contém `valor`?"""
    if campo is None:
        return True
    itens = campo if isinstance(campo, list) else [x.strip() for x in str(campo).split(",")]
    itens = [str(x).strip().lower() for x in itens if str(x).strip()]
    return not itens or "any" in itens or str(valor).lower() in itens


def _porta_vale(campo, porta):
    itens = campo if isinstance(campo, list) else [x.strip() for x in str(campo or "Any").split(",")]
    for it in itens:
        it = str(it).strip()
        if it.lower() in ("any", ""):
            return True
        if "-" in it:
            try:
                a, b = (int(x) for x in it.split("-", 1))
                if a <= porta <= b:
                    return True
            except ValueError:
                continue
        elif it == str(porta):
            return True
    return False


def _cita_a_porta(campo, porta):
    itens = campo if isinstance(campo, list) else [x.strip() for x in str(campo or "").split(",")]
    return any(str(x).strip() == str(porta) for x in itens)


def _perfil_vale(campo, perfis):
    if campo is None or str(campo).strip().lower() in ("any", ""):
        return True
    dela = {x.strip().lower() for x in str(campo).split(",")}
    return any(p.lower() in dela for p in perfis)


def avaliar(regras, perfis, porta, programa, firewall_ligado=True):
    """→ {'libera': bool, 'motivo': str, 'regraPresa': nome|None}. Bloqueio vence permissão (é
    assim no Windows). `perfis`: os perfis das redes ativas ('Public', 'Private', 'Domain')."""
    if not firewall_ligado:
        return {"libera": True, "motivo": "firewall do Windows desligado nesta rede", "regraPresa": None}
    prog = _norm(programa)
    libera = bloqueia = False
    presa = None
    for r in regras:
        if str(r.get("acao", "")).lower() not in ("allow", "block"):
            continue
        if not _vale_para(r.get("protocolo"), "tcp") or not _porta_vale(r.get("porta"), porta):
            continue
        if not _perfil_vale(r.get("perfil"), perfis):
            continue
        rp = r.get("programa")
        do_programa = rp is None or str(rp).strip().lower() in ("any", "") or _norm(rp) == prog
        if not do_programa:
            # libera ESTA porta (citada pelo número), mas só para OUTRO programa — a regra presa
            if str(r.get("acao")).lower() == "allow" and _cita_a_porta(r.get("porta"), porta):
                presa = presa or r.get("nome")
            continue
        if str(r.get("acao")).lower() == "block":
            bloqueia = True
        else:
            libera = True
    if bloqueia:
        return {"libera": False, "motivo": "há uma regra do Firewall BLOQUEANDO o Zay Health nesta porta",
                "regraPresa": presa}
    if libera:
        return {"libera": True, "motivo": "porta liberada para o Zay Health", "regraPresa": None}
    if presa:
        return {"libera": False, "motivo": f"a regra \"{presa}\" libera a porta só para outro programa "
                "(como o receptor antigo, pelo Python), não para o Zay Health", "regraPresa": presa}
    return {"libera": False, "motivo": "nenhuma regra do Firewall libera esta porta", "regraPresa": None}


def comando(porta, regra_presa=None):
    """O que o dono roda no PowerShell como administrador (sem caminho de pasta da máquina)."""
    if regra_presa:
        return f'Set-NetFirewallRule -DisplayName "{regra_presa}" -Program Any'
    return (f'New-NetFirewallRule -DisplayName "{NOME_REGRA.format(porta=porta)}" -Direction Inbound '
            f'-Action Allow -Protocol TCP -LocalPort {porta} -RemoteAddress LocalSubnet -Profile Any')


_SCRIPT = r"""
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$ErrorActionPreference = 'SilentlyContinue'
# a interface COM do Firewall (HNetCfg.FwPolicy2): lê TODAS as regras rápido e sem administrador
# (Get-NetFirewallPortFilter leva ~20 s e nega parte das regras sem elevação)
$fw = New-Object -ComObject HNetCfg.FwPolicy2
$porta = '__PORTA__'; $exe = '__EXE__'
function Perfis($m) { if ($m -eq 0x7FFFFFFF) { return 'Any' }; $n = @(); if ($m -band 1) { $n += 'Domain' }; if ($m -band 2) { $n += 'Private' }; if ($m -band 4) { $n += 'Public' }; return ($n -join ', ') }
# regra de app da Store (pacote: tem LocalUserOwner/LocalAppPackageId) ou de serviço NÃO vale para
# um .exe comum, mesmo aparecendo sem programa no COM (Teams, Game Bar... liberariam tudo por engano)
$lista = @($fw.Rules | Where-Object { $_.Enabled -and $_.Direction -eq 1 -and ($_.Protocol -eq 6 -or $_.Protocol -eq 256) -and
    -not [string]$_.LocalAppPackageId -and -not [string]$_.LocalUserOwner -and
    (-not [string]$_.serviceName -or [string]$_.serviceName -eq '*') } | Where-Object {
    $lp = [string]$_.LocalPorts; $ap = [string]$_.ApplicationName
    ($lp -eq '*' -or $lp -eq '' -or (',' + $lp + ',') -match (',' + $porta + ',') -or $lp -match '-') -and ($ap -eq '' -or $ap -ieq $exe -or $lp -ne '*')
  } | ForEach-Object {
    [pscustomobject]@{ nome = $_.Name; acao = $(if ($_.Action -eq 1) { 'Allow' } else { 'Block' }); perfil = (Perfis $_.Profiles);
      protocolo = $(if ($_.Protocol -eq 6) { 'TCP' } else { 'Any' }); porta = @(([string]$_.LocalPorts).Replace('*', 'Any').Split(','));
      programa = $(if ([string]$_.ApplicationName) { [string]$_.ApplicationName } else { 'Any' }) } })
$atual = $fw.CurrentProfileTypes
$perfis = @(); foreach ($b in 1, 2, 4) { if ($atual -band $b) { $perfis += @{1 = 'Domain'; 2 = 'Private'; 4 = 'Public'}[$b] } }
$ligado = $false; foreach ($b in 1, 2, 4) { if (($atual -band $b) -and $fw.FirewallEnabled($b)) { $ligado = $true } }
[pscustomobject]@{ regras = $lista; perfis = $perfis; ligado = $ligado } | ConvertTo-Json -Depth 4 -Compress
"""


def conferir(porta, programa=None, rodar=None):
    """Consulta o Windows. → {'verificado', 'libera', 'motivo', 'comando', 'conferidoEm'}.
    Fora do Windows (ou se a consulta falhar) `verificado` é False e nada se afirma."""
    programa = programa or sys.executable
    agora = int(time.time())
    if os.name != "nt" and rodar is None:
        return {"verificado": False, "libera": None, "motivo": "só no Windows", "comando": None, "conferidoEm": agora}
    script = _SCRIPT.replace("__PORTA__", str(int(porta))).replace("__EXE__", str(programa).replace("'", "''"))
    try:
        if rodar:
            bruto = rodar(script)
        else:
            r = subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", script],
                               capture_output=True, timeout=45,
                               creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
            bruto = r.stdout.decode("utf-8", errors="replace")
        d = json.loads(bruto.strip() or "{}")
    except Exception as e:  # noqa: BLE001
        return {"verificado": False, "libera": None, "motivo": f"não consegui ler o Firewall ({type(e).__name__})",
                "comando": None, "conferidoEm": agora}
    regras = d.get("regras") or []
    if isinstance(regras, dict):
        regras = [regras]
    perfis = [_PERFIS.get(str(p).lower(), str(p)) for p in (d.get("perfis") or [])] or ["Public"]
    res = avaliar(regras, perfis, int(porta), programa, bool(d.get("ligado", True)))
    return {"verificado": True, "libera": res["libera"], "motivo": res["motivo"],
            "comando": None if res["libera"] else comando(porta, res["regraPresa"]), "conferidoEm": agora}


class Conferidor:
    """Guarda a última conferência por `validade` s e roda a consulta numa thread (o HTTP não espera)."""

    def __init__(self, porta, programa=None, validade=60, rodar=None):
        self.porta, self.programa, self.validade, self._rodar = porta, programa, validade, rodar
        self._trava = threading.Lock()
        self._ultimo = None
        self._rodando = False

    def estado(self, forcar=False, esperar=False):
        with self._trava:
            velho = self._ultimo is None or forcar or time.time() - self._ultimo["conferidoEm"] > self.validade
            disparar = velho and not self._rodando
            if disparar:
                self._rodando = True
        if disparar:
            t = threading.Thread(target=self._rodar_agora, name="zay-firewall", daemon=True)
            t.start()
            if esperar or self._ultimo is None:
                t.join(timeout=50)
        return self._ultimo or {"verificado": False, "libera": None, "motivo": "conferindo…", "comando": None,
                                "conferidoEm": int(time.time())}

    def _rodar_agora(self):
        try:
            r = conferir(self.porta, self.programa, self._rodar)
            with self._trava:
                self._ultimo = r
        finally:
            self._rodando = False
