#!/usr/bin/env python3
"""Ponte entre a skill /escala e o HubSystem (módulo Escala).

Lê hub_url e hub_token de ~/.claude/escala/config.json (a chave é gerada em
Escala → Conectar a skill, no sistema). Só usa a biblioteca padrão do Python.

Uso:
  hub.py listar
  hub.py criar --nome "Kit Natal" --slug kit-natal [--nicho natal] [--tipo produto_digital|minisserie|outro]
               [--produto "Kit ..."] [--preco 2,99] [--upgrade "Kit Completo"] [--preco-upgrade 10]
  hub.py ver <id>
  hub.py atualizar <id> --json campos.json          (campos da API: checkoutMainUrl, stage, adText, ...)
  hub.py atualizar <id> chave=valor [chave=valor ...]
  hub.py mineradas <id> mineradas.json [--vencedora 0]
  hub.py candidatas <id>                            (lista as mineradas, com id)
  hub.py remover-candidatas <id> <id_candidata> [...]
  hub.py pagina <id> vendas|entrega <pasta>         (index.html vira a página; o resto vai junto)
  hub.py arquivos <id> produto|criativos <pasta>
  hub.py criativos <id> <pasta> [--substituir]      (envia .mp4/.jpg/.png e registra os criativos)
  hub.py anuncio <id> texto.md
  hub.py checklist <id> produto=sim paginas=sim ...
  hub.py publicar <id> | hub.py despublicar <id>
  hub.py radar enviar rodada.json                    (varredura: {paises, termos, observacoes, itens: [...]})
  hub.py radar ver [--dias 14]                       (o que o radar já viu, para pular repetidos)
  hub.py radar fila [--hora 8]                       (pega o próximo pedido de busca do sistema, ou {"pedido": null})
  hub.py radar andamento <pedido> <passo> [itens.json] [--msg "texto"]
                                                     (grava o passo e as ofertas; devolve o id de cada uma)
  hub.py radar foto <item> <link-da-imagem|arquivo>  (foto do criativo, reduzida para JPEG)
  hub.py radar acompanhar                            (ofertas salvas para contar de novo e ofertas sem foto)
  hub.py radar contagem <item> <anúncios> [--pagina N] [dados.json]
                                                     (nova contagem; dados.json com anunciante, landing, preço…)
  hub.py radar fim <pedido> concluida|falhou [--msg "texto"] [--obs "cotações usadas"]

Saída: JSON no terminal. Em erro, o código de saída é 1 e a mensagem diz o que falta.
"""
import json
import mimetypes
import os
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

CONFIG = Path(os.environ.get("ESCALA_CONFIG") or Path.home() / ".claude" / "escala" / "config.json")
EXTRA_MIME = {".m3u8": "application/vnd.apple.mpegurl", ".ts": "video/mp2t", ".webp": "image/webp", ".mp4": "video/mp4", ".pdf": "application/pdf"}


def fail(msg, code=1):
    print(json.dumps({"erro": msg}, ensure_ascii=False, indent=2))
    sys.exit(code)


def config():
    if not CONFIG.exists():
        fail(f"Falta {CONFIG}. Gere a chave em Escala → Conectar a skill e grave hub_url e hub_token nele.")
    cfg = json.loads(CONFIG.read_text(encoding="utf-8"))
    if not cfg.get("hub_url") or not cfg.get("hub_token"):
        fail(f"Preencha hub_url e hub_token em {CONFIG} (Escala → Conectar a skill, no sistema).")
    return cfg["hub_url"].rstrip("/"), cfg["hub_token"]


def api(method, path, body=None):
    base, token = config()
    data = None if body is None else json.dumps(body).encode("utf-8")
    req = urllib.request.Request(f"{base}/api/escala/v1{path}", data=data, method=method)
    req.add_header("Authorization", f"Bearer {token}")
    req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.loads(r.read().decode("utf-8") or "{}")
    except urllib.error.HTTPError as e:
        try:
            detail = json.loads(e.read().decode("utf-8"))
        except Exception:
            detail = {"status": e.code}
        fail(f"O sistema respondeu {e.code}: {json.dumps(detail, ensure_ascii=False)}")
    except urllib.error.URLError as e:
        fail(f"Sem conexão com {base}: {e.reason}")


