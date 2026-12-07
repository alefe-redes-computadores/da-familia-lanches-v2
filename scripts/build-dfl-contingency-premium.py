#!/usr/bin/env python3
"""Build an independent DFL contingency package. Public reads only; never deploy."""
from __future__ import annotations
import argparse, base64, hashlib, html, io, json, re, zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import quote, urlsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler
from xml.etree import ElementTree
from zoneinfo import ZoneInfo

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://dafamilialanches.com.br"
CATALOG = SITE + "/api/public/catalog"
RAW = "https://raw.githubusercontent.com/alefe-redes-computadores/da-familia-lanches-v2/dfl-media-storage-v1/public/img/catalog/"
MANIFEST = ROOT / "scripts/data/dfl-legacy-media-r2.json"
LOGO = ROOT / "public/icon-192x192.png"
SECTIONS = {
    "ofertas-da-familia": ("Ofertas da Família", "Ofertas"),
    "promocoes": ("Combos e promoções", "Promoções"),
    "combos-tradicionais": ("Combos tradicionais", "Combos tradicionais"),
    "combos-artesanais": ("Combos artesanais", "Combos artesanais"),
    "lanches": ("Lanches tradicionais", "Lanches"),
    "lanches-artesanais": ("Lanches artesanais", "Artesanais"),
    "bebidas": ("Bebidas", "Bebidas"),
    "hot-dogs": ("Hot dogs", "Hot dogs"),
}
CSP = "default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"
HEADERS = "/*\n  X-Robots-Tag: noindex, nofollow\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  Content-Security-Policy: " + CSP + "; frame-ancestors 'none'\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  Cache-Control: public, max-age=300\n"
ROBOTS = "User-agent: *\nDisallow:\n"
Image.MAX_IMAGE_PIXELS = 16_000_000


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def get(url, limit, mime):
    if not (url in (CATALOG, SITE + "/sitemap.xml") or
            re.fullmatch(re.escape(RAW) + r"legacy-[a-f0-9]{64}\.webp", url)):
        raise ValueError("PUBLIC_ORIGIN_NOT_ALLOWED")
    req = Request(url, headers={"User-Agent": "DFL-Contingency-Builder/1", "Accept": mime})
    with build_opener(NoRedirect()).open(req, timeout=20) as response:
        if response.status != 200:
            raise ValueError("PUBLIC_HTTP_ERROR")
        actual = response.headers.get_content_type()
        if actual not in mime.split(","):
            raise ValueError("PUBLIC_MIME_MISMATCH")
        data = response.read(limit + 1)
        if len(data) > limit:
            raise ValueError("PUBLIC_BODY_LIMIT")
        return data


def digest(data):
    return hashlib.sha256(data).hexdigest()


def timestamp(value):
    dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if dt.tzinfo is None:
        raise ValueError("CATALOG_TIMEZONE_MISSING")
    age = (datetime.now(timezone.utc) - dt).total_seconds()
    if not -300 <= age <= 36 * 3600:
        raise ValueError("STALE_CATALOG")
    return dt


def money(value):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError("INVALID_PRICE")
    try:
        amount = Decimal(str(value))
        if not amount.is_finite() or not 0 <= amount <= 10000 or amount != amount.quantize(Decimal(".01")):
            raise ValueError("INVALID_PRICE")
    except InvalidOperation as exc:
        raise ValueError("INVALID_PRICE") from exc
    return "R$ " + format(amount, ".2f").replace(".", ",")


def select(catalog, sitemap, manifest):
    if not isinstance(catalog.get("products"), list) or len(catalog["products"]) > 300:
        raise ValueError("INVALID_CATALOG")
    entries = {x["source"]: x for x in manifest["entries"]}
    items, paths = [], set()
    for row in catalog["products"]:
        d = row["data"]
        if d.get("disponivel") is False:
            continue
        name, section, slug = d.get("name"), d.get("publicSection"), d.get("publicSlug")
        if not isinstance(name, str) or not name.strip() or len(name) > 180:
            raise ValueError("INVALID_PUBLIC_NAME")
        if section not in SECTIONS or not isinstance(slug, str) or not re.fullmatch(r"[a-z0-9-]+", slug):
            raise ValueError("INVALID_PUBLIC_PATH")
        path = "/" + section + "/" + slug
        if path in paths:
            raise ValueError("DUPLICATE_PUBLIC_PATH")
        paths.add(path)
        entry = entries.get(d.get("image"))
        if not entry or not re.fullmatch(r"[a-f0-9]{64}", entry["sha256"]) or not 20 <= entry["bytes"] <= 640 * 1024:
            raise ValueError("UNVERIFIED_PRODUCT_IMAGE")
        order = d.get("sortOrder")
        if isinstance(order, bool) or not isinstance(order, int):
            order = 9999
        items.append({"name": name, "price": money(d.get("price")), "path": path,
                      "section": section, "order": order, "sha256": entry["sha256"], "bytes": entry["bytes"]})
    sitemap_paths = set()
    for loc in ElementTree.fromstring(sitemap).findall(".//{*}loc"):
        u = urlsplit(loc.text or "")
        if u.scheme != "https" or u.netloc != "dafamilialanches.com.br":
            raise ValueError("UNEXPECTED_SITEMAP_HOST")
        if re.fullmatch(r"/[a-z0-9-]+/[a-z0-9-]+", u.path):
            sitemap_paths.add(u.path)
    if not 1 <= len(items) <= 100 or paths != sitemap_paths:
        raise ValueError("CATALOG_SITEMAP_MISMATCH")
    return sorted(items, key=lambda x: (list(SECTIONS).index(x["section"]), x["order"], x["path"]))


