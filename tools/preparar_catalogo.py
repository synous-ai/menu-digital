"""Normaliza en local un ZIP de la misma estructura que la muestra argentina.
Python 3.10+. No abre HTML ni descarga archivos. El resultado requiere control humano.
"""
import argparse, hashlib, json, re, stat, tempfile, zipfile
from pathlib import Path, PurePosixPath
from collections import Counter

MIB = 1024 * 1024
MAX_FILES, MAX_ALL, MAX_IMAGE, MAX_JSON = 2000, 256*MIB, 10*MIB, 5*MIB

def price_cents(raw):
    """Acepta pesos enteros o textos ARS locales. Ningún precio dudoso se inventa."""
    if raw is None or raw == '':
        return None
    if isinstance(raw, bool) or not isinstance(raw, (str, int)):
        raise ValueError("formato")
    val = str(raw).strip().replace('\xa0',' ')
    match = re.fullmatch(r'(?:(?:ARS|AR\$|\$)\s*)?((?:[0-9]{1,3}(?:\.[0-9]{3})+)|[0-9]+)(?:,([0-9]{1,2}))?',val,re.I)
    if not match:
        raise ValueError("moneda o separador")
    amount = int(match[1].replace('.',''))*100 + int((match[2] or '0').ljust(2,'0'))
    if not 0 < amount <= 2147483647:
        raise ValueError("importe")
    return amount

def safe(name):
    if not isinstance(name,str) or not name or '\\' in name or ':' in name or '\0' in name or any(s in {'..','.',''} for s in name.rstrip('/').split('/')):
        raise ValueError('Ruta ZIP inválida')
    return PurePosixPath(name)

def image_ext(b):
    if b.startswith(b'\xff\xd8\xff'): return 'jpg'
    if b.startswith(b'\x89PNG\r\n\x1a\n'): return 'png'
    if b[:4]==b'RIFF' and b[8:12]==b'WEBP': return 'webp'
    return None

def as_text(x):
    return x.strip() if isinstance(x,str) else ''

