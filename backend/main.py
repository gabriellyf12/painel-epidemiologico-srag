"""API REST do Painel Epidemiologico de SRAG."""
import csv
import io
import logging
from functools import lru_cache
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, Query, Response
from fastapi.middleware.cors import CORSMiddleware
from mysql.connector import Error as ErroMySQL

import queries
from database import execute_query

logger = logging.getLogger("uvicorn.error")

app = FastAPI(title="Painel Epidemiológico de SRAG")

# Permite que o frontend (Vite) acesse a API. Somente leitura.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["GET"],
)

# Codigos do dicionario de dados. Nao ha tabela de dominio para a evolucao.
EVOLUCOES = {
    1: "Cura",
    2: "Óbito",
    3: "Óbito por outras causas",
    9: "Ignorado",
}


def consultar(sql, parametros=()):
    """Executa a consulta e converte falhas do banco em resposta HTTP 503."""
    try:
        return execute_query(sql, parametros)
    except ErroMySQL:
        # O detalhe do erro fica no log do servidor, nao vai para o navegador
        logger.exception("Falha ao consultar o banco")
        raise HTTPException(status_code=503, detail="Banco de dados indisponível")


def filtros_globais(
    uf: Annotated[str | None, Query(pattern="^[A-Z]{2}$")] = None,
    sexo: Annotated[str | None, Query(pattern="^[MFI]$")] = None,
    idade_min: Annotated[int | None, Query(ge=0, le=130)] = None,
    idade_max: Annotated[int | None, Query(ge=0, le=130)] = None,
    agente: Annotated[str | None, Query(max_length=10)] = None,
    evolucao: Annotated[int | None, Query(ge=1, le=9)] = None,
):
    """Query parameters opcionais, compartilhados pelas rotas do painel."""
    if idade_min is not None and idade_max is not None and idade_min > idade_max:
        raise HTTPException(
            status_code=422, detail="idade_min não pode ser maior que idade_max"
        )
    return {
        "uf": uf,
        "sexo": sexo,
        "idade_min": idade_min,
        "idade_max": idade_max,
        "agente": agente,
        "evolucao": evolucao,
    }


Filtros = Annotated[dict, Depends(filtros_globais)]

# Limites da paginacao, usados por todas as rotas paginadas
Pagina = Annotated[int, Query(ge=1, le=1_000_000)]
Tamanho = Annotated[int, Query(ge=1, le=100)]


def decimal_para_float(valor, casas=1):
    """O MySQL devolve Decimal; sem dados, devolve NULL (None)."""
    return None if valor is None else round(float(valor), casas)


@app.get("/api/filtros")
def opcoes_dos_filtros():
    """Opcoes exibidas na barra de filtros."""
    return {
        "ufs": [linha["uf"] for linha in consultar(queries.FILTRO_UFS)],
        "sexos": [linha["sexo"] for linha in consultar(queries.FILTRO_SEXOS)],
        "agentes": consultar(queries.FILTRO_AGENTES),
        "evolucoes": [
            {"codigo": codigo, "descricao": descricao}
            for codigo, descricao in EVOLUCOES.items()
        ],
    }


@app.get("/api/kpis")
def kpis(filtros: Filtros):
    """Indicadores gerais do recorte."""
    linha = consultar(queries.PAINEL_KPIS, filtros)[0]
    return {
        "total_notificacoes": int(linha["total_notificacoes"]),
        "internacoes_uti": int(linha["internacoes_uti"]),
        "obitos": int(linha["obitos"]),
        "letalidade": decimal_para_float(linha["letalidade"]),
        "media_idade": decimal_para_float(linha["media_idade"]),
    }


@app.get("/api/panorama-uf")
def panorama_uf(filtros: Filtros):
    """Casos e letalidade por UF, comparados com a referencia nacional."""
    resultado = []
    for linha in consultar(queries.PAINEL_PANORAMA_UF, filtros):
        letalidade = linha["letalidade"]
        nacional = linha["letalidade_nacional"]
        media_casos = linha["media_casos_por_uf"]
        resultado.append(
            {
                "uf": linha["uf"],
                "total_casos": int(linha["total_casos"]),
                "obitos": int(linha["obitos"]),
                "letalidade": decimal_para_float(letalidade),
                "letalidade_nacional": decimal_para_float(nacional),
                "media_casos_por_uf": decimal_para_float(media_casos),
                # Compara antes de arredondar
                "letalidade_acima_da_media": (
                    letalidade is not None
                    and nacional is not None
                    and letalidade > nacional
                ),
                "casos_acima_da_media": linha["total_casos"] > media_casos,
            }
        )
    return resultado


@app.get("/api/sintomas")
def sintomas(filtros: Filtros):
    """Frequencia de cada sintoma, inclusive os sem ocorrencia."""
    return consultar(queries.PAINEL_SINTOMAS, filtros)


