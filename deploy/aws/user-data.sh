#!/bin/bash
# Modelo do script que o cloud-init executa uma vez, na primeira inicializacao
# do servidor. Os valores @@...@@ sao trocados por deploy/aws/criar.ps1.
# O progresso aparece no console da instancia:
#   aws ec2 get-console-output --instance-id <id> --latest --output text
set -u
exec > >(tee -a /var/log/srag-deploy.log) 2>&1

dizer() { echo "[srag] $(date +%H:%M:%S) $*" | tee /dev/console; }
falhar() { dizer "FALHA: $*"; exit 1; }

export DEBIAN_FRONTEND=noninteractive

dizer "instalando Docker e Git"
apt-get update -y >/dev/null || falhar "apt update"
apt-get install -y docker.io docker-compose-v2 git curl >/dev/null || falhar "instalacao de pacotes"
systemctl enable --now docker || falhar "docker"

dizer "baixando o codigo (ramo @@GIT_BRANCH@@)"
git clone --depth 1 --branch "@@GIT_BRANCH@@" "@@GIT_URL@@" /opt/srag || falhar "clone do repositorio"
cd /opt/srag/deploy || falhar "pasta deploy"

umask 077
cat > .env <<'FIM'
DB_ROOT_PASSWORD=@@DB_ROOT_PASSWORD@@
APP_DB_PASSWORD=@@APP_DB_PASSWORD@@
SITE_ADDRESS=@@SITE_ADDRESS@@
FIM

WEB_PASSWORD='@@WEB_PASSWORD@@'
if [ -n "$WEB_PASSWORD" ]; then
  dizer "configurando a senha de acesso"
  HASH=$(docker run --rm caddy:2-alpine caddy hash-password --plaintext "$WEB_PASSWORD") || falhar "hash da senha"
  printf 'basic_auth {\n\tadmin %s\n}\n' "$HASH" > auth.caddy
else
  : > auth.caddy
fi

dizer "construindo as imagens e iniciando (leva alguns minutos)"
if ! docker compose up -d --build; then
  docker compose logs --tail 25 2>&1 | tail -n 25 | tee /dev/console
  falhar "docker compose up"
fi

dizer "aguardando a API responder"
PRONTO=0
for i in $(seq 1 120); do
  if docker compose exec -T api python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/kpis').read()" >/dev/null 2>&1; then
    PRONTO=1
    break
  fi
  sleep 10
done
if [ "$PRONTO" != 1 ]; then
  docker compose ps 2>&1 | tee /dev/console
  docker compose logs --tail 20 db api 2>&1 | tail -n 30 | tee /dev/console
  falhar "a API nao respondeu a tempo"
fi

dizer "API no ar; rodando os testes"
docker compose exec -T api python -m unittest discover -s tests 2>&1 | tail -n 6 | tee /dev/console
dizer "CONCLUIDO"