def thumbnail(item):
    original = get(RAW + "legacy-" + item["sha256"] + ".webp", 640 * 1024, "image/webp")
    if len(original) != item["bytes"] or digest(original) != item["sha256"]:
        raise ValueError("PRODUCT_IMAGE_DIGEST_MISMATCH")
    with Image.open(io.BytesIO(original)) as img:
        if img.format != "WEBP":
            raise ValueError("PRODUCT_IMAGE_FORMAT")
        img.verify()
    with Image.open(io.BytesIO(original)) as img:
        img = ImageOps.exif_transpose(img).convert("RGB")
        img.thumbnail((320, 320), Image.Resampling.LANCZOS)
        out = io.BytesIO()
        img.save(out, "WEBP", quality=76, method=4)
        return out.getvalue()


def data_uri(data, mime):
    return "data:" + mime + ";base64," + base64.b64encode(data).decode("ascii")


def render(items, images, logo, dt):
    esc = html.escape
    date = dt.astimezone(ZoneInfo("America/Sao_Paulo")).strftime("%d/%m/%Y às %Hh%M")
    groups = {key: [i for i in items if i["section"] == key] for key in SECTIONS}
    nav = "".join(f'<a href="#{key}">{esc(SECTIONS[key][1])}</a>' for key, group in groups.items() if group)
    sections = []
    for key, group in groups.items():
        if not group:
            continue
        cards = []
        for item in group:
            pic = data_uri(images[item["sha256"]], "image/webp")
            cards.append(f'<article data-product><img src="{pic}" alt="" loading="lazy" decoding="async"><div class="item"><h3>{esc(item["name"])}</h3><strong>{esc(item["price"])}</strong></div></article>')
        sections.append(f'<section id="{key}" aria-labelledby="heading-{key}"><h2 id="heading-{key}">{esc(SECTIONS[key][0])}</h2><div class="grid">{"".join(cards)}</div></section>')
    message = quote("Olá, Da Família! Gostaria de confirmar o horário, a disponibilidade e os valores para fazer um pedido pelo atendimento.")
    chat = '<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z"/></svg>'
    css = """*{box-sizing:border-box}html{scroll-padding-top:76px}body{margin:0;background:#101112;color:#f6f4f1;font:15px/1.45 system-ui,sans-serif}a{color:inherit;text-decoration:none}a:focus-visible{outline:3px solid #fff;outline-offset:3px}main{max-width:1040px;margin:auto;padding:16px 16px 110px}.brand{display:flex;align-items:center;gap:12px;padding:6px 0 17px}.brand img{width:60px;height:60px;object-fit:contain;border-radius:15px}.brand b{font-size:21px;letter-spacing:-.03em}.brand small{display:block;color:#b8b9ba;font-size:12px}.hero{display:flex;gap:11px;align-items:flex-start;padding:13px 14px;background:#211d19;border:1px solid #493727;border-radius:16px}.notice-icon{color:#f6bc77;flex:0 0 21px;padding-top:2px}.hero b{font-size:14px;color:#ffd29c}h1{font-size:clamp(28px,6vw,42px);letter-spacing:-.045em;line-height:1.1;margin:5px 0 14px}.hero p{font-size:13px;margin:5px 0 0;color:#ded8d0}.nav{display:flex;gap:7px;overflow:auto;padding:12px 0 10px;position:sticky;top:0;z-index:2;background:#101112;scrollbar-width:none}.nav::-webkit-scrollbar{display:none}.nav a{white-space:nowrap;font-weight:650;font-size:13px;background:#212224;border:1px solid #363638;border-radius:100px;padding:9px 13px}section{margin:19px 0 26px}h2{font-size:20px;letter-spacing:-.025em;margin:0 0 12px}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}article{min-width:0;overflow:hidden;background:#1c1d1f;border:1px solid #303133;border-radius:17px;display:flex;flex-direction:column}article img{display:block;width:100%;height:auto;aspect-ratio:1/1;object-fit:contain;background:#141517}.item{padding:11px;display:flex;flex-direction:column;flex:1;gap:8px}h3{font-size:14px;font-weight:700;margin:0;overflow-wrap:anywhere}article strong{color:#ffc17c;font-size:18px;letter-spacing:-.025em;margin-top:auto;white-space:nowrap}footer{border-top:1px solid #323335;padding-top:18px;font-size:13px;color:#c4c4c4}.retry{display:inline-block;color:#f6c18b;text-decoration:underline;text-underline-offset:4px;padding:8px 0 2px;font-size:13px;font-weight:650}.bottom{position:fixed;bottom:0;left:0;right:0;z-index:3;padding:10px 16px calc(10px + env(safe-area-inset-bottom,0px));background:#17181af5;border-top:1px solid #323335}.bottom-inner{max-width:1008px;margin:auto;display:flex;align-items:center;justify-content:space-between;gap:12px}.bottom small{color:#c3c3c3}.cta{display:flex;justify-content:center;align-items:center;gap:9px;min-height:48px;background:#f6bc77;color:#21160b;font-weight:800;border-radius:15px;padding:12px 18px;text-align:center}.skip{position:absolute;left:12px;top:-100px}.skip:focus{top:12px;background:#000;color:white;padding:8px;z-index:9}@media(max-width:540px){.bottom-inner{display:block}.bottom small{display:none}.cta{width:100%}}@media(min-width:700px){main{padding:30px 24px 120px}.grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.item{padding:14px}h3{font-size:16px}.hero{padding:16px}}@media(min-width:980px){.grid{grid-template-columns:repeat(4,minmax(0,1fr))}}@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important}}"""
    return f"""<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="{esc(CSP, quote=True)}"><meta name="theme-color" content="#101112"><title>Da Família Lanches | Nosso cardápio</title><style>{css}</style></head>
<body><a class="skip" href="#cardapio">Ir ao cardápio</a><main><header class="brand"><img alt="" src="{data_uri(logo,'image/png')}"><div><b>Da Família Lanches</b><small>Patos de Minas · MG</small></div></header><h1>Nosso cardápio</h1><div class="hero"><div class="notice-icon" aria-hidden="true"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg></div><div><b>Pedido online indisponível?</b><p>Você pode pedir pelo WhatsApp. Confira o cardápio e confirme os preços e a disponibilidade com a loja.</p><a class="retry" href="{SITE}/">Voltar ao site</a></div></div><nav class="nav" aria-label="Categorias">{nav}</nav><div id="cardapio">{"".join(sections)}</div><footer><p>Rua Lázaro Martins Marciel (Rua 7), 164 — Jardim Quebec, Patos de Minas/MG.</p><p>Cardápio atualizado em {date}. Horários e valores sujeitos à confirmação.</p><p>Pedidos e pagamentos são combinados diretamente com a loja pelo WhatsApp.</p></footer></main><aside class="bottom"><div class="bottom-inner"><small>Atendimento pelo WhatsApp</small><a class="cta" href="https://wa.me/5534997178336?text={esc(message)}" rel="noopener noreferrer">{chat} Pedir pelo WhatsApp</a></div></aside></body></html>
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if args.output.exists():
        raise ValueError("OUTPUT_ALREADY_EXISTS")
    catalog = json.loads(get(CATALOG, 2 * 1024 * 1024, "application/json"))
    dt = timestamp(catalog["generatedAt"])
    sitemap = get(SITE + "/sitemap.xml", 512 * 1024, "application/xml,text/xml")
    items = select(catalog, sitemap, json.loads(MANIFEST.read_text(encoding="utf8")))
    unique = {i["sha256"]: i for i in items}
    with ThreadPoolExecutor(max_workers=4) as pool:
        images = dict(zip(unique, pool.map(thumbnail, unique.values())))
    logo = LOGO.read_bytes()
    with Image.open(io.BytesIO(logo)) as img:
        if img.format != "PNG" or img.size != (192, 192):
            raise ValueError("OFFICIAL_LOGO_INVALID")
        img.verify()
    page = render(items, images, logo, dt).encode("utf8")
    if len(page) > 3 * 1024 * 1024:
        raise ValueError("CONTINGENCY_SIZE_BUDGET")
    args.output.mkdir(parents=True)
    files = {"index.html": page, "_headers": HEADERS.encode("utf8"), "robots.txt": ROBOTS.encode("utf8")}
    for name, content in files.items():
        (args.output / name).write_bytes(content)
    with zipfile.ZipFile(args.output / "DFL-CONTINGENCIA-PREMIUM.zip", "w", zipfile.ZIP_DEFLATED) as z:
        for name, content in files.items():
            z.writestr(name, content)
    evidence = {"catalogGeneratedAt": dt.isoformat(), "products": len(items),
                "verifiedOriginals": len(unique), "htmlBytes": len(page),
                "images": [{"sha256": k, "thumbnailBytes": len(v)} for k, v in images.items()],
                "files": {name: digest(content) for name, content in files.items()},
                "logoSha256": digest(logo), "scope": "public catalogue, original image SHA-256, static only; no publication"}
    (args.output / "evidence.json").write_text(json.dumps(evidence, indent=2) + "\n", encoding="utf8")
    print("DFL_CONTINGENCY_PREMIUM_BUILT", len(items), "products;", len(page), "bytes")


if __name__ == "__main__":
    main()
