#!/usr/bin/env python3
"""Build a read-only GeoNames catalogue and audit it before any deployment.
All populated-place records, administrative divisions and country records;
no population threshold. Farms/homesteads are included as additional localities.
The public catalogue contains no user data.
"""
import collections, gzip, hashlib, json, pathlib, re, sqlite3, sys, tempfile, urllib.request, zipfile

ROOT = "https://download.geonames.org/export/dump/"
LANGS = {"he", "en", "es", "fr", "ar", "pt", "ru", "de"}
OUT = pathlib.Path(sys.argv[1] if len(sys.argv)>1 else "location-catalogue")
OUT.mkdir(parents=True, exist_ok=True)
def download(name, directory):
    path = directory / name
    request = urllib.request.Request(ROOT+name, headers={"User-Agent":"BetweenUs-geonames-catalogue/0.9.9"})
    with urllib.request.urlopen(request, timeout=180) as src, path.open("wb") as dest:
        while chunk := src.read(1024*1024):
            dest.write(chunk)
    print("Downloaded", name, path.stat().st_size, flush=True)
    return path
def lines(path, member=None):
    if member:
        with zipfile.ZipFile(path) as z, z.open(member) as f:
            for b in f:
                yield b.decode("utf-8").rstrip("\r\n").split("\t")
    else:
        with path.open(encoding="utf-8") as f:
            for line in f:
                if not line.startswith("#") and line.strip():
                    yield line.rstrip("\r\n").split("\t")
def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    with gzip.open(path,"wt",encoding="utf-8",compresslevel=6) as f:
        json.dump(data,f,ensure_ascii=False,separators=(",",":"))
def safe_code(code):
    return code if re.fullmatch(r"[A-Za-z0-9_-]+",code or "") else "_"+hashlib.sha256(code.encode()).hexdigest()[:24]
def keep(cls,code):
    return cls=="P" or (cls=="A" and (code.startswith("ADM") or code.startswith("PCL") or code=="TERR")) or (cls=="S" and code in {"FRM","FRMS","HMSD"})
def label(name):
    return name.replace("_"," ")
