"""Estruturas de dados do extrator de tabelas de preço."""
from __future__ import annotations

from dataclasses import dataclass, field, asdict
from typing import Optional

# Status possíveis de um preço
OK = "OK"
SOB_CONSULTA = "Sob consulta"
INDISPONIVEL = "Indisponível"

# Severidade dos alertas
ALTA = "Alta"      # bloqueia: precisa de decisão humana antes de importar
MEDIA = "Média"    # conferir: provável que esteja certo, mas vale olhar
INFO = "Info"      # registro: regra aplicada automaticamente


@dataclass
class Alerta:
    regra: str
    severidade: str
    mensagem: str
    sugestao: str = ""


@dataclass
class ItemPreco:
    """Uma linha da planilha: um produto em uma variação, com um preço."""
    codigo: str
    produto: str
    variacao: str
    preco: Optional[float]
    status: str = OK
    categoria: str = ""
    descricao: str = ""
    configuracao: str = ""      # ex.: 2 lugares, Módulo de canto, Assento a 65 cm
    revestimento: str = ""      # ex.: Grade 2, Couro, Freijó, Nogueira / tecido Grade 1
    medidas: str = ""
    preco_impresso: Optional[float] = None   # valor que estava no PDF antes de errata
    preco_promocional: Optional[float] = None
    promocao_ate: str = ""
    disponivel_ate: str = ""
    pagina: int = 0
    metodo: str = ""            # Texto do PDF / OCR / IA
    texto_origem: str = ""
    confianca: float = 1.0
    alertas: list[Alerta] = field(default_factory=list)
    caixa: list = field(default_factory=list)        # [x0, top, x1, bottom] do preço no PDF (pontos)
    caixa_linha: list = field(default_factory=list)  # a linha inteira

    @property
    def chave(self) -> tuple[str, str]:
        return (self.codigo, normalizar(self.variacao))

    @property
    def revisar(self) -> bool:
        return any(a.severidade in (ALTA, MEDIA) for a in self.alertas) or self.confianca < 0.9

    def alertar(self, regra: str, severidade: str, mensagem: str, sugestao: str = "") -> None:
        if not any(a.regra == regra and a.mensagem == mensagem for a in self.alertas):
            self.alertas.append(Alerta(regra, severidade, mensagem, sugestao))

    def to_dict(self) -> dict:
        d = asdict(self)
        d["revisar"] = self.revisar
        return d


@dataclass
class Errata:
    texto: str
    codigo: str = ""
    tipo: str = ""              # preco / descontinuado / fim_promocao / outro
    valor: Optional[float] = None
    data: str = ""
    aplicada_em: list[str] = field(default_factory=list)


@dataclass
class Tabela:
    """Tudo o que foi lido de um PDF."""
    arquivo: str
    fornecedor: str = ""
    numero: str = ""
    vigencia: str = ""
    substitui: str = ""
    condicoes: list[str] = field(default_factory=list)
    grades: list[tuple[str, str]] = field(default_factory=list)
    itens: list[ItemPreco] = field(default_factory=list)
    erratas: list[Errata] = field(default_factory=list)
    log: list[tuple[str, str]] = field(default_factory=list)   # (etapa, mensagem)
    paginas: int = 0
    codigos_no_documento: set[str] = field(default_factory=set)

    def registrar(self, etapa: str, mensagem: str) -> None:
        self.log.append((etapa, mensagem))


def normalizar(texto: str) -> str:
    import unicodedata
    t = unicodedata.normalize("NFKD", texto or "")
    t = "".join(c for c in t if not unicodedata.combining(c))
    return " ".join(t.lower().replace("*", "").split())
