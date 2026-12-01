#!/bin/bash
# Roda uma unica vez, depois de 01-dump.sql, na primeira criacao do volume.
# Cria o usuario da aplicacao com permissao somente de leitura.
set -e

mysql -uroot -p"$MYSQL_ROOT_PASSWORD" --database=mysql <<SQL
CREATE USER 'srag_app'@'%' IDENTIFIED BY '${APP_DB_PASSWORD}';
GRANT SELECT ON influ_db.* TO 'srag_app'@'%';
SQL
