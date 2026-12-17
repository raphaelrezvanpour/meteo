"""Icônes et écrans de démarrage de l'appli Embellie, à partir du logo du site (demi-soleil, trois traits bleus, « embellie. »).

    python3 outils/icones.py        (depuis le dossier app/ ; il faut rsvg-convert et Pillow)

Le dessin de référence est ressources/ (icone.svg, icone-premier-plan.svg, notification.svg, demarrage.svg) : changer le logo là,
puis relancer ce script. Produit toutes les tailles Android (icône adaptative, ronde, ancienne, icône de notification monochrome,
écrans de démarrage portrait et paysage) et iOS (icône 1024, écran de démarrage 2732).
"""
import io, os, subprocess
from PIL import Image

R, A, I = 'ressources', 'android/app/src/main/res', 'ios/App/App/Assets.xcassets'
JAUNE, BLEU = '#F5A400', '#0B5CF0'
LOGO = f'<path d="M1 13a12 12 0 0 1 24 0z" fill="{JAUNE}"/><path d="M1 15.5h24M4 19.5h18M9 23.5h8" stroke="{BLEU}" stroke-width="2.4"/>'


def logo(x, y, w):
    """le logo (dessin 26 x 26 du site) posé en (x, y), large de w"""
    return f'<g transform="translate({x} {y}) scale({w / 26})">{LOGO}</g>'


SVG = {
    # icône pleine (iOS, ancienne icône Android) : fond blanc, logo au centre (comme img/icone-512.png du site)
    'icone.svg': f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><rect width="1024" height="1024" fill="#fff"/>{logo(222, 210, 580)}</svg>',
    # premier plan de l'icône adaptative Android (108 dp, zone sûre = 66 dp au centre)
    'icone-premier-plan.svg': f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 432 432">{logo(126, 120, 180)}</svg>',
    # icône de notification Android : silhouette blanche sur fond transparent (Android n'en garde que la forme)
    'notification.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 26 26"><path d="M1 12.5a12 12 0 0 1 24 0z" fill="#fff"/>'
                        '<path d="M1 15.5h24M4 19.5h18M9 23.5h8" stroke="#fff" stroke-width="2.4"/></svg>',
    # écran de démarrage : logo et « embellie. » (Poppins 600, point jaune), centrés sur fond blanc
    'demarrage.svg': f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2732 2732"><rect width="2732" height="2732" fill="#fff"/>{logo(1186, 1080, 360)}'
                     f'<text x="1366" y="1640" text-anchor="middle" font-family="Poppins" font-weight="600" font-size="190" letter-spacing="-2" fill="#1B2430">embellie<tspan fill="#F2A81D">.</tspan></text></svg>',
}


def rend(nom, w, h=None):
    png = subprocess.run(['rsvg-convert', '-w', str(w), '-h', str(h or w), os.path.join(R, nom)], capture_output=True, check=True).stdout
    return Image.open(io.BytesIO(png)).convert('RGBA')


def ecrit(img, chemin):
    os.makedirs(os.path.dirname(chemin), exist_ok=True)
    img.save(chemin, optimize=True)


def main():
    os.makedirs(R, exist_ok=True)
    for n, s in SVG.items():
        open(os.path.join(R, n), 'w').write(s)
    # Android : icônes de l'appli
    for d, k in {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}.items():
        c = round(48 * k)
        ecrit(rend('icone.svg', c).convert('RGB'), f'{A}/mipmap-{d}/ic_launcher.png')
        rond = rend('icone.svg', c); m = Image.new('L', (c, c), 0)
        from PIL import ImageDraw
        ImageDraw.Draw(m).ellipse((0, 0, c - 1, c - 1), fill=255); rond.putalpha(m)
        ecrit(rond, f'{A}/mipmap-{d}/ic_launcher_round.png')
        ecrit(rend('icone-premier-plan.svg', round(108 * k)), f'{A}/mipmap-{d}/ic_launcher_foreground.png')
        ecrit(rend('notification.svg', round(24 * k)), f'{A}/drawable-{d}/ic_stat_embellie.png')
    # Android : écrans de démarrage (mêmes tailles que le modèle Capacitor)
    carre = rend('demarrage.svg', 2732)
    for d, (w, h) in {'mdpi': (320, 480), 'hdpi': (480, 800), 'xhdpi': (720, 1280), 'xxhdpi': (960, 1600), 'xxxhdpi': (1280, 1920)}.items():
        for o, (W, H) in (('port', (w, h)), ('land', (h, w))):
            img = Image.new('RGB', (W, H), '#fff'); t = carre.resize((max(W, H),) * 2, Image.LANCZOS)
            img.paste(t, ((W - t.width) // 2, (H - t.height) // 2), t)
            ecrit(img, f'{A}/drawable-{o}-{d}/splash.png')
    img = Image.new('RGB', (480, 320), '#fff'); t = carre.resize((480, 480), Image.LANCZOS); img.paste(t, (0, -80), t); ecrit(img, f'{A}/drawable/splash.png')
    # iOS : icône unique 1024 (sans transparence, exigé par Apple) et écran de démarrage
    ecrit(rend('icone.svg', 1024).convert('RGB'), f'{I}/AppIcon.appiconset/AppIcon-512@2x.png')
    for s in ('', '-1', '-2'):
        ecrit(carre.convert('RGB'), f'{I}/Splash.imageset/splash-2732x2732{s}.png')
    # aperçus pour la fiche des stores (icône 512 pour Google Play)
    ecrit(rend('icone.svg', 512).convert('RGB'), f'{R}/play-icone-512.png')
    print('icônes et écrans de démarrage écrits')


if __name__ == '__main__':
    main()
