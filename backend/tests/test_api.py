"""Testes de integracao da API.

Precisam do MySQL ligado, do banco influ_db importado do dump do repositorio e
do arquivo backend/.env. Apenas leem o banco. Os numeros esperados valem para
esses dados.

Na pasta backend, com o ambiente virtual ativado:

    python -m unittest discover -s tests -v
"""
import http.client
import json
import re
import sys
import threading
import time
import unittest
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

import uvicorn  # noqa: E402

import main  # noqa: E402
import queries  # noqa: E402

servidor = None
thread = None
porta = None


def setUpModule():
    """Sobe a API em uma porta livre, escolhida pelo sistema."""
    global servidor, thread, porta
    servidor = uvicorn.Server(
        uvicorn.Config(main.app, host="127.0.0.1", port=0, log_level="warning")
    )
    thread = threading.Thread(target=servidor.run, daemon=True)
    thread.start()
    limite = time.time() + 20
    while not servidor.started:
        if time.time() > limite:
            raise RuntimeError("a API nao iniciou")
        time.sleep(0.05)
    porta = servidor.servers[0].sockets[0].getsockname()[1]


def tearDownModule():
    servidor.should_exit = True
    thread.join(10)


def obter(caminho, cabecalhos=None):
    """Faz um GET mantendo a conexao aberta, como um navegador."""
    conexao = http.client.HTTPConnection("127.0.0.1", porta, timeout=60)
    try:
        conexao.request("GET", caminho, headers=cabecalhos or {})
        resposta = conexao.getresponse()
        return resposta.status, resposta.headers, resposta.read()
    finally:
        conexao.close()


class Base(unittest.TestCase):
    def json(self, caminho):
        status, _, corpo = obter(caminho)
        self.assertEqual(status, 200, f"{caminho}: {corpo[:200]}")
        return json.loads(corpo)


class ConsultasDaParte3(Base):
    def test_q1_influenza_b_sem_vacina(self):
        self.assertEqual(self.json("/api/parte3/q1"), {"qtd_flu_b": 412})

    def test_q2_municipios_acima_da_media(self):
        linhas = self.json("/api/parte3/q2")
        self.assertEqual(len(linhas), 113)
        self.assertEqual(linhas[0], {"nome": "SAO PAULO", "uf": "SP", "total": 269})
        totais = [linha["total"] for linha in linhas]
        self.assertEqual(totais, sorted(totais, reverse=True))

    def test_q3_sintomas_nos_obitos(self):
        totais = [linha["total_casos"] for linha in self.json("/api/parte3/q3")]
        self.assertEqual(totais, [4942, 4867, 4546, 4486, 4433, 1267, 924, 649, 493])

    def test_q4_paginada(self):
        self.conferir_paginas("/api/parte3/q4", 32975, ["numero_notificacao"])

    def test_q5_idade_media_nos_obitos(self):
        self.assertEqual(self.json("/api/parte3/q5"), {"media_idade": 49.7})

    def test_q6_paginada(self):
        chave = ["numero_notificacao", "sigla", "sigla_comorbidade"]
        self.conferir_paginas("/api/parte3/q6", 60787, chave)

    def conferir_paginas(self, rota, total, chave):
        primeira = self.json(f"{rota}?pagina=1&tamanho=20")
        segunda = self.json(f"{rota}?pagina=2&tamanho=20")
        ultima_pagina = (total - 1) // 20 + 1
        ultima = self.json(f"{rota}?pagina={ultima_pagina}&tamanho=20")
        alem = self.json(f"{rota}?pagina={ultima_pagina + 1}&tamanho=20")

        self.assertEqual(primeira["total"], total)
        self.assertEqual(len(primeira["itens"]), 20)
        self.assertEqual(len(ultima["itens"]), total - (ultima_pagina - 1) * 20)
        self.assertEqual(alem["itens"], [])
        identificar = lambda pagina: {
            tuple(item[c] for c in chave) for item in pagina["itens"]
        }
        self.assertFalse(identificar(primeira) & identificar(segunda))

    def test_paginacao_invalida(self):
        for rota in ("q4", "q6"):
            for parametros in ("pagina=0", "tamanho=101", "pagina=99999999999"):
                with self.subTest(rota=rota, parametros=parametros):
                    status, _, _ = obter(f"/api/parte3/{rota}?{parametros}")
                    self.assertEqual(status, 422)

    def test_ver_sql_mostra_o_que_e_executado(self):
        sql = self.json("/api/parte3/sql")
        self.assertEqual(sorted(sql), ["q1", "q2", "q3", "q4", "q5", "q6"])
        self.assertEqual(sql["q1"], queries.P3_Q1.strip())
        self.assertEqual(sql["q6"], queries.P3_Q6_PAGINA.strip())

    def test_arquivo_sql_igual_ao_queries(self):
        """consultas_parte3.sql e queries.py nao podem divergir."""

        def normalizar(sql):
            sem_comentarios = re.sub(r"--[^\n]*", "", sql)
            return " ".join(sem_comentarios.split())

        arquivo = BACKEND.parent / "database" / "consultas_parte3.sql"
        texto = re.sub(r"--[^\n]*", "", arquivo.read_text(encoding="utf-8"))
        do_arquivo = [normalizar(c) for c in texto.split(";") if c.strip()]
        do_codigo = [normalizar(getattr(queries, f"P3_Q{n}")) for n in range(1, 7)]
        self.assertEqual(do_arquivo, do_codigo)


