#!/usr/bin/env bash
# Roda no mini PC (shell do Proxmox, como root); quem chama é o enviar.ps1. Cria o container do Zay Health com a
# Tailscale dentro e instala (ou atualiza) o servidor. Pode rodar de novo: aproveita o que existe e não toca em
# nenhuma outra máquina do Proxmox.
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"
NOME="${ZAY_NOME:-zay-health}"
FUSO="${ZAY_FUSO:-America/Sao_Paulo}"
SEGREDOS="/var/lib/zay-segredos/$NOME"
command -v pct >/dev/null || { echo "Isto roda no Proxmox (o comando pct não existe aqui)."; exit 1; }

CTID="$(pct list | awk -v n="$NOME" 'NR>1 && $NF==n {print $1; exit}')"
if [ -z "$CTID" ]; then
  CTID="${ZAY_CTID:-$(pvesh get /cluster/nextid)}"
  DEPOSITO="${ZAY_DEPOSITO:-$(pvesm status -content rootdir | awk 'NR>1 && $3=="active" {print $1; exit}')}"
  MODELOS="$(pvesm status -content vztmpl | awk 'NR>1 && $3=="active" {print $1; exit}')"
  [ -n "$DEPOSITO" ] && [ -n "$MODELOS" ] || { echo "Não achei onde guardar o container (pvesm status)."; exit 1; }
  echo "== baixando o Debian"
  pveam update >/dev/null
  # a lista traz o mesmo Debian para mais de um processador (amd64, arm64): só serve o deste computador
  ARQ="$(dpkg --print-architecture)"
  MODELO="$(pveam available --section system | awk -v a="_$ARQ." '$2 ~ /^debian-1[23]-standard/ && index($2, a) {print $2}' | sort -V | tail -1)"
  [ -n "$MODELO" ] || { echo "Nenhum modelo do Debian 12 ou 13 para $ARQ na lista do Proxmox."; exit 1; }
  pveam list "$MODELOS" | grep -q "$MODELO" || pveam download "$MODELOS" "$MODELO"
  echo "== criando o container $CTID ($NOME) em $DEPOSITO"
  pct create "$CTID" "$MODELOS:vztmpl/$MODELO" --hostname "$NOME" --unprivileged 1 --features nesting=1 \
    --cores 2 --memory "${ZAY_MEMORIA:-2048}" --swap 512 --rootfs "$DEPOSITO:${ZAY_DISCO:-32}" \
    --net0 name=eth0,bridge=vmbr0,ip=dhcp,firewall=1 --onboot 1 --description "Zay Health Cloud"
  # a Tailscale precisa do /dev/net/tun dentro do container
  printf '%s\n' "lxc.cgroup2.devices.allow: c 10:200 rwm" \
    "lxc.mount.entry: /dev/net/tun dev/net/tun none bind,create=file" >> "/etc/pve/lxc/$CTID.conf"
fi

# As chaves moram no Proxmox, fora do disco do container: assim o backup do container (vzdump) leva os dados
# cifrados e NÃO leva a chave. 100000 é o root de dentro de um container sem privilégio.
if ! pct config "$CTID" | grep -q "mp=/etc/zay-health/segredos"; then
  install -d -m 0711 /var/lib/zay-segredos
  install -d -m 0700 -o 100000 -g 100000 "$SEGREDOS"
  [ "$(pct status "$CTID")" = "status: running" ] && pct shutdown "$CTID"
  pct set "$CTID" -mp0 "$SEGREDOS,mp=/etc/zay-health/segredos"
fi

[ "$(pct status "$CTID")" = "status: running" ] || pct start "$CTID"
echo "== esperando a rede do container"
for _ in $(seq 1 30); do pct exec "$CTID" -- getent hosts deb.debian.org >/dev/null 2>&1 && break; sleep 2; done
pct exec "$CTID" -- getent hosts deb.debian.org >/dev/null || { echo "O container está sem internet."; exit 1; }

pct exec "$CTID" -- sh -c 'rm -rf /root/pacote && mkdir -p /root/pacote'
pct push "$CTID" "$AQUI/pacote.tgz" /root/pacote.tgz
pct exec "$CTID" -- tar -xzf /root/pacote.tgz -C /root/pacote --no-same-owner
pct exec "$CTID" -- bash /root/pacote/implantar/instalar.sh "$NOME" "$FUSO"
echo
echo "Container $CTID. Para cuidar dele:  pct exec $CTID -- zay-health"
