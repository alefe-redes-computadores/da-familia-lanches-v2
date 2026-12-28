"""Deriva os arquivos publicados dos masters R06 (sem redesenhar). Rodar na raiz: python3 scripts/generate-identity-r06.py"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
BRAND, PUBLIC = ROOT / "brand" / "r06", ROOT / "public"
IVORY, GRAPHITE, YELLOW = (245, 243, 237, 255), (18, 21, 26, 255), (255, 204, 36, 255)
LANCZOS = Image.Resampling.LANCZOS

def load(name):
    return Image.open(BRAND / name).convert("RGBA")

def trimmed(image):
    return image.crop(image.getchannel("A").getbbox())

def maskable(size, brand="da-familia"):
    """Fundo marfim integral; a marca cabe no círculo de raio 31% (seguro para PWA e para o ícone adaptativo do Android)."""
    mark = trimmed(load(f"{brand}/master-transparente.png"))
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

# Telas de abertura do iPhone instalado (retrato): largura, altura em pontos e densidade.
IOS_SPLASH = [(375, 667, 2), (414, 896, 2), (375, 812, 3), (390, 844, 3), (393, 852, 3), (402, 874, 3), (414, 896, 3), (428, 926, 3), (430, 932, 3), (440, 956, 3)]

def splash(width, height, brand="da-familia"):
    """Fundo marfim com a marca no centro, sem redesenho: a mesma abertura do Android e do PWA."""
    mark = trimmed(load(f"{brand}/master-transparente.png"))
    side = round(width * 0.46)
    mark = mark.resize((side, round(mark.height * side / mark.width)), LANCZOS)
    canvas = Image.new("RGBA", (width, height), IVORY)
    canvas.alpha_composite(mark, ((width - mark.width) // 2, (height - mark.height) // 2))
    return canvas.convert("RGB").quantize(64)

def hml_band(image, inset):
    """Faixa HML da homologação. `inset` mantém a faixa dentro da área segura dos ícones com máscara."""
    canvas = image.convert("RGBA")
    size = canvas.width
    top = round(size * (1 - inset - 0.2))
    draw = ImageDraw.Draw(canvas)
    left = round(size * inset)
    draw.rounded_rectangle((left, top, size - left, top + round(size * 0.18)), radius=round(size * 0.05), fill=(184, 50, 40, 255))
    font = ImageFont.load_default(size=round(size * 0.14))
    draw.text((size / 2, top + size * 0.09), "HML", font=font, fill=(255, 255, 255, 255), anchor="mm")
    return canvas

def homologation():
    """Ícones exclusivos da homologação, em public/hml: os oficiais não levam marca nenhuma."""
    out = PUBLIC / "hml"
    out.mkdir(exist_ok=True)
    rounded = load("da-familia/icone-arredondado.png")
    for size in (192, 512):
        hml_band(rounded.resize((size, size), LANCZOS), 0.05).save(out / f"icon-{size}x{size}.png", optimize=True)
        hml_band(maskable(size), 0.2).save(out / f"icon-maskable-{size}x{size}.png", optimize=True)
    hml_band(load("da-familia/icone-marfim.png").resize((180, 180), LANCZOS), 0.04).convert("RGB").save(out / "apple-touch-icon.png", optimize=True)
    command = load("command/icone-arredondado.png")
    for size in (192, 512):
        hml_band(command.resize((size, size), LANCZOS), 0.05).save(out / f"admin-icon-{size}x{size}.png", optimize=True)
        hml_band(maskable(size, "command"), 0.2).save(out / f"admin-icon-maskable-{size}x{size}.png", optimize=True)
    hml_band(load("command/icone-marfim.png").resize((180, 180), LANCZOS), 0.04).convert("RGB").save(out / "admin-apple-touch-icon.png", optimize=True)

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
    # Administração inteira: DFL COMMAND (determinação do dono de 28/12/2026).
    command = load("command/icone-arredondado.png")
    ivory = load("command/icone-marfim.png")
    for size in (192, 512):
        command.resize((size, size), LANCZOS).save(PUBLIC / f"admin-icon-{size}x{size}.png", optimize=True)
        maskable(size, "command").save(PUBLIC / f"admin-icon-maskable-{size}x{size}.png", optimize=True)
    ivory.resize((180, 180), LANCZOS).convert("RGB").save(PUBLIC / "admin-apple-touch-icon.png", optimize=True)
    maskable(1024, "command").save(PUBLIC / "dfl-admin-icon-master.png", optimize=True)
    (PUBLIC / "splash").mkdir(exist_ok=True)
    for width, height, ratio in IOS_SPLASH:
        size = (width * ratio, height * ratio)
        splash(*size).save(PUBLIC / "splash" / f"ios-{size[0]}x{size[1]}.png", optimize=True)
        splash(*size, "command").save(PUBLIC / "splash" / f"command-{size[0]}x{size[1]}.png", optimize=True)
    # Fundação para distribuição desktop futura: só o ícone oficial multi-tamanho, sem aplicativo.
    desktop = BRAND / "command" / "desktop"
    desktop.mkdir(exist_ok=True)
    command.resize((1024, 1024), LANCZOS).save(desktop / "dfl-command-1024.png", optimize=True)
    command.resize((256, 256), LANCZOS).save(desktop / "dfl-command.ico", sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    homologation()
    # Notificações administrativas (DFL COMMAND).
    load("command/icone-arredondado.png").resize((192, 192), LANCZOS).save(PUBLIC / "command-notification-192.png", optimize=True)
    silhouette("command/notificacao.png", 96).save(PUBLIC / "admin-notification-badge.png", optimize=True)

if __name__ == "__main__":
    main()
