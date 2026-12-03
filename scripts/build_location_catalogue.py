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
    # A verified spelling alias for the existing GeoNames locality, not a new record.
    if 294538 in ids:
        db.executemany('INSERT OR IGNORE INTO alias VALUES (?,?,?,?)',[(294538,'he','כפר הרי״ף',1),(294538,'he','כפר הריף',0)])
        db.commit()
    del ids
    for (c,) in db.execute("SELECT DISTINCT country FROM place"):
        countries.setdefault(c,{"code":c,"name":c,"id":None})
    for k in admin:
        c=k.split(".")[0]
        countries.setdefault(c,{"code":c,"name":c,"id":None})
    emitted=collections.Counter()
    db.execute("CREATE TABLE emitted(id INTEGER PRIMARY KEY)")
    manifest=[]
    def aliases(i):
        return [list(r) for r in db.execute('SELECT lang,name,preferred FROM alias WHERE id=?',(i,))] if i else []
    region_index_count=0
    admin_reference_coverage=set()
    for c,info in sorted(countries.items()):
        regions=[]
        region_choices=[]
        a1_codes={r[0] for r in db.execute("SELECT DISTINCT a1 FROM place WHERE country=?",(c,))}
        a1_codes.update(k.split(".")[1] for k in admin if k.startswith(c+".") and len(k.split("."))>=2)
        for a1 in sorted(a1_codes):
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
            a1_choice={**region,"key":code,"a1":a1,"prefix":[],"path":shard,"count":len(checked),"aliases":aliases(region["id"])}
            if code in admin: admin_reference_coverage.add(code)
            regions.append(a1_choice)
            region_choices.append(a1_choice)
            # Keep lower administrative levels searchable; link by actual GeoNames admin codes.
            seen={code}
            for r in checked:
                if r[4]!="A" or not re.fullmatch(r"ADM[1-5]",r[5]): continue
                level=int(r[5][-1])
                if level==1:
                    if not a1_choice["id"]:
                        a1_choice.update({"id":r[0],"name":r[6],"aliases":r[10]})
                    elif a1_choice["id"]!=r[0]:
                        region_choices.append({"key":"id:"+str(r[0]),"id":r[0],"name":r[6],"aliases":r[10],"a1":a1,"prefix":[],"path":shard,"count":len(checked),"parent":a1_choice["name"]})
                    continue
                prefix=list(r[1:level])
                key=code+"."+".".join(prefix)
                if level>4 or not all(prefix):
                    # ADM5 or incomplete codes: preserve the subdivision, but don't invent membership.
                    key="id:"+str(r[0])
                    prefix=None
                elif key in seen:
                    key="id:"+str(r[0])
                seen.add(key)
                if key in admin: admin_reference_coverage.add(key)
                region_choices.append({"key":key,"id":r[0],"name":r[6],"aliases":r[10],"a1":a1,"prefix":prefix,"path":shard,"parent":a1_choice["name"]})
            for k,v in admin.items():
                if not k.startswith(code+".") or len(k.split("."))!=3: continue
                admin_reference_coverage.add(k)
                if k not in seen:
                    region_choices.append({**v,"key":k,"aliases":aliases(v["id"]),"a1":a1,"prefix":[k.split(".")[2]],"path":shard,"parent":a1_choice["name"]})
        if not regions:
            shard=f"places/{safe_code(c)}/none.json.gz"
            write_json(OUT/shard,[])
            region_choices.append({"key":c+".","id":None,"name":"Unspecified region","aliases":[],"a1":"","prefix":[],"path":shard,"count":0})
        region_path=f"regions/{safe_code(c)}.json.gz"
        write_json(OUT/region_path,region_choices)
        with gzip.open(OUT/region_path,"rt",encoding="utf-8") as f:
            if json.load(f)!=region_choices: raise AssertionError("Region index mismatch "+c)
        region_index_count+=len(region_choices)
        manifest.append({**info,"aliases":aliases(info["id"]),"region_path":region_path})
    if emitted!=source_counts: raise AssertionError("Country/class counts differ")
    missing=db.execute("SELECT count(*) FROM place p LEFT JOIN emitted e ON e.id=p.id WHERE e.id IS NULL").fetchone()[0]
    extra=db.execute("SELECT count(*) FROM emitted e LEFT JOIN place p ON p.id=e.id WHERE p.id IS NULL").fetchone()[0]
    if missing or extra: raise AssertionError("ID coverage mismatch")
    write_json(OUT/"countries.json.gz",manifest)
    write_json(OUT/"admin.json.gz",admin)
    report={"source":"GeoNames (CC BY 4.0) https://www.geonames.org/","countries_and_territories":len(countries),"admin1_admin2_reference_records":len(admin),"included_records":sum(source_counts.values()),"counts_by_class":dict(collections.Counter({k:sum(n for (c,cls),n in source_counts.items() if cls==k) for k in {cls for c,cls in source_counts}})),"missing_ids":missing,"extra_ids":extra,"country_class_counts_match":True,"zero_population_localities":db.execute("SELECT count(*) FROM place WHERE cls='P' AND population=0").fetchone()[0],"unassigned_country_records":sum(n for (c,cls),n in source_counts.items() if c=="ZZ"),"localities_without_timezone":db.execute("SELECT count(*) FROM place WHERE cls='P' AND tz=''").fetchone()[0],"translated_aliases":db.execute("SELECT count(*) FROM alias").fetchone()[0],"country_counts":{c:sum(n for (cc,cls),n in source_counts.items() if cc==c) for c in countries}}
    report["region_choices"]=region_index_count
    report["admin_reference_missing"]=len(set(admin)-admin_reference_coverage)
    if report["admin_reference_missing"]: raise AssertionError("Administrative reference records omitted")
    report["small_israel_samples"]={}
    for name in ["באר שבע","מודיעין","כפר מנחם","נחל עוז","שדה בוקר","כפר הרי״ף","נווה שלום","עין גדי","Beersheba","Modiin","Kfar Menahem","Nahal Oz","Sde Boker","Kfar HaRif","Neve Shalom","Ein Gedi"]:
        rows=db.execute("SELECT id,name,code FROM place WHERE country='IL' AND cls='P' AND (name LIKE ? OR ascii LIKE ? OR EXISTS(SELECT 1 FROM alias WHERE id=place.id AND name LIKE ?)) LIMIT 10",("%"+name+"%",)*3).fetchall()
        report["small_israel_samples"][name]=rows
    for name in ["באר שבע","מודיעין","כפר מנחם","נחל עוז","שדה בוקר","כפר הרי״ף","נווה שלום","עין גדי"]:
        if not report["small_israel_samples"][name]: raise AssertionError("Missing Hebrew sample "+name)
    report["source_files"]={n:{"bytes":p.stat().st_size,"sha256":hashlib.file_digest(p.open("rb"),"sha256").hexdigest()} for n,p in sources.items()}
    report["catalogue_bytes"]=sum(p.stat().st_size for p in OUT.rglob("*") if p.is_file())
    (OUT/"audit.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
    print(json.dumps(report,ensure_ascii=False,indent=2),flush=True)
    if report["catalogue_bytes"]>850_000_000: raise AssertionError("Catalogue exceeds conservative GitHub Pages size budget")
    db.close()
with tempfile.TemporaryDirectory() as tmp:
    build(pathlib.Path(tmp))