def build(directory):
    sources={n:download(n,directory) for n in ["countryInfo.txt","admin1CodesASCII.txt","admin2Codes.txt","allCountries.zip","alternateNamesV2.zip"]}
    db=sqlite3.connect(directory/"catalogue.sqlite")
    db.executescript("PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF; CREATE TABLE place(id INTEGER PRIMARY KEY, country TEXT NOT NULL, a1 TEXT NOT NULL, a2 TEXT NOT NULL, a3 TEXT NOT NULL, a4 TEXT NOT NULL, cls TEXT NOT NULL, code TEXT NOT NULL, name TEXT NOT NULL, ascii TEXT NOT NULL, tz TEXT NOT NULL, population INTEGER NOT NULL); CREATE TABLE alias(id INTEGER, lang TEXT, name TEXT, preferred INTEGER, PRIMARY KEY(id,lang,name)) WITHOUT ROWID;")
    countries={r[0]:{"code":r[0],"name":label(r[4]),"id":int(r[16]) if r[16].isdigit() else None} for r in lines(sources["countryInfo.txt"]) if len(r)>16}
    admin={}
    for n in ["admin1CodesASCII.txt","admin2Codes.txt"]:
        for r in lines(sources[n]):
            if len(r)!=4: raise ValueError("Malformed admin row")
            admin[r[0]]={"code":r[0],"name":label(r[1]),"id":int(r[3])}
    source_counts=collections.Counter()
    batch=[]
    for r in lines(sources["allCountries.zip"],"allCountries.txt"):
        if len(r)!=19: raise ValueError("Malformed GeoNames row")
        if not keep(r[6],r[7]): continue
        c=r[8] or "ZZ"
        source_counts[(c,r[6])]+=1
        batch.append((int(r[0]),c,r[10],r[11],r[12],r[13],r[6],r[7],label(r[1]),label(r[2]),r[17],int(r[14] or 0)))
        if len(batch)>=20000:
            db.executemany("INSERT INTO place VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",batch);batch.clear()
    db.executemany("INSERT INTO place VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",batch);db.commit()
    db.execute("CREATE INDEX place_region ON place(country,a1,id)")
    ids={r[0] for r in db.execute("SELECT id FROM place")}
    batch=[]
    for r in lines(sources["alternateNamesV2.zip"],"alternateNamesV2.txt"):
        if len(r)<8: raise ValueError("Malformed alternate name")
        if r[2] not in LANGS or r[6]=="1" or r[7]=="1": continue
        i=int(r[1])
        if i in ids and r[3]:
            batch.append((i,r[2],label(r[3]),int(r[4]=="1")))
        if len(batch)>=20000:
            db.executemany("INSERT OR IGNORE INTO alias VALUES (?,?,?,?)",batch);batch.clear()
    db.executemany("INSERT OR IGNORE INTO alias VALUES (?,?,?,?)",batch);db.commit()
    del ids
    for (c,) in db.execute("SELECT DISTINCT country FROM place"):
        countries.setdefault(c,{"code":c,"name":c,"id":None})
    emitted=collections.Counter()
    db.execute("CREATE TABLE emitted(id INTEGER PRIMARY KEY)")
    manifest=[]
    for c,info in sorted(countries.items()):
        regions=[]
        for (a1,) in db.execute("SELECT DISTINCT a1 FROM place WHERE country=? ORDER BY a1",(c,)):
            code=c+"."+a1
            region=admin.get(code,{"code":code,"name":a1 or "Unspecified region","id":None})
            shard=f"places/{safe_code(c)}/{safe_code(a1)}.json.gz"
            records=[]
            query="""SELECT p.id,p.a2,p.a3,p.a4,p.cls,p.code,p.name,p.ascii,p.tz,p.population,
            (SELECT json_group_array(json_array(lang,name,preferred)) FROM alias WHERE id=p.id)
            FROM place p WHERE p.country=? AND p.a1=? ORDER BY p.id"""
            for row in db.execute(query,(c,a1)):
                records.append([*row[:-1],json.loads(row[-1])])
            write_json(OUT/shard,records)
            # Read actual output back, not just the source count.
            with gzip.open(OUT/shard,"rt",encoding="utf-8") as f:
                checked=json.load(f)
            if checked!=records: raise AssertionError("Shard round-trip mismatch "+shard)
            db.executemany("INSERT INTO emitted VALUES (?)",((r[0],) for r in checked))
            for r in checked: emitted[(c,r[4])]+=1
            regions.append({**region,"path":shard,"count":len(checked)})
        manifest.append({**info,"regions":regions})
    if emitted!=source_counts: raise AssertionError("Country/class counts differ")
    missing=db.execute("SELECT count(*) FROM place p LEFT JOIN emitted e ON e.id=p.id WHERE e.id IS NULL").fetchone()[0]
    extra=db.execute("SELECT count(*) FROM emitted e LEFT JOIN place p ON p.id=e.id WHERE p.id IS NULL").fetchone()[0]
    if missing or extra: raise AssertionError("ID coverage mismatch")
    write_json(OUT/"countries.json.gz",manifest)
    write_json(OUT/"admin.json.gz",admin)
    report={"source":"GeoNames (CC BY 4.0) https://www.geonames.org/","countries_and_territories":len(countries),"admin1_admin2_reference_records":len(admin),"included_records":sum(source_counts.values()),"counts_by_class":dict(collections.Counter({k:sum(n for (c,cls),n in source_counts.items() if cls==k) for k in {cls for c,cls in source_counts}})),"missing_ids":missing,"extra_ids":extra,"country_class_counts_match":True,"zero_population_localities":db.execute("SELECT count(*) FROM place WHERE cls='P' AND population=0").fetchone()[0],"unassigned_country_records":sum(n for (c,cls),n in source_counts.items() if c=="ZZ"),"localities_without_timezone":db.execute("SELECT count(*) FROM place WHERE cls='P' AND tz=''").fetchone()[0],"translated_aliases":db.execute("SELECT count(*) FROM alias").fetchone()[0],"country_counts":{c:sum(n for (cc,cls),n in source_counts.items() if cc==c) for c in countries}}
    report["small_israel_samples"]={}
    for name in ["באר שבע","מודיעין","כפר מנחם","נחל עוז","שדה בוקר","כפר הרי״ף","נווה שלום","עין גדי","Beersheba","Modiin","Kfar Menahem","Nahal Oz","Sde Boker","Kfar HaRif","Neve Shalom","Ein Gedi"]:
        rows=db.execute("SELECT id,name,code FROM place WHERE country='IL' AND cls='P' AND (name LIKE ? OR ascii LIKE ? OR EXISTS(SELECT 1 FROM alias WHERE id=place.id AND name LIKE ?)) LIMIT 10",("%"+name+"%",)*3).fetchall()
        report["small_israel_samples"][name]=rows
    report["source_files"]={n:{"bytes":p.stat().st_size,"sha256":hashlib.file_digest(p.open("rb"),"sha256").hexdigest()} for n,p in sources.items()}
    report["catalogue_bytes"]=sum(p.stat().st_size for p in OUT.rglob("*") if p.is_file())
    (OUT/"audit.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
    print(json.dumps(report,ensure_ascii=False,indent=2),flush=True)
    if report["catalogue_bytes"]>850_000_000: raise AssertionError("Catalogue exceeds conservative GitHub Pages size budget")
    db.close()
with tempfile.TemporaryDirectory() as tmp:
    build(pathlib.Path(tmp))
