#!/usr/bin/env bash
# Installeert of vernieuwt KerstKennis. Raakt alleen /opt/kerstkennis, de dienst "kerstkennis"
# en (als ufw aanstaat) één extra firewallregel voor de spelpoort.
#   installeren/vernieuwen:  bash install.sh
#   alles verwijderen:       bash install.sh weg
set -euo pipefail
REPO="Precies-beheer/kerstkennis"; DIR=/opt/kerstkennis; PORT="${PORT:-3090}"; NODE=v22.24.0
stop() { echo; echo "GESTOPT: $*" >&2; exit 1; }
[ "$(id -u)" = 0 ] || stop "voer dit uit als root (of zet er sudo voor)."
command -v systemctl >/dev/null || stop "systemd ontbreekt op deze server."

if [ "${1:-}" = weg ]; then
  P=$(sed -n 's/^PORT=//p' $DIR/app/.env 2>/dev/null || true); P=${P:-$PORT}
  systemctl disable --now kerstkennis 2>/dev/null || true
  if [ -f $DIR/ufw-toegevoegd ]; then ufw delete allow "$P/tcp" || true; fi
  rm -f /etc/systemd/system/kerstkennis.service; systemctl daemon-reload; rm -rf $DIR; userdel kerstkennis 2>/dev/null || true
  echo "KerstKennis is verwijderd en poort $P is weer dicht."; exit 0
fi

case "$(uname -m)" in
  x86_64) ARCH=x64; SHA=041b90ba23e6cdf953295aa9eb437e4eba1e161eb492d52b63c1860ae428a463;;
  aarch64) ARCH=arm64; SHA=c43161714546e5d65752727747aa2cec49248b03429bc26d406a8c1b097cee85;;
  *) stop "onbekend type processor: $(uname -m)";;
esac
if [ -f $DIR/app/.env ]; then P=$(sed -n 's/^PORT=//p' $DIR/app/.env); PORT=${P:-$PORT}; fi
BEZET=$(ss -Htln "sport = :$PORT" 2>/dev/null || true)
if ! systemctl is-active -q kerstkennis && [ -n "$BEZET" ]; then stop "poort $PORT is al in gebruik door iets anders. Kies een andere: PORT=3091 bash install.sh"; fi

mkdir -p $DIR; T=$(mktemp -d $DIR/tijdelijk.XXXX); trap 'rm -rf "$T"' EXIT
if [ "$($DIR/node -v 2>/dev/null || true)" != "$NODE" ]; then
  echo "1/4 Node.js ophalen (alleen voor dit spel)..."
  curl -fsSL --retry 3 -o "$T/node.tgz" "https://nodejs.org/dist/$NODE/node-$NODE-linux-$ARCH.tar.gz" || stop "Node.js ophalen mislukt."
  echo "$SHA  $T/node.tgz" | sha256sum -c --quiet || stop "het Node.js-bestand klopt niet."
  tar -xzf "$T/node.tgz" -C "$T" --strip-components=2 "node-$NODE-linux-$ARCH/bin/node"; mv "$T/node" $DIR/node; rm -f "$T/node.tgz"
fi
echo "2/4 Spel ophalen..."
mkdir "$T/app"
HIER=$(cd "$(dirname "${BASH_SOURCE[0]:-/}")" && pwd)
if [ -f "$HIER/deploy/node_modules.tar.gz" ] && [ "$HIER" != $DIR/app ]; then
  # script staat in een gedownloade kopie van het spel: gebruik die
  tar -C "$HIER" --exclude=.git --exclude=node_modules --exclude=shots --exclude=.env -cf - . | tar -xf - -C "$T/app"
else
  curl -fsSL --retry 3 -o "$T/app.tgz" "https://codeload.github.com/$REPO/tar.gz/refs/heads/main" || stop "het spel ophalen mislukt. Staat de repository op openbaar?"
  tar -xzf "$T/app.tgz" -C "$T/app" --strip-components=1
fi
tar -xzf "$T/app/deploy/node_modules.tar.gz" -C "$T/app"
if [ -f $DIR/app/.env ]; then cp $DIR/app/.env "$T/app/.env"; else sed "s/^PORT=.*/PORT=$PORT/" "$T/app/.env.example" > "$T/app/.env"; fi
$DIR/node "$T/app/scripts/check-questions.js" > "$T/check.txt" 2>&1 || { tail -5 "$T/check.txt"; stop "er zit een fout in de vragen. Het oude spel blijft gewoon draaien."; }

echo "3/4 Dienst instellen..."
id kerstkennis >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin kerstkennis
rm -rf $DIR/oud; if [ -d $DIR/app ]; then mv $DIR/app $DIR/oud; fi; mv "$T/app" $DIR/app; chown -R root:root $DIR/app $DIR/node; chmod -R a+rX $DIR/app; chmod 755 $DIR $DIR/node
cp $DIR/app/deploy/kerstkennis.service /etc/systemd/system/kerstkennis.service
systemctl daemon-reload; systemctl enable -q kerstkennis; systemctl restart kerstkennis
MUUR=$(ufw status 2>/dev/null || true)
if [[ "$MUUR" == *"Status: active"* ]] && ! grep -qE "^$PORT(/tcp)? +ALLOW" <<<"$MUUR"; then ufw allow "$PORT/tcp" comment KerstKennis; touch $DIR/ufw-toegevoegd; fi

echo "4/4 Controleren..."
BP=$(sed -n 's/^BASE_PATH=//p' $DIR/app/.env); ok=
for _ in $(seq 1 20); do if curl -fsS "http://127.0.0.1:$PORT$BP/health" 2>/dev/null; then ok=1; break; fi; sleep 1; done; echo
if [ -z "$ok" ]; then journalctl -u kerstkennis -n 15 --no-pager; stop "het spel start niet. Stuur de regels hierboven door."; fi
IP=$(hostname -I | awk '{print $1}')
echo; free -m | sed -n '1,2p'; echo
echo "KLAAR! Open op de televisie:  http://$IP:$PORT$BP/tv"
