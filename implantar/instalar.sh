#!/usr/bin/env bash
# Roda DENTRO do container, como root (quem chama é o montar.sh). Instala a versão nova ao lado da antiga, faz
# backup, troca, e confere; se a nova não responder, volta para a anterior.
set -euo pipefail
NOME="$1"; FUSO="$2"
PACOTE="$(cd "$(dirname "$0")/.." && pwd)"
BASE=/opt/zay-health
umask 022
export DEBIAN_FRONTEND=noninteractive LC_ALL=C.UTF-8

echo "== sistema"
ln -sf "/usr/share/zoneinfo/$FUSO" /etc/localtime; echo "$FUSO" > /etc/timezone
apt-get update -qq
apt-get install -y -qq python3 python3-venv curl ca-certificates tzdata unattended-upgrades >/dev/null
printf '%s\n' 'APT::Periodic::Update-Package-Lists "1";' 'APT::Periodic::Unattended-Upgrade "1";' > /etc/apt/apt.conf.d/20auto-upgrades
# ninguém entra por SSH aqui: administra-se pelo Proxmox (pct exec / pct enter)
systemctl disable --now ssh.service ssh.socket >/dev/null 2>&1 || true
id zay >/dev/null 2>&1 || useradd --system --home-dir /var/lib/zay-health --shell /usr/sbin/nologin zay

echo "== Zay Health"
VERSAO="$(sed -n 's/^VERSAO = "\(.*\)"/\1/p' "$PACOTE/servidor/zay/__init__.py")"
NOVA="$BASE/versoes/$VERSAO-$(date +%Y%m%d%H%M%S)"
mkdir -p "$NOVA"
cp -r "$PACOTE/servidor/zay" "$PACOTE/web/dist" "$NOVA/"
mv "$NOVA/dist" "$NOVA/site"
python3 -m venv "$NOVA/venv"
# só pacotes prontos, nas versões e com os hashes do requirements.txt
"$NOVA/venv/bin/pip" install -q --disable-pip-version-check --require-hashes --only-binary=:all: -r "$PACOTE/servidor/requirements.txt"
"$NOVA/venv/bin/python" -m compileall -q "$NOVA/zay"
chmod -R u=rwX,go=rX "$NOVA"
mkdir "$NOVA/sistema"
install -m 0644 "$PACOTE"/implantar/zay-health*.service "$PACOTE"/implantar/zay-health*.timer "$NOVA/sistema/"
install -m 0755 "$PACOTE/implantar/zay-health" "$NOVA/sistema/"
# cada versão leva as próprias units e o próprio comando: voltar atrás volta tudo
usar() {
  install -m 0644 "$1"/sistema/zay-health*.service "$1"/sistema/zay-health*.timer /etc/systemd/system/
  # em /usr/bin, e não em /usr/local/bin: o "pct exec" do Proxmox não procura lá
  install -m 0755 "$1/sistema/zay-health" /usr/bin/zay-health
  rm -f /usr/local/bin/zay-health
  ln -sfn "$1" "$BASE/atual"
  systemctl daemon-reload
}

echo "== Tailscale"
command -v tailscale >/dev/null || curl -fsSL https://tailscale.com/install.sh | sh
if ! tailscale status >/dev/null 2>&1; then
  echo "Abra o link abaixo no navegador e entre com a SUA conta da Tailscale."
  tailscale up --hostname="$NOME"
fi

ANTIGA=""
if [ -L "$BASE/atual" ]; then ANTIGA="$(readlink -f "$BASE/atual")"; fi
PRONTO=""
if [ -f /etc/zay-health/config.json ] && [ -f /etc/zay-health/segredos/segredos.json ] && [ -f /etc/zay-health/segredos/chaves.json ]; then PRONTO=1; fi
if [ -n "$ANTIGA" ] && [ -n "$PRONTO" ] && [ -f /var/lib/zay-health/contas.db ]; then
  echo "== backup antes de atualizar"
  if ! systemctl start zay-health-tarefa@backup.service; then
    journalctl -u zay-health-tarefa@backup -n 15 --no-pager -o cat || true
    # quem faz este backup é a versão ANTIGA: se o defeito for dela, a correção precisa poder entrar
    R=""; read -r -p "O backup não ficou completo. Atualizar mesmo assim? Digite sim para continuar: " R || true
    [ "$R" = "sim" ] || { echo "Parei sem trocar nada."; rm -rf "$NOVA"; exit 1; }
  fi
fi
usar "$NOVA"
R=0
if [ -n "$PRONTO" ]; then zay-health publicar || R=$?; else zay-health configurar || R=$?; fi
if [ "$R" = 1 ]; then
  journalctl -u zay-health -n 20 --no-pager || true
  if [ -n "$ANTIGA" ] && [ -n "$PRONTO" ]; then
    echo "A versão nova não respondeu: voltando para a anterior."
    usar "$ANTIGA"
    systemctl restart zay-health.service
    zay-health esperar && echo "A versão anterior está no ar." || echo "A versão anterior também não respondeu: o problema não é a atualização."
  fi
fi
[ "$R" = 0 ] || { echo "A instalação não terminou. Resolva o que está acima e rode o enviar.ps1 de novo."; exit 1; }
# guarda as três últimas versões
ls -1dt "$BASE"/versoes/* | tail -n +4 | while read -r v; do [ "$v" = "$(readlink -f "$BASE/atual")" ] || rm -rf "$v"; done
rm -rf /root/pacote.tgz
zay-health estado
