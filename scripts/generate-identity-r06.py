"""Deriva os arquivos publicados dos masters R06 (sem redesenhar). Rodar na raiz: python3 scripts/generate-identity-r06.py"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
BRAND, PUBLIC = ROOT / "brand" / "r06", ROOT / "public"
IVORY, GRAPHITE, YELLOW = (245, 243, 237, 255), (18, 21, 26, 255), (255, 204, 36, 255)
LANCZOS = Image.Resampling.LANCZOS

def load(name):
    return Image.open(BRAND / name).convert("RGBA")

def trimmed(image):
    return image.crop(image.getchannel("A").getbbox())

def maskable(size):
    """Fundo marfim integral; a marca cabe no círculo de raio 31% (seguro para PWA e para o ícone adaptativo do Android)."""
    mark = trimmed(load("da-familia/master-transparente.png"))
    scale = (0.31 * size) / ((mark.width ** 2 + mark.height ** 2) ** 0.5 / 2)
    mark = mark.resize((round(mark.width * scale), round(mark.height * scale)), LANCZOS)
    canvas = Image.new("RGBA", (size, size), IVORY)
    canvas.alpha_composite(mark, ((size - mark.width) // 2, (size - mark.height) // 2))
    return canvas.convert("RGB")

def silhouette(name, size, ratio=0.9):
    """Branco sólido com canal alfa, como o sistema operacional exige."""
    alpha = trimmed(load(name)).getchannel("A")
    limit = round(size * ratio)
    scale = limit / max(alpha.size)
    alpha = alpha.resize((max(1, round(alpha.width * scale)), max(1, round(alpha.height * scale))), LANCZOS)
    mask = Image.new("L", (size, size), 0)
    mask.paste(alpha, ((size - alpha.width) // 2, (size - alpha.height) // 2))
    image = Image.new("RGBA", (size, size), (255, 255, 255, 0))
    image.putalpha(mask)
    return image

def favicon(size):
    """Sem o nome (ilegível nesse tamanho): letras da marca e a barra amarela sobre o marfim."""
    base = 480
    canvas = Image.new("RGBA", (base, base), (0, 0, 0, 0))
    ImageDraw.Draw(canvas).rounded_rectangle((0, 0, base - 1, base - 1), radius=round(base * 27 / 120), fill=IVORY)
    letters = silhouette("da-familia/notificacao.png", base, 0.82).getchannel("A")
    ink = Image.new("RGBA", (base, base), GRAPHITE)
    ink.putalpha(letters)
    canvas.alpha_composite(ink, (0, -round(base * 0.06)))
    ImageDraw.Draw(canvas).rounded_rectangle((base * 0.27, base * 0.76, base * 0.73, base * 0.84), radius=base * 0.04, fill=YELLOW)
    # BOX evita o halo claro que o LANCZOS cria em 16 px.
    return canvas.resize((size, size), Image.Resampling.BOX)

def main():
    rounded = load("da-familia/icone-arredondado.png")
    for size in (192, 512):
        rounded.resize((size, size), LANCZOS).save(PUBLIC / f"icon-{size}x{size}.png", optimize=True)
        maskable(size).save(PUBLIC / f"icon-maskable-{size}x{size}.png", optimize=True)
    load("da-familia/icone-marfim.png").resize((180, 180), LANCZOS).convert("RGB").save(PUBLIC / "apple-touch-icon.png", optimize=True)
    for size in (16, 32, 48):
        favicon(size).save(PUBLIC / f"favicon-{size}x{size}.png", optimize=True)
    favicon(48).save(PUBLIC / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    silhouette("da-familia/notificacao.png", 96).save(PUBLIC / "notification-icon.png", optimize=True)
    # Admin: mesma marca Da Família (instalação, favicon, atalhos). COMMAND não entra aqui.
    for size in (192, 512):
        rounded.resize((size, size), LANCZOS).save(PUBLIC / f"admin-icon-{size}x{size}.png", optimize=True)
        maskable(size).save(PUBLIC / f"admin-icon-maskable-{size}x{size}.png", optimize=True)
    load("da-familia/icone-marfim.png").resize((180, 180), LANCZOS).convert("RGB").save(PUBLIC / "admin-apple-touch-icon.png", optimize=True)
    maskable(1024).save(PUBLIC / "dfl-admin-icon-master.png", optimize=True)
    # DFL COMMAND: exclusivamente notificações administrativas.
    load("command/icone-arredondado.png").resize((192, 192), LANCZOS).save(PUBLIC / "command-notification-192.png", optimize=True)
    silhouette("command/notificacao.png", 96).save(PUBLIC / "admin-notification-badge.png", optimize=True)

if __name__ == "__main__":
    main()
