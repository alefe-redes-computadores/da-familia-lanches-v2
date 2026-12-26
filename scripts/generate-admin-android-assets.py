from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "public" / "dfl-admin-icon-master.png"
RES = ROOT / "android-admin" / "app" / "src" / "main" / "res"

if not SOURCE.exists():
    raise SystemExit("Master icon ausente.")

master = Image.open(SOURCE).convert("RGBA")
bbox = master.getbbox()
if not bbox:
    raise SystemExit("Master icon transparente/vazio.")

cropped = master.crop(bbox)

# O master já é a arte R06 em marfim integral, com a marca dentro da área segura do ícone adaptativo.
def square(size):
    return master.resize((size, size), Image.Resampling.LANCZOS)

def legacy_icon(size):
    return square(size).convert("RGB")

densities = {
    "mdpi": 48,
    "hdpi": 72,
    "xhdpi": 96,
    "xxhdpi": 144,
    "xxxhdpi": 192,
}

for density, size in densities.items():
    folder = RES / f"mipmap-{density}"
    folder.mkdir(parents=True, exist_ok=True)
    icon = legacy_icon(size)
    icon.save(folder / "ic_launcher.png", optimize=True)
    icon.save(folder / "ic_launcher_round.png", optimize=True)

drawable = RES / "drawable-nodpi"
drawable.mkdir(parents=True, exist_ok=True)

foreground = square(432)
foreground.save(drawable / "ic_launcher_foreground.png", optimize=True)

# Abertura do app: variante clara oficial sobre o fundo escuro do Admin.
mark = Image.open(ROOT / "brand" / "r06" / "da-familia" / "master-dark-transparente.png").convert("RGBA")
splash = Image.new("RGBA", (1152, 1152), (9, 9, 11, 255))
mark = ImageOps.contain(mark.crop(mark.getchannel("A").getbbox()), (560, 420), Image.Resampling.LANCZOS)
splash.alpha_composite(mark, ((1152 - mark.width) // 2, (1152 - mark.height) // 2))
splash.convert("RGB").save(drawable / "splash.png", optimize=True)

# Ícone de notificação Android: silhueta branca da marca DFL COMMAND (R06), usada só em notificações
# administrativas. Ícone de instalação e splash do Admin continuam os do master institucional.
command = ROOT / "brand" / "r06" / "command" / "notificacao.png"
alpha = Image.open(command).convert("RGBA").getchannel("A")
alpha = ImageOps.contain(alpha.crop(alpha.getbbox()), (84, 84), Image.Resampling.LANCZOS)

stat = Image.new("RGBA", (96, 96), (255, 255, 255, 0))
mask = Image.new("L", (96, 96), 0)
mask.paste(alpha, ((96 - alpha.width) // 2, (96 - alpha.height) // 2))
stat.putalpha(mask)
stat.save(drawable / "ic_stat_dfl_admin.png", optimize=True)

# Web Push/TWA e Android compartilham a mesma máscara monocromática.
web_badge = ROOT / "public" / "admin-notification-badge.png"
stat.save(web_badge, optimize=True)

for path in [
    drawable / "ic_launcher_foreground.png",
    drawable / "splash.png",
    drawable / "ic_stat_dfl_admin.png",
    web_badge,
]:
    if not path.exists() or path.stat().st_size == 0:
        raise SystemExit(f"Asset Android não gerado: {path}")

print("ADMIN ANDROID ASSETS: OK")