AGENT_NAME = f"Claude ({os.environ.get('COMPUTERNAME') or os.environ.get('HOSTNAME') or 'computador'})"[:80]
PHOTO_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"


def send_radar_photo(item_id, source):
    """Baixa a imagem do criativo (link ou arquivo), reduz para JPEG e grava no sistema."""
    try:
        if source.startswith("http"):
            req = urllib.request.Request(source, headers={"User-Agent": PHOTO_UA})
            with urllib.request.urlopen(req, timeout=60) as r:
                raw = r.read(8_000_000)
        else:
            raw = Path(source).read_bytes()
    except Exception as e:
        print(f"  foto não baixou: {e}", file=sys.stderr)
        return False
    data, ctype = raw, "image/jpeg"
    try:
        import io
        from PIL import Image

        img = Image.open(io.BytesIO(raw)).convert("RGB")
        img.thumbnail((640, 800))
        buf = io.BytesIO()
        img.save(buf, "JPEG", quality=82, optimize=True)
        data = buf.getvalue()
    except Exception:
        ctype = mimetypes.guess_type(source)[0] or "image/jpeg"
    base, token = config()
    req = urllib.request.Request(f"{base}/api/escala/v1/radar/itens/{item_id}/foto", data=data, method="PUT")
    req.add_header("Authorization", f"Bearer {token}")
    req.add_header("Content-Type", ctype)
    try:
        with urllib.request.urlopen(req, timeout=120):
            return True
    except urllib.error.HTTPError as e:
        print(f"  foto recusada: {e.code} {e.read()[:200]!r}", file=sys.stderr)
        return False


def content_type(path):
    ext = Path(path).suffix.lower()
    return EXTRA_MIME.get(ext) or mimetypes.guess_type(path)[0] or "application/octet-stream"


def put_file(url, file_path, ctype):
    data = Path(file_path).read_bytes()
    req = urllib.request.Request(url, data=data, method="PUT")
    req.add_header("Content-Type", ctype)
    req.add_header("x-upsert", "true")
    try:
        with urllib.request.urlopen(req, timeout=600):
            return True
    except urllib.error.HTTPError as e:
        print(f"  falhou {file_path}: {e.code} {e.read()[:200]!r}", file=sys.stderr)
        return False


def walk(folder):
    root = Path(folder)
    if not root.is_dir():
        fail(f"Pasta não encontrada: {folder}")
    for p in sorted(root.rglob("*")):
        if p.is_file() and not any(part.startswith(".") for part in p.relative_to(root).parts):
            yield p.relative_to(root).as_posix(), p


def upload(offer_id, area, items):
    """items: lista de (caminho_relativo, Path). Envia em lotes de 100."""
    sent, rejected = [], []
    for i in range(0, len(items), 100):
        batch = items[i:i + 100]
        res = api("POST", f"/ofertas/{offer_id}/arquivos", {
            "area": area,
            "arquivos": [{"caminho": rel, "tamanho": p.stat().st_size, "tipo": content_type(rel)} for rel, p in batch],
        })
        rejected += res.get("recusados", [])
        local = dict(batch)
        for env in res.get("envios", []):
            if put_file(env["upload_url"], local[env["caminho"]], env["tipo"]):
                sent.append(env["caminho"])
            else:
                rejected.append(env["caminho"])
        print(f"  {area}: {len(sent)} de {len(items)} enviados", file=sys.stderr)
    if rejected:
        print(f"  recusados (renomeie sem espaços nem acentos): {rejected}", file=sys.stderr)
    return sent, rejected


def parse_money(text):
    if text is None:
        return None
    t = str(text).replace("R$", "").strip().replace(".", "").replace(",", ".") if "," in str(text) else str(text).replace("R$", "").strip()
    return round(float(t) * 100)


def opt(args, name, default=None):
    if name in args:
        i = args.index(name)
        if i + 1 >= len(args):
            fail(f"Falta o valor de {name}")
        value = args[i + 1]
        del args[i:i + 2]
        return value
    return default


def flag(args, name):
    if name in args:
        args.remove(name)
        return True
    return False


def video_seconds(path):
    try:
        import imageio_ffmpeg
        out = subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-i", str(path)], capture_output=True, text=True).stderr
        h, m, s = out.split("Duration: ")[1].split(",")[0].split(":")
        return round(int(h) * 3600 + int(m) * 60 + float(s))
    except Exception:
        return None


