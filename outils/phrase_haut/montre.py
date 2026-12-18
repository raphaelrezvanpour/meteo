import json, sys
R = json.load(open(sys.argv[1])); lieu = sys.argv[2]; q = sys.argv[3] if len(sys.argv) > 3 else ''
for o in R:
    if o['lieu'] != lieu or q not in o['quand']: continue
    print(o['lieu'], o['quand'], o['w'], '|', o['phrase'], '|', o['cl'], '|', o['dl'], '|', o['phm'])
    S = o['S']; k0 = o['k0']
    for i, h in enumerate(o['heures'][:int(sys.argv[4]) if len(sys.argv) > 4 else 34]):
        k = k0 + i; print(f"  {o['hk'][k][0][:6]:7s}{o['hk'][k][1]:2d}h {h['l']:7s} {h['ic']:16s} {h['t']:5s} p={h['p']:6s} pp={h.get('pp') or '':5s} w={h['w']:3s} g={h['g']:3s} | r={S['r'][k]} n={S['n'][k]} c={S['c'][k]} ty={S['ty'][k]} pp={S['pp'][k]}")
    for j in o['jours'][:3]: print('   J', j['j'], ':', j['x'])
