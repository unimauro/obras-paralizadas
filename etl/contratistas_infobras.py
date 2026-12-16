"""Descarga, para cada obra paralizada por modalidad "Contrata" (Anexo 01 CGR),
la ficha resumida de Infobras (endpoint JSON público que usa el mapa de Infobras):

  GET https://infobras.contraloria.gob.pe/InfobrasWeb/Mapa/MapaEstadistico/Obra?codigo=<infobras>&estado=

Campos útiles: EmpresaContratista, MontoSoles_Contrato, FechaInicio, FechaFin, Estado, AvanceFisicoReal.
Scraping educado: 1 petición cada ~1.2 s, User-Agent genérico, reanudable (cachea cada respuesta).

Uso:  python -I etl/contratistas_infobras.py <dir_cache> [rev]
"""
import json, os, sys, time, urllib.request

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.getcwd(), "infobras_cache")
os.makedirs(CACHE, exist_ok=True)
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36"
URL = "https://infobras.contraloria.gob.pe/InfobrasWeb/Mapa/MapaEstadistico/Obra?codigo={}&estado="

obras = json.load(open(os.path.join(REPO, "data", "obras.json"), encoding="utf-8"))
contrata = [o for o in obras if o["modalidad"] == "Contrata" and o.get("infobras")]
# prioridad: Gobierno Nacional primero, luego mayor costo actualizado
contrata.sort(key=lambda o: (o["nivel"] != "GOBIERNO NACIONAL", -(o.get("costo_act") or 0)))
if len(sys.argv) > 2 and sys.argv[2] == "rev":  # segundo proceso desde el final (no se solapan)
    contrata.reverse()

ok = fail = skip = 0
for i, o in enumerate(contrata):
    cod = int(o["infobras"])
    path = os.path.join(CACHE, f"{cod}.json")
    if os.path.exists(path):
        skip += 1
        continue
    for intento in range(3):
        try:
            req = urllib.request.Request(URL.format(cod), headers={"User-Agent": UA, "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=40) as r:
                body = r.read().decode("utf-8")
            data = json.loads(body)
            data["_consultado"] = time.strftime("%Y-%m-%d")
            json.dump(data, open(path, "w", encoding="utf-8"), ensure_ascii=False)
            ok += 1
            break
        except Exception as e:  # noqa
            print(f"[{cod}] intento {intento+1}: {e}", flush=True)
            time.sleep(5 * (intento + 1))
    else:
        fail += 1
    if i % 50 == 0:
        print(f"{i}/{len(contrata)} ok={ok} fail={fail} skip={skip}", flush=True)
    time.sleep(1.2)
print(f"FIN ok={ok} fail={fail} skip={skip} total={len(contrata)}")
