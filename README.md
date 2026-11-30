# Painel Epidemiológico de SRAG (SIVEP-Gripe 2019)

Aplicação Web interativa desenvolvida como projeto prático da disciplina de **Banco de Dados I**, voltada à exploração de indicadores clínicos, demográficos e geográficos dos casos hospitalizados de Síndrome Respiratória Aguda Grave (SRAG) no Brasil em 2019.

Os dados são provenientes do Portal de Dados Abertos do SUS (SIVEP-Gripe 2019), modelados e armazenados no banco relacional **`influ_db`** (MySQL) e consultados diretamente via SQL puro, sem o uso de ORM.

---

## Tecnologias Utilizadas

- **Banco de Dados:** MySQL (`influ_db`)
- **Backend:** Python, FastAPI, Uvicorn, `mysql-connector-python`, `python-dotenv` (versões em `backend/requirements.txt`)
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Recharts, React Simple Maps

**Ambiente testado:** Windows, MySQL 26.7, Python 3.14 e Node.js 26.13. O dump foi gerado no MySQL 8.0.46, mas a aplicação ainda não foi testada no MySQL 8.0 nem no Linux.

---

## Estrutura do Repositório

```text
painel-epidemiologico-srag/
├── database/
│   ├── ddl_influ_db.sql          # Modelo físico: 9 tabelas, chaves e restrições
│   ├── influ_dbPOPULADA.sql      # Dump com a estrutura e os dados (usado na instalação)
│   └── consultas_parte3.sql      # Consultas da Parte 3 (Q1 a Q6)
├── backend/
│   ├── .env.example              # Modelo de variáveis de ambiente do MySQL
│   ├── requirements.txt          # Dependências Python
│   ├── database.py               # Pool de conexões MySQL e executor de queries
│   ├── queries.py                # Consultas do painel e da Parte 3
│   ├── main.py                   # Endpoints REST da API e configuração de CORS
│   └── tests/                    # Testes de integração da API
└── frontend/
    ├── package.json
    └── src/
        ├── assets/               # Malha geográfica (GeoJSON/TopoJSON) das UFs
        ├── services/             # Cliente HTTP e tipagens TypeScript
        ├── components/           # Barra de filtros, KPIs, mapa, gráficos e tabela
        └── App.tsx               # Componente principal e controle de estado
```

---

## Funcionalidades

- **Filtros Globais Dinâmicos:** Filtragem simultânea por UF de notificação, sexo, faixa etária, agente etiológico e evolução clínica.
- **Indicadores Gerais (KPIs):** Total de notificações, internações em UTI, taxa de letalidade (%) e média de idade dos pacientes.
- **Panorama Geográfico e Temporal:** Mapa coroplético por UF, com destaque para os estados acima da referência nacional, e evolução semanal de casos em 2019.
- **Perfil Clínico e Sintomas:** Frequência de sintomas registrados, preservando sintomas sem ocorrência no recorte filtrado (`LEFT JOIN`).
- **Agentes Etiológicos e Desfechos:** Distribuição dos desfechos (cura, óbito por SRAG, óbito por outras causas e sem desfecho informado) por vírus identificado.
- **Explorador de Casos Críticos:** Listagem paginada de casos em UTI sem agente identificado, com as comorbidades registradas (quando houver) e exportação em CSV.
- **Consultas da Parte 3:** Aba com as seis consultas e o botão **Ver SQL**. Não usa os filtros globais. Inclui:
  - Q1: notificações com Influenza B sem vacina contra gripe;
  - Q2: ranking de municípios com óbitos acima da média dos municípios com pelo menos um óbito;
  - Q3: sintomas nos casos que evoluíram para óbito;
  - Q4: notificações no município de residência (paginada);
  - Q5: idade média nos óbitos;
  - Q6: ficha geral das notificações (paginada).

  Na Q4 e na Q6, o total de linhas é contado uma vez e guardado enquanto a API estiver ligada. Depois de reimportar o banco, reinicie a API.

---

## Como Executar Localmente

### 1. Banco de Dados (MySQL)

> **Atenção:** o dump apaga e recria as tabelas com os mesmos nomes. Não o importe sobre um banco que você queira preservar.

1. Crie o banco `influ_db` no seu MySQL local:

   ```sql
   CREATE DATABASE influ_db;
   ```

2. Importe o arquivo `database/influ_dbPOPULADA.sql` por uma das opções:

   - **Linha de comando do MySQL:**

     ```sql
     USE influ_db;
     SOURCE caminho/para/o/projeto/database/influ_dbPOPULADA.sql;
     ```

   - **MySQL Workbench:** abra **Server → Data Import**, marque **Import from Self-Contained File**, selecione o arquivo, escolha `influ_db` em **Default Target Schema** e clique em **Start Import**.

3. Crie um usuário só de leitura para a aplicação, escolhendo uma senha:

   ```sql
   CREATE USER 'srag_app'@'localhost' IDENTIFIED BY 'ESCOLHA_UMA_SENHA';
   GRANT SELECT ON influ_db.* TO 'srag_app'@'localhost';
   ```

### 2. Backend (FastAPI)

```bash
cd backend
python -m venv venv
```

Ative o ambiente virtual:

- **Windows (PowerShell):**
  ```powershell
  .\venv\Scripts\Activate.ps1
  ```
- **Linux / macOS:**
  ```bash
  source venv/bin/activate
  ```

Instale as dependências, configure o `.env` e inicie o servidor:

```bash
pip install -r requirements.txt
cp .env.example .env
# Edite o .env: DB_USER=srag_app e DB_PASSWORD com a senha escolhida
uvicorn main:app --reload
```

A API estará disponível em `http://localhost:8000` (documentação interativa em `http://localhost:8000/docs`).

#### Testes

Os testes leem o banco importado do dump, por isso precisam do MySQL ligado e do `.env` configurado. Na pasta `backend`, com o ambiente virtual ativado:

```bash
python -m unittest discover -s tests -v
```

### 3. Frontend (React)

Em um novo terminal:

```bash
cd frontend
npm install
npm run dev
```

A interface Web estará disponível em `http://localhost:5173`.

O mapa das UFs veio da [API de malhas do IBGE](https://servicodados.ibge.gov.br/api/docs/malhas?versao=3) e já está em `frontend/src/assets/br-states.json`.

---

## Integrantes do Grupo

- Bruno Bortolatto Carvalho
- Gabrielly de Freitas Ferreira
- Juliana Salarini
- Pedro Coelho Cavalcanti
- Vítor Fernandes de Carvalho Ambrizzi
