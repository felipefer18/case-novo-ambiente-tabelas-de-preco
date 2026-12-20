"""Acrescenta à apresentação o que o pptxgenjs não escreve: transição Morph e animações de entrada.

- Transição Morph em todos os slides (formas com o mesmo nome "!!..." deslizam de um slide para o outro).
- Cada forma cujo nome começa com "aN " entra com fade no grupo N, um grupo depois do outro, sozinho.
- O vídeo da demo começa a tocar quando o slide abre.

Rodar depois de `node docs/gerar_apresentacao.js`:  python docs/animar_apresentacao.py
"""
import re
import shutil
import zipfile
from pathlib import Path

PPTX = Path(__file__).resolve().parent / "Apresentacao_Case_Novo_Ambiente.pptx"
INTERVALO = 280  # ms entre um grupo e o seguinte
DURACAO = 450  # ms do fade
DURACAO_VIDEO = 51000

MORPH = (
    '<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">'
    '<mc:Choice xmlns:p159="http://schemas.microsoft.com/office/powerpoint/2015/09/main" Requires="p159">'
    '<p:transition spd="slow"><p159:morph option="byObject"/></p:transition></mc:Choice>'
    '<mc:Fallback><p:transition spd="slow"><p:fade/></p:transition></mc:Fallback></mc:AlternateContent>'
)


class Ids:
    def __init__(self):
        self.n = 2

    def __call__(self):
        self.n += 1
        return self.n


def fade(ids, spid, atraso, primeiro):
    tipo = "afterEffect" if primeiro else "withEffect"
    return (
        f'<p:par><p:cTn id="{ids()}" presetID="10" presetClass="entr" presetSubtype="0" fill="hold" nodeType="{tipo}">'
        f'<p:stCondLst><p:cond delay="{atraso}"/></p:stCondLst><p:childTnLst>'
        f'<p:set><p:cBhvr><p:cTn id="{ids()}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn>'
        f'<p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst>'
        f'</p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set>'
        f'<p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="{ids()}" dur="{DURACAO}"/>'
        f'<p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl></p:cBhvr></p:animEffect>'
        f'</p:childTnLst></p:cTn></p:par>'
    )


def tocar_video(ids, spid, primeiro):
    tipo = "afterEffect" if primeiro else "withEffect"
    return (
        f'<p:par><p:cTn id="{ids()}" presetID="1" presetClass="mediacall" presetSubtype="0" fill="hold" nodeType="{tipo}">'
        f'<p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>'
        f'<p:cmd type="call" cmd="playFrom(0.0)"><p:cBhvr><p:cTn id="{ids()}" dur="{DURACAO_VIDEO}" fill="hold"/>'
        f'<p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl></p:cBhvr></p:cmd></p:childTnLst></p:cTn></p:par>'
    )


def timing(xml):
    formas = re.findall(r'<p:(sp|pic|graphicFrame|cxnSp)>\s*<p:nv\w+Pr>\s*<p:cNvPr id="(\d+)" name="([^"]*)"', xml)
    grupos, video = {}, None
    for tipo, spid, nome in formas:
        m = re.match(r"a(\d+) ", nome)
        if m:
            grupos.setdefault(int(m.group(1)), []).append((tipo, spid))
        if nome == "video demo":
            video = spid
    if not grupos and not video:
        return ""
    ids = Ids()
    efeitos = []
    primeiro = True
    if video:
        efeitos.append(tocar_video(ids, video, primeiro))
        primeiro = False
    for i, g in enumerate(sorted(grupos)):
        for tipo, spid in grupos[g]:
            efeitos.append(fade(ids, spid, i * INTERVALO, primeiro))
            primeiro = False
    clique = ids()
    raiz = (
        '<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>'
        '<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>'
        f'<p:par><p:cTn id="{clique}" fill="hold"><p:stCondLst><p:cond delay="indefinite"/>'
        '<p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond></p:stCondLst><p:childTnLst>'
        f'<p:par><p:cTn id="{ids()}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>'
        + "".join(efeitos)
        + '</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>'
        '</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>'
        '<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq>'
    )
    raiz += "</p:childTnLst></p:cTn></p:par></p:tnLst>"
    blds = [f'<p:bldP spid="{spid}" grpId="0" animBg="1"/>' for g in grupos.values() for tipo, spid in g if tipo == "sp"]
    if blds:
        raiz += "<p:bldLst>" + "".join(blds) + "</p:bldLst>"
    return raiz + "</p:timing>"


def processar(xml):
    xml = re.sub(r"<p:transition.*?</p:transition>|<p:timing>.*?</p:timing>", "", xml, flags=re.S)
    return xml.replace("</p:clrMapOvr>", "</p:clrMapOvr>" + MORPH + timing(xml), 1)


def main():
    tmp = PPTX.with_suffix(".tmp")
    with zipfile.ZipFile(PPTX) as zin, zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            dados = zin.read(item.filename)
            if re.fullmatch(r"ppt/slides/slide\d+\.xml", item.filename):
                dados = processar(dados.decode("utf-8")).encode("utf-8")
            zout.writestr(item, dados)
    shutil.move(tmp, PPTX)
    print("ok:", PPTX)


if __name__ == "__main__":
    main()