@app.get("/api/agentes")
def agentes(filtros: Filtros):
    """Desfechos por agente etiologico."""
    return consultar(queries.PAINEL_AGENTES, filtros)


@app.get("/api/casos-criticos")
def casos_criticos(
    filtros: Filtros,
    pagina: Pagina = 1,
    tamanho: Tamanho = 20,
):
    """Lista paginada de casos em UTI sem agente detectado."""
    total = consultar(queries.PAINEL_CASOS_CRITICOS_TOTAL, filtros)[0]["total"]
    itens = consultar(
        queries.PAINEL_CASOS_CRITICOS_PAGINA,
        {**filtros, "limite": tamanho, "deslocamento": (pagina - 1) * tamanho},
    )
    return {"total": total, "pagina": pagina, "tamanho": tamanho, "itens": itens}


@app.get("/api/casos-criticos/exportar")
def exportar_casos_criticos(filtros: Filtros):
    """Todos os casos criticos do recorte em CSV."""
    linhas = consultar(queries.PAINEL_CASOS_CRITICOS, filtros)
    colunas = [
        "numero_notificacao",
        "data_notificacao",
        "data_primeiros_sintomas",
        "sexo",
        "idade",
        "municipio",
        "uf",
        "evolucao",
        "suporte_ventilatorio",
        "comorbidades",
    ]
    arquivo = io.StringIO()
    # Ponto e virgula e a marca BOM facilitam a abertura no Excel em portugues
    escritor = csv.DictWriter(arquivo, fieldnames=colunas, delimiter=";")
    escritor.writeheader()
    escritor.writerows(linhas)
    return Response(
        content=arquivo.getvalue().encode("utf-8-sig"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="casos_criticos.csv"'},
    )


@app.get("/api/sazonalidade")
def sazonalidade(filtros: Filtros):
    """Notificacoes e obitos por semana epidemiologica de 2019."""
    return [
        {
            "semana": int(linha["semana"]),
            "notificacoes": int(linha["notificacoes"]),
            "obitos": int(linha["obitos"]),
        }
        for linha in consultar(queries.PAINEL_SAZONALIDADE, filtros)
    ]


# ---------------------------------------------------------------------------
# Consultas da Parte 3 (numeracao do relatorio). Nao usam os filtros globais.
# ---------------------------------------------------------------------------


@lru_cache(maxsize=None)
def contar_linhas(sql_total):
    """Conta as linhas uma vez e guarda o total enquanto a API estiver ligada.

    A contagem da Q6 e demorada e os dados nao mudam durante o uso. Se o banco
    for reimportado, reinicie a API. Uma falha nao e guardada.
    """
    return consultar(sql_total)[0]["total"]


def pagina_parte3(sql_pagina, sql_total, pagina, tamanho):
    itens = consultar(
        sql_pagina, {"limite": tamanho, "deslocamento": (pagina - 1) * tamanho}
    )
    return {
        "total": contar_linhas(sql_total),
        "pagina": pagina,
        "tamanho": tamanho,
        "itens": itens,
    }


@app.get("/api/parte3/q1")
def parte3_q1():
    """Q1: notificacoes com Influenza B e resposta "nao" para vacina da gripe."""
    return consultar(queries.P3_Q1)[0]


@app.get("/api/parte3/q2")
def parte3_q2():
    """Q2: municipios com numero de obitos acima da media."""
    return consultar(queries.P3_Q2)


@app.get("/api/parte3/q3")
def parte3_q3():
    """Q3: frequencia de todos os sintomas nos casos que evoluiram para obito."""
    return consultar(queries.P3_Q3)


@app.get("/api/parte3/q4")
def parte3_q4(pagina: Pagina = 1, tamanho: Tamanho = 20):
    """Q4: notificacoes registradas no mesmo municipio de residencia."""
    return pagina_parte3(queries.P3_Q4_PAGINA, queries.P3_Q4_TOTAL, pagina, tamanho)


@app.get("/api/parte3/q5")
def parte3_q5():
    """Q5: media de idade nos obitos."""
    media = consultar(queries.P3_Q5)[0]["media_idade"]
    return {"media_idade": decimal_para_float(media)}


@app.get("/api/parte3/q6")
def parte3_q6(pagina: Pagina = 1, tamanho: Tamanho = 20):
    """Q6: ficha geral das notificacoes."""
    return pagina_parte3(queries.P3_Q6_PAGINA, queries.P3_Q6_TOTAL, pagina, tamanho)


@app.get("/api/parte3/sql")
def parte3_sql():
    """Texto das consultas executadas, exibido pelo botao "Ver SQL"."""
    executadas = {
        "q1": queries.P3_Q1,
        "q2": queries.P3_Q2,
        "q3": queries.P3_Q3,
        "q4": queries.P3_Q4_PAGINA,
        "q5": queries.P3_Q5,
        "q6": queries.P3_Q6_PAGINA,
    }
    return {nome: sql.strip() for nome, sql in executadas.items()}