def prepare(archive, out, slug):
    if not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*',slug) or len(slug)>70:
        raise ValueError('Usá un slug como mi-pasteleria')
    out=Path(out)
    if out.exists() or out.is_symlink():
        raise ValueError('Elegí una carpeta de salida nueva')
    out.parent.mkdir(exist_ok=True,parents=True)
    with zipfile.ZipFile(archive) as z, tempfile.TemporaryDirectory(dir=out.parent) as temp:
        index={}
        infos=z.infolist()
        if len(infos)>MAX_FILES or sum(i.file_size for i in infos)>MAX_ALL:
            raise ValueError('Se excede el límite de archivos o bytes')
        for info in infos:
            name=safe(info.filename)
            if stat.S_ISLNK(info.external_attr>>16) or info.flag_bits&1:
                raise ValueError('Archivo enlazado o cifrado')
            if info.is_dir(): continue
            if name in index: raise ValueError('Ruta repetida')
            index[name]=info
        manifests=[p for p in index if p.name=='items.json' and '__MACOSX' not in p.parts]
        if len(manifests)!=1 or index[manifests[0]].file_size>MAX_JSON:
            raise ValueError('Se requiere un único items.json de hasta 5 MiB')
        manifest=manifests[0]
        raw=json.loads(z.read(index[manifest]).decode('utf-8-sig'))
        if not isinstance(raw,dict) or not isinstance(raw.get('items'),list) or not 1<=len(raw['items'])<=1000:
            raise ValueError('Se espera una lista de 1 a 1000 artículos')
        tmp=Path(temp)/'catalogo'
        (tmp/'img').mkdir(parents=True)
        def read_image(name):
            if not name: return None
            path=manifest.parent/safe(name)
            info=index.get(path)
            if not info or info.file_size>MAX_IMAGE: return None
            b=z.read(info)
            ext=image_ext(b)
            if ext is None: return None
            dest='img/'+hashlib.sha256(b).hexdigest()+'.'+ext
            if not (tmp/dest).exists(): (tmp/dest).write_bytes(b)
            return dest
        items=[]
        ids=set()
        for i,r in enumerate(raw['items'],1):
            if not isinstance(r,dict): raise ValueError(f'Fila {i} incompatible')
            ref=str(r.get('id') or '').strip()
            if not ref or len(ref)>200 or ref in ids:
                raise ValueError(f'ID vacío, inválido o repetido en fila {i}')
            ids.add(ref)
            flags=[]
            title=as_text(r.get('title'))
            if not title: flags.append('title_missing')
            desc=as_text(r.get('description'))
            if not desc: flags.append('description_missing')
            try: cents=price_cents(r.get('price'))
            except ValueError:
                cents=None
                flags.append('price_invalid')
            if cents is None: flags.append('price_missing')
            cols=r.get('collections')
            cols=cols if isinstance(cols,list) else []
            names=list(dict.fromkeys(as_text(c) for c in [r.get('collection'),*cols] if as_text(c)))
            specific=[c for c in names if c.casefold() not in {'todos los artículos','todos los articulos','all items'}]
            if len(specific)!=1:flags.append('category_review')
            pics=r.get('images')
            pics=pics if isinstance(pics,list) else []
            files=[]
            for pic in [r.get('image'),*pics]:
                if pic and pic not in files: files.append(pic)
            if len(files)>1: flags.append('multiple_images')
            img=read_image(files[0]) if files else None
            if not img: flags.append('photo_missing_or_invalid')
            special=bool(re.search(r'\b(?:solo\s+por\s+pedidos?|por\s+encargo|a\s+pedido)\b',desc,re.I))
            if special: flags.append('confirm_lead_time')
            items.append(dict(external_id=ref,original_title=title,original_description=desc or None,source_collections=names,
                 title=title,description=desc,category=specific[0] if specific else 'Por clasificar',display_format=None,
                 raw_price=r.get('price'),price_mode='fixed' if cents is not None else 'quote',price_cents=cents,
                 by_request=special,options_proposed=[],image=img,review=flags))
        labels=Counter(x['title'].casefold() for x in items)
        for row in items:
            if labels[row['title'].casefold()]>1: row['review'].append('possible_variant')
        data=raw.get('business') if isinstance(raw.get('business'),dict) else {}
        payload=dict(version=1,slug=slug,status='draft',source=as_text(raw.get('source')) or 'catalog-zip',
           exported_at=raw.get('exportedAt'),original_warnings=raw.get('warnings',[]),
           business=dict(name=as_text(data.get('name')),currency='ARS',locale='es-AR',timezone='America/Argentina/Buenos_Aires',
           whatsapp_candidate=data.get('phone'),whatsapp_verified=False,ordering_enabled=False,cash_discount_approved=False,
           posted_hours=None,pickup_windows=None,lead_time_hours=None),logo=read_image(data.get('logo')),
           featured=[],suggested_groups=[],items=items)
        stats={'rows':len(items),'fixed':sum(x['price_cents'] is not None for x in items),
               'quote':sum(x['price_cents'] is None for x in items),'by_request':sum(x['by_request'] for x in items),
               'photos':sum(bool(x['image']) for x in items),'logo':bool(payload['logo']),
               'flags':dict(Counter(f for x in items for f in x['review']))}
        for name,doc in [('catalogo.json',payload),('revision.json',stats)]:
            (tmp/name).write_text(json.dumps(doc,ensure_ascii=False,indent=2,allow_nan=False)+'\n',encoding='utf8')
        tmp.rename(out)
    return stats

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('zip',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('--slug',required=True)
    a=p.parse_args()
    try:print(json.dumps(prepare(a.zip,a.out,a.slug),ensure_ascii=False,indent=2))
    except (ValueError, OSError,zipfile.BadZipFile,RuntimeError,NotImplementedError) as e:p.error(str(e))