class Painel(Base):
    def test_filtros_disponiveis(self):
        dados = self.json("/api/filtros")
        self.assertEqual(len(dados["ufs"]), 27)
        self.assertEqual(dados["sexos"], ["F", "I", "M"])
        self.assertEqual(len(dados["agentes"]), 12)

    def test_indicadores(self):
        self.assertEqual(
            self.json("/api/kpis"),
            {
                "total_notificacoes": 48941,
                "internacoes_uti": 17369,
                "obitos": 5423,
                "letalidade": 12.1,
                "media_idade": 24.5,
            },
        )

    def test_recorte_vazio(self):
        dados = self.json("/api/kpis?idade_min=130")
        self.assertEqual(dados["total_notificacoes"], 0)
        self.assertIsNone(dados["letalidade"])
        sintomas = self.json("/api/sintomas?idade_min=130")
        self.assertEqual([s["total_casos"] for s in sintomas], [0] * 9)

    def test_filtros_combinados(self):
        filtros = "uf=SP&sexo=F&idade_min=0&idade_max=60&agente=VSR&evolucao=1"
        self.assertEqual(self.json(f"/api/kpis?{filtros}")["total_notificacoes"], 311)
        for rota in ("panorama-uf", "sintomas", "agentes", "casos-criticos", "sazonalidade"):
            with self.subTest(rota=rota):
                self.json(f"/api/{rota}?{filtros}")

    def test_demais_rotas(self):
        self.assertEqual(len(self.json("/api/panorama-uf")), 27)
        self.assertEqual(len(self.json("/api/agentes")), 12)
        self.assertEqual(len(self.json("/api/sazonalidade")), 52)

    def test_casos_criticos_e_csv(self):
        pagina = self.json("/api/casos-criticos?pagina=2&tamanho=5")
        self.assertEqual((pagina["total"], len(pagina["itens"])), (11396, 5))
        status, _, corpo = obter("/api/casos-criticos/exportar")
        self.assertEqual(status, 200)
        self.assertTrue(corpo.startswith(b"\xef\xbb\xbf"), "falta a marca BOM")
        self.assertEqual(len(corpo.decode("utf-8-sig").splitlines()), 11397)

    def test_parametros_invalidos(self):
        for parametros in (
            "uf=rj", "sexo=X", "idade_min=-1", "evolucao=abc",
            "idade_min=50&idade_max=10", "agente=ABCDEFGHIJK",
        ):
            with self.subTest(parametros=parametros):
                self.assertEqual(obter(f"/api/kpis?{parametros}")[0], 422)

    def test_injecao_de_sql_vira_texto(self):
        dados = self.json("/api/kpis?agente=%27%20or%201%3D1")
        self.assertEqual(dados["total_notificacoes"], 0)

    def test_cors(self):
        for origem in ("http://localhost:5173", "http://127.0.0.1:5173"):
            _, cabecalhos, _ = obter("/api/filtros", {"Origin": origem})
            self.assertEqual(cabecalhos["Access-Control-Allow-Origin"], origem)
        _, cabecalhos, _ = obter("/api/filtros", {"Origin": "http://exemplo.test"})
        self.assertIsNone(cabecalhos["Access-Control-Allow-Origin"])


if __name__ == "__main__":
    unittest.main()
