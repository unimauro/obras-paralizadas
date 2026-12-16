"""ETL base: Anexo 01 y 02 del informe de obras paralizadas (Contraloría, corte 30-sep-2026) -> JSON compactos."""
import json, math, pathlib, pandas as pd
R = pathlib.Path(__file__).resolve().parent.parent
raw = R/'data/raw'
o = pd.read_excel(raw/'anexo01_obras_paralizadas.xlsx', dtype={'CUI':str,'SNIP':str})
o.columns = [c.split('\n')[0].strip() for c in o.columns]
ren = {'N°':'n','CODIGO INFOBRAS':'infobras','CUI':'cui','DESCRIPCION DE INVERSION':'inversion','SNIP':'snip',
 'DESCRIPCION OBRA':'obra','ENTIDAD':'entidad','EVENTO':'evento','MODALIDAD DE EJECUCIÓN':'modalidad',
 'COSTO DE OBRA SEGÚN EXP. TEC.':'costo_et','SALDO DE OBRA':'saldo_obra','COSTO ACTUALIZADO':'costo_act',
 'RANGO DE INVERSION':'rango','SALDO DE LA INVERSIÓN':'saldo_inv','PIM 2026':'pim2026','TIENE PIM 2026':'tiene_pim',
 'TIPO DE OBRA':'tipo1','TIPO DE OBRA (Nivel 2)':'tipo2','TIPO DE OBRA (Nivel 3)':'tipo3','DEPARTAMENTO':'dep',
 'PROVINCIA':'prov','DISTRITO':'dist','AÑO INICIO OBRA':'anio_inicio','PLAZO DE EJECUCIÓN':'plazo_dias',
 'AVANCE FÍSICO':'avance','RANGO AVANCE FÍSICO':'rango_avance','NIVEL DE GOBIERNO':'nivel','SECTOR':'sector',
 'CAUSAL DE PARALIZACIÓN':'causal','UNIDAD ORGÁNICA':'unidad_cgr','ESTA EN EL INVENTARIO OBRAS PARALIZADAS MEF':'en_inventario',
 'FECHA DE REGISTRO EN EL INVENTARIO':'fecha_inventario','CUENTA CON INFORME DE ESTADO SITUACIONAL':'tiene_inf_sit',
 'FECHA INFORME SITUACIONAL':'fecha_inf_sit','URL INFORME':'url_inf_sit','DENTRO DE LA LISTA PRIORIZADA':'priorizada',
 'FECHA RESOLUCION DE LISTA PRIORIZADA':'fecha_prior','URL RESOLUCION':'url_prior'}
missing=[c for c in o.columns if c not in ren]; print('sin mapear:',missing)
o = o.rename(columns=ren)
def clean(v):
    if v is None or v is pd.NaT or (isinstance(v,float) and math.isnan(v)): return None
    if hasattr(v,'strftime'): return v.strftime('%Y-%m-%d')
    if pd.isna(v) if not isinstance(v,(str,list)) else False: return None
    if hasattr(v,'item'): v=v.item()
    if isinstance(v,str): v=' '.join(v.split()); return v or None
    return v
rows=[{k:clean(v) for k,v in r.items()} for r in o.to_dict('records')]
for r in rows:
    for k in ('costo_et','saldo_obra','costo_act','saldo_inv','pim2026'):
        if isinstance(r[k],(int,float)): r[k]=round(r[k],2)
(R/'data/obras.json').write_text(json.dumps(rows,ensure_ascii=False,separators=(',',':')))
c = pd.read_excel(raw/'anexo02_servicios_control.xlsx', dtype={'CUI':str,'CODIGO SNIP':str})
c.columns=[x.strip().lower().replace(' ','_').replace('ñ','n').replace('ó','o').replace('í','i').replace('á','a').replace('é','e') for x in c.columns]
crows=[{k:clean(v) for k,v in r.items()} for r in c.to_dict('records')]
(R/'data/control.json').write_text(json.dumps(crows,ensure_ascii=False,separators=(',',':')))
# chequeo contra Tabla 6 y 9 del informe
print('obras',len(o),'costo_act',round(o.costo_act.sum(),2),'saldo_inv',round(o.saldo_inv.sum(),2))
print(o.groupby(['modalidad','nivel']).agg(n=('n','size'),costo=('costo_act','sum')).round(0).to_string())
print(o.causal.value_counts().to_string())
print('control filas',len(c),'cols',list(c.columns)); print('obras con control', c.codigo_infobras.nunique(), 'de ellas en anexo1', len(set(c.codigo_infobras)&set(o.infobras)))
for col in ['evento','tiene_pim','en_inventario','tiene_inf_sit','priorizada','rango_avance','tipo1']: print(o[col].value_counts(dropna=False).head(12).to_string())
print(o.anio_inicio.describe())