def main(argv):
    if not argv or argv[0] in ("-h", "--help", "ajuda"):
        print(__doc__)
        return
    cmd, args = argv[0], argv[1:]

    if cmd == "listar":
        out = api("GET", "/ofertas")
    elif cmd == "criar":
        body = {
            "name": opt(args, "--nome"),
            "slug": opt(args, "--slug"),
            "niche": opt(args, "--nicho", ""),
            "kind": opt(args, "--tipo", "produto_digital"),
            "productName": opt(args, "--produto", ""),
            "upsellName": opt(args, "--upgrade", ""),
            "mainPriceCents": parse_money(opt(args, "--preco")),
            "upsellPriceCents": parse_money(opt(args, "--preco-upgrade")),
        }
        if not body["name"] or not body["slug"]:
            fail("Informe --nome e --slug.")
        out = api("POST", "/ofertas", body)
    elif cmd == "ver":
        out = api("GET", f"/ofertas/{args[0]}")
    elif cmd == "atualizar":
        offer_id = args.pop(0)
        path = opt(args, "--json")
        body = json.loads(Path(path).read_text(encoding="utf-8")) if path else {}
        for pair in args:
            k, _, v = pair.partition("=")
            body[k] = {"true": True, "false": False, "null": None}.get(v, v)
        out = api("PATCH", f"/ofertas/{offer_id}", body)
    elif cmd == "mineradas":
        offer_id, path = args[0], args[1]
        winner = opt(args, "--vencedora")
        body = {"candidatas": json.loads(Path(path).read_text(encoding="utf-8"))}
        if winner is not None:
            body["vencedora"] = int(winner)
        out = api("POST", f"/ofertas/{offer_id}/candidatas", body)
    elif cmd == "candidatas":
        out = api("GET", f"/ofertas/{args[0]}/candidatas")
    elif cmd == "remover-candidatas":
        if len(args) < 2:
            fail("Informe a oferta e pelo menos uma candidata.")
        out = api("DELETE", f"/ofertas/{args[0]}/candidatas", {"ids": args[1:]})
    elif cmd == "pagina":
        offer_id, area, folder = args[0], args[1], args[2]
        if area not in ("vendas", "entrega"):
            fail("Área deve ser vendas ou entrega.")
        files = list(walk(folder))
        index = next((p for rel, p in files if rel.lower() in ("index.html", "index.htm")), None)
        if not index:
            fail(f"Falta {folder}/index.html")
        rest = [(rel, p) for rel, p in files if rel.lower() not in ("index.html", "index.htm")]
        sent, rejected = upload(offer_id, area, rest) if rest else ([], [])
        field = "salesHtml" if area == "vendas" else "deliveryHtml"
        out = api("PATCH", f"/ofertas/{offer_id}", {field: index.read_text(encoding="utf-8")})
        out["arquivos_enviados"], out["arquivos_recusados"] = len(sent), rejected
    elif cmd == "arquivos":
        offer_id, area, folder = args[0], args[1], args[2]
        sent, rejected = upload(offer_id, area, list(walk(folder)))
        out = {"enviados": len(sent), "recusados": rejected}
    elif cmd == "criativos":
        offer_id = args[0]
        replace = flag(args, "--substituir")
        folder = args[1]
        media = [(rel, p) for rel, p in walk(folder) if p.suffix.lower() in (".mp4", ".mov", ".webm", ".jpg", ".jpeg", ".png", ".webp")]
        if not media:
            fail(f"Nenhum vídeo ou imagem em {folder}")
        sent, rejected = upload(offer_id, "criativos", media)
        local = dict(media)
        creatives = []
        for rel in sent:
            is_video = Path(rel).suffix.lower() in (".mp4", ".mov", ".webm")
            creatives.append({
                "tipo": "video" if is_video else "imagem",
                "titulo": Path(rel).stem.replace("_", " ")[:160],
                "caminho": rel,
                "duracao": video_seconds(local[rel]) if is_video else None,
            })
        out = api("POST", f"/ofertas/{offer_id}/criativos", {"criativos": creatives, "substituir": replace}) if creatives else {}
        out["recusados"] = rejected
    elif cmd == "anuncio":
        out = api("PATCH", f"/ofertas/{args[0]}", {"adText": Path(args[1]).read_text(encoding="utf-8").strip()[:4000]})
    elif cmd == "checklist":
        offer_id = args.pop(0)
        items = {}
        for pair in args:
            k, _, v = pair.partition("=")
            items[k] = v.lower() in ("sim", "true", "1", "ok")
        out = api("PATCH", f"/ofertas/{offer_id}", {"checklist": items})
    elif cmd == "radar":
        sub = args[0] if args else ""
        if sub == "enviar" and len(args) > 1:
            out = api("POST", "/radar", json.loads(Path(args[1]).read_text(encoding="utf-8")))
        elif sub == "ver":
            dias = opt(args, "--dias", "14")
            out = api("GET", f"/radar?dias={int(dias)}")
        elif sub == "fila":
            # Avisa o sistema que o Claude está conferindo a fila (e cria a rodada do dia
            # depois da hora marcada) e pega o próximo pedido de busca, se houver.
            hora = opt(args, "--hora", "8")
            sinal = api("POST", "/coletor/sinal", {"nome": AGENT_NAME, "versao": "skill", "buscando": False, "hora": int(hora) if hora.isdigit() else None})
            pedido = api("POST", "/coletor/pedidos/proximo", {"coletor": sinal["coletor"]})
            out = pedido or {"pedido": None}
        elif sub == "andamento" and len(args) >= 3:
            # hub radar andamento <pedido> <passo> [itens.json] [--msg "texto"]
            pedido, passo = args[1], int(args[2])
            msg = opt(args, "--msg", "")
            rest = [a for a in args[3:] if a and not a.startswith("--")]
            itens = json.loads(Path(rest[0]).read_text(encoding="utf-8")) if rest else []
            api("POST", "/coletor/sinal", {"nome": AGENT_NAME, "versao": "skill", "buscando": True})
            out = api("POST", f"/coletor/pedidos/{pedido}/andamento", {"passo": passo, "mensagem": msg, "itens": itens})
        elif sub == "acompanhar":
            # O que conferir agora: ofertas salvas sem contagem há 20 h ("contar") e sem foto ("foto").
            out = api("GET", "/radar/acompanhar")
        elif sub == "contagem" and len(args) >= 3:
            # hub radar contagem <item> <anúncios no criativo> [--pagina N] [dados.json]
            item, n = args[1], args[2]
            pagina = opt(args, "--pagina")
            rest = [a for a in args[3:] if a and not a.startswith("--")]
            body = json.loads(Path(rest[0]).read_text(encoding="utf-8")) if rest else {}
            body["anuncios_criativo"] = int(n) if n.isdigit() else None
            if pagina and pagina.isdigit():
                body["anuncios_pagina"] = int(pagina)
            out = api("POST", f"/radar/itens/{item}/contagem", body)
        elif sub == "foto" and len(args) >= 3:
            # hub radar foto <id da oferta no radar> <link da imagem ou arquivo>
            out = {"ok": send_radar_photo(args[1], args[2])}
        elif sub == "fim" and len(args) >= 3:
            # hub radar fim <pedido> concluida|falhou [--msg "texto"] [--obs "cotações usadas"]
            out = api("POST", f"/coletor/pedidos/{args[1]}/fim", {"status": args[2], "mensagem": opt(args, "--msg", ""), "observacoes": opt(args, "--obs", "")})
            api("POST", "/coletor/sinal", {"nome": AGENT_NAME, "versao": "skill", "buscando": False})
        else:
            fail(
                "Use: hub radar enviar rodada.json | hub radar ver [--dias 14] | hub radar fila"
                " | hub radar andamento <pedido> <passo> [itens.json] [--msg texto]"
                " | hub radar foto <item> <link-ou-arquivo> | hub radar fim <pedido> concluida|falhou [--msg texto] [--obs texto]"
            )
    elif cmd in ("publicar", "despublicar"):
        out = api("PATCH", f"/ofertas/{args[0]}", {"published": cmd == "publicar"})
    else:
        fail(f"Comando desconhecido: {cmd}. Rode hub.py ajuda.")
    print(json.dumps(out, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    os.environ.setdefault("PYTHONIOENCODING", "utf-8")
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass
    main(sys.argv[1:])
