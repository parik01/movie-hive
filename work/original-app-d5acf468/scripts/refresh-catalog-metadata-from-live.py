"""Read-only, bounded snapshot of Movie Hive's own public metadata endpoints.
Never call playback or create accounts. Keep exact IMDb/provider/year checks.
Use after generating the assembled snapshot; output is reviewable catalog data.
"""
import argparse, collections, concurrent.futures, json, os, time, urllib.request, re
from pathlib import Path
parser=argparse.ArgumentParser()
parser.add_argument('--input',default='../catalog-runtime/snapshot.json')
parser.add_argument('--output',default='../catalog-data/film-metadata-enrichment.json')
parser.add_argument('--limit',type=int,default=24)
parser.add_argument('--missing-plot',action='store_true')
parser.add_argument('--anime',action='store_true',help='Only exact MAL-backed anime entries; never modify selection')
args=parser.parse_args()
if not 1<=args.limit<=100:parser.error('limit 1–100')
raw=json.load(open(args.input))['localCatalog']
target=Path(args.output)
previous=json.load(open(target)) if target.exists() else {}
bad_aliases={-1055261,-1057287,-1066539,-1067312,-1025485}
rows=[r for r in raw if r['id'] not in bad_aliases and str(r['id']) not in previous and r.get('tmdb_type')=='tv' and r.get('tvmaze_id') and r.get('imdb_id') and not r.get('catalog_duplicate_of') and (not r.get('overview') if args.missing_plot else not r.get('tmdb_seasons') or not r.get('cast') or not r.get('overview'))]
if args.anime:
    rows=[r for r in raw if r.get('kind')=='anime' and r.get('tmdb_type')=='tv' and -2200000<r['id']<-2000000 and str(r['id']) not in previous and not r.get('catalog_duplicate_of') and (not r.get('overview') or not r.get('tmdb_seasons'))]
rows.sort(key=lambda f:(int(f.get('tvmaze_weight') or 0),float(f.get('vote_average') or 0),int(f.get('vote_count') or 0)),reverse=True)
def get(path):
    url='https://movie-hive-gamma.vercel.app'+path
    with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'MovieHive metadata snapshot','Accept':'application/json'}),timeout=20) as r:return json.load(r)
def read_row(f):
    try:
        detail=get('/api/catalog/item?id='+str(f['id'])).get('film') or {}
        if detail.get('id')!=f['id'] or detail.get('tmdb_type')!='tv' or str(detail.get('release_year'))!=str(f['release_year']):return None
        if args.anime:
            norm=lambda x:re.sub(r'[^\w]+','',str(x or '').casefold())
            if detail.get('kind')!='anime' or not f.get('original_title') or norm(detail.get('original_title'))!=norm(f['original_title']) or (f.get('imdb_id') and detail.get('imdb_id') and f['imdb_id']!=detail['imdb_id']):return None
            p={k:f[k] for k in ['id','tmdb_type','release_year','original_title']};p['mal_id']=-2000000-f['id']
        else:
            if detail.get('imdb_id')!=f['imdb_id'] or str(detail.get('tvmaze_id'))!=str(f['tvmaze_id']):return None
            p={k:f[k] for k in ['id','imdb_id','tvmaze_id','tmdb_type','release_year']}
        for k in ['cast','director','overview','tmdb_seasons','runtime']:
            if not f.get(k) and detail.get(k):
                value=detail[k]
                if k in ('cast','director'):value='|'.join(list(dict.fromkeys(str(value).split('|')))[:24])
                if k=='overview':value=str(value)[:2500]
                p[k]=value
        if not f.get('tmdb_seasons') and not p.get('tmdb_seasons'):
            time.sleep(.4);eps=get('/api/catalog/episodes?id='+str(f['id']))
            groups=collections.defaultdict(set)
            if isinstance(eps,list):
                for ep in eps:
                    if isinstance(ep.get('season'),int) and ep['season']>0 and isinstance(ep.get('episode'),int) and ep['episode']>0:groups[ep['season']].add(ep['episode'])
            counts=[[s,len(v)] for s,v in sorted(groups.items()) if v and max(v)==len(v)]
            if counts:p['tmdb_seasons']=json.dumps(counts,separators=(',',':'))
        if len(p)<=5:return None
        if not args.anime:
            p['source_tvmaze']='https://www.tvmaze.com/shows/'+str(f['tvmaze_id'])
            p['source_metadata_license']='CC BY-SA 4.0'
        p['source_metadata_snapshot']='https://movie-hive-gamma.vercel.app/api/catalog/item?id='+str(f['id'])
        return p
    except Exception as e:
        print('skip',f['id'],str(e),flush=True)
        return None
saved=0
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    for f,p in zip(rows[:args.limit],pool.map(read_row,rows[:args.limit])):
        if p:
            previous[str(f['id'])]=p;saved+=1
            tmp=target.with_suffix('.json.tmp')
            with open(tmp,'w') as out:json.dump(previous,out,ensure_ascii=False,indent=2)
            os.replace(tmp,target)
            print('saved',f['id'],f['title'],[k for k in ['cast','director','overview','tmdb_seasons'] if p.get(k)],flush=True)
print('new',saved,'total',len(previous))
