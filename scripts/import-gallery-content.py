#!/usr/bin/env python3
"""Import the gallery owner's published FR/EN content, without modifying the site.
Run from the project root. Cached source HTML stays in gitignored .context/.
Use --refresh to fetch sources again; generated JSON is reviewed and committed.
Published copy, interviews and edition counts are imported; ALT translations are reviewed constants.
"""
import argparse, hashlib, json, re
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / '.context/seo-source-audit'
CONFIG = [
 ('daft-punk','daft-punk-lanfer-dijon-1996','Daft Punk','Cyril Villemain','cyril-villemain',1996,'Dijon, France','Dijon, France'),
 ('kendrick-lamar','kendrick-lamar-los-angeles-2014','Kendrick Lamar','Denis Rouvre','denis-rouvre',2014,'Compton, Los Angeles','Compton, Los Angeles'),
 ('mehdi-and-friends','dj-mehdi-pedro-thomas-friends-paris-2011','DJ Mehdi & Friends','Romain Bourven','romain-bourven',2011,'Social Club, Paris','Social Club, Paris'),
 ('daft-punk-untitled','untitled-1996-daft-punk-lan-fer-dijon-1996','Daft Punk','Cyril Villemain','cyril-villemain',1996,'Dijon, France','Dijon, France'),
 ('dee-nasty','dee-nasty-aubervilliers-1985','Dee Nasty','Willy Vainqueur','willy-vainqueur',1985,'Aubervilliers, France','Aubervilliers, France'),
 ('phoenix','phoenix-aix-les-bains-2023','Phoenix','David Dahan','david-dahan',2023,'Aix-les-Bains, France','Aix-les-Bains, France'),
 ('justice','justice-paris-2006','Justice','Marco Dos Santos','marco-dos-santos',2006,'Paris Paris, Paris','Paris Paris, Paris'),
 ('david-guetta','david-guetta-tunnel-de-la-defense-paris-1991','David Guetta','Foc Kan','foc-kan',1991,'La Défense, Paris','La Défense, Paris'),
]
ALTS = {
 'daft-punk': ["Daft Punk en DJ set au club l’An-Fer à Dijon en 1996, photographie en noir et blanc de Cyril Villemain.","Daft Punk performing a DJ set at L’An-Fer in Dijon in 1996, a black-and-white photograph by Cyril Villemain."],
 'daft-punk-untitled':["Planche-contact en noir et blanc de Daft Punk à l’An-Fer de Dijon en 1996, réalisée par Cyril Villemain.","Black-and-white contact sheet of Daft Punk at L’An-Fer in Dijon in 1996, by Cyril Villemain."],
 'mehdi-and-friends':["DJ Mehdi, Pedro Winter, Thomas Bangalter et leurs amis réunis au Social Club à Paris en 2011, photographie de Romain Bourven.","DJ Mehdi, Pedro Winter, Thomas Bangalter and friends at the Social Club in Paris in 2011, photographed by Romain Bourven."],
 'justice':["Justice et sa croix lumineuse au club Paris Paris en mai 2006, photographie de Marco Dos Santos.","Justice and their illuminated cross at Paris Paris in May 2006, photographed by Marco Dos Santos."],
 'dee-nasty':["Dee Nasty au Fort d’Aubervilliers en 1985, photographie de Willy Vainqueur témoignant des débuts du hip-hop français.","Dee Nasty at Fort d’Aubervilliers in 1985, photographed by Willy Vainqueur during the early years of French hip-hop."],
 'david-guetta':["David Guetta lors de la Wild Rave Party dans le tunnel de La Défense en 1991, photographie de Foc Kan.","David Guetta at the Wild Rave Party in the La Défense tunnel in 1991, photographed by Foc Kan."],
 'phoenix':["Le groupe Phoenix au festival Musilac à Aix-les-Bains en 2023, photographie de David Dahan.","Phoenix at the Musilac festival in Aix-les-Bains in 2023, photographed by David Dahan."],
 'kendrick-lamar':["Portrait de Kendrick Lamar à Compton, Los Angeles, en 2014, réalisé par le photographe Denis Rouvre.","Portrait of Kendrick Lamar in Compton, Los Angeles, in 2014, by photographer Denis Rouvre."],
}
PAGE_PATHS={'home':'/','collection':'/collection','gallery':'/gallery','about':'/about','contact':'/contact','terms':'/conditions-generales','legal':'/mentions-legales'}
class Node:
 def __init__(self,tag='',attrs=None):self.tag=tag;self.attrs=dict(attrs or []);self.children=[]
 def nodes(self):
  for child in self.children:
   if isinstance(child,Node):yield child;yield from child.nodes()
 def text(self):
  return ''.join(child if isinstance(child,str) else ('\n' if child.tag=='br' else child.text()+('\n\n' if child.tag in ['p','h1','h2','h3','h4','h5','h6','li'] else '')) for child in self.children)
 def cls(self,name):return name in self.attrs.get('class','').split()
class Parser(HTMLParser):
 def __init__(self):super().__init__(convert_charrefs=True);self.root=Node();self.stack=[self.root]
 def handle_starttag(self,tag,attrs):
  node=Node(tag,attrs);self.stack[-1].children.append(node)
  if tag not in ['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']:self.stack.append(node)
 def handle_endtag(self,tag):
  for index in range(len(self.stack)-1,0,-1):
   if self.stack[index].tag==tag:self.stack=self.stack[:index];break
 def handle_data(self,data):self.stack[-1].children.append(data)
def clean(text):
 text=text.replace('\xa0',' ').replace('\u2028','\n').replace('\u200d','').replace('Willy Winner','Willy Vainqueur')
 return re.sub(r'\n{3,}','\n\n', '\n'.join(re.sub('[ \t]+',' ',line).strip() for line in text.splitlines())).strip()
def page(path,lang):
 filename=(path.rstrip('/').split('/')[-1] or 'home')+'.html';directory=CACHE/('en' if lang=='en' else '')
 file=directory/filename
 if path=='/' and lang=='fr' and (CACHE/'home.txt').exists() and not file.exists():file=CACHE/'home.txt'
 if args.refresh or not file.exists():
  directory.mkdir(parents=True,exist_ok=True)
  url=('https://en.cutoffgallery.art' if lang=='en' else 'https://cutoffgallery.art')+path
  with urlopen(Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=30) as response:file.write_bytes(response.read())
 raw=file.read_text();parser=Parser();parser.feed(raw);nodes=list(parser.root.nodes())
 meta={n.attrs.get('name',n.attrs.get('property')):n.attrs.get('content','') for n in nodes if n.tag=='meta'}
 title=next((clean(n.text()) for n in nodes if n.tag=='title'),'')
 title=re.sub(r'\s+[—–-]\s+Cut Off Gallery$','',title)
 rich=[n for n in nodes if n.cls('sqs-html-content')]
 rich=[n for n in rich if clean(n.text()) not in ['Cut Off Gallery','Conditions Générales','Mentions Légales','Terms and Conditions','Legal Notice']]
 h1=[clean(n.text()) for n in nodes if n.tag=='h1']
 return dict(nodes=nodes,rich=rich,title=title,description=clean(meta.get('description','')),h1=h1,sha256=hashlib.sha256(raw.encode()).hexdigest(),file=str(file.relative_to(ROOT)))
def paragraphs(node):
 return [clean(n.text()) for n in node.nodes() if n.tag in ['p','h1','h2','h3','h4','h5','h6'] and clean(n.text())]
def plain_body(rich):return clean('\n\n'.join(clean(n.text()) for n in rich))
args=argparse.ArgumentParser();args.add_argument('--refresh',action='store_true');args=args.parse_args()
paths=set('/collection/'+row[1] for row in CONFIG)|set(PAGE_PATHS.values())-{'/gallery'}
loaded={}
def load(key):return key,page(*key)
for key,value in ThreadPoolExecutor(max_workers=5).map(load,[(path,lang) for path in sorted(paths) for lang in ['fr','en']]):loaded[key]=value
result={'artworks':[],'photographers':{},'interviews':{},'pages':{}}
inventory={'importedAt':datetime.now(timezone.utc).isoformat(),'sources':[],'sourceImages':[],'notes':[
 'Live published metadata is the migration baseline. Unconfirmed Daft Punk refinements remain unapplied.',
 'Main image ALT copy follows the client-approved recap; English ALT is its reviewed translation.',
 'Two Cyril Villemain interview bodies differ slightly; both complete source versions are retained.',
 'The legal notice still identifies Squarespace as host; review hosting details before Cloudflare cutover.',
 'The source English glossary correction Willy Winner → Willy Vainqueur is applied if encountered.',
 'Collection metadata uses the client-confirmed recap because the live /collection URL resolves to the homepage.',
]}
for id,slug,artist,name,photographer_id,year,fr_location,en_location in CONFIG:
 path='/collection/'+slug;work={'id':id,'artist':artist,'photographer':name,'photographerId':photographer_id,'year':year,'originalUrl':'https://cutoffgallery.art'+path,'translations':{},'seo':{}}
 profile=result['photographers'].setdefault(photographer_id,{'id':photographer_id,'name':name,'translations':{},'seo':{}})
 for lang_index,lang in enumerate(['fr','en']):
  source=loaded[path,lang];rich=source['rich'];parts=[line for n in rich for line in paragraphs(n)]
  edition_text=next(line for line in parts if re.search(r'\b(?:exemplaires|copies)\b',line))
  edition=re.search(r'(?:à|to)\s+(\d+)\s+(?:exemplaires|copies)',edition_text)
  proofs=re.search(r'\+\s*(\d+)\s+(?:épreuves|artist)',edition_text)
  if not edition or not proofs:raise ValueError('Missing edition facts '+path+' '+lang)
  if 'editionSize' in work and (work['editionSize']!=int(edition[1]) or work['artistProofs']!=int(proofs[1])):raise ValueError('FR/EN edition facts disagree: '+path)
  work['editionSize']=int(edition[1]);work['artistProofs']=int(proofs[1]);work['sourceEdition']=work['editionSize']
  spec=next(n for n in rich if (('Spécificités' if lang=='fr' else 'Details') in clean(n.text())))
  items=paragraphs(spec)
  bio_index=next(i for i,text in enumerate(items) if text.startswith(name) and re.search('Photograph|Photographe',text))
  body=[];interview_title=''
  for line in items[bio_index+1:]:
   if line.startswith(name) and re.search(r'\b(raconte|tells|talks|discusses|shares|describes)\b',line,re.I):interview_title=line;break
   body.append(line)
  if not body:raise ValueError('Missing biography '+path+' '+lang)
  # Typography labels remain separate from the biographical paragraphs.
  profile['translations'].setdefault(lang,{'headline':items[bio_index],'intro':body[0],'bio':body[1:],'portraitAlt':''})
  profile['seo'][lang]={'title':items[bio_index],'description':body[0][:497].rsplit(' ',1)[0]+'…' if len(body[0])>500 else body[0]}
  spec_lines=clean(spec.text()).splitlines();medium=next((line.lstrip('- ').strip() for line in spec_lines if ('Tirage ' in line or 'print ' in line or 'Printed ' in line) and ('papier' in line or 'paper' in line)),None)
  if not medium:raise ValueError('Missing medium '+path+' '+lang)
  spec_before_bio=items[:bio_index]
  formats=[]
  for line in spec_before_bio:
   for width,height in re.findall(r'(\d+)\s*[×x]\s*(\d+)\s*cm',line):
    entry=f'{width} × {height} cm'
    if entry not in formats:formats.append(entry)
  if not formats:raise ValueError('Missing formats '+path+' '+lang)
  if any('grand' in line.lower() or 'larger' in line.lower() for line in spec_before_bio):formats.append('Plus grand format sur demande' if lang=='fr' else 'Larger formats on request')
  specifications=re.split(r'\n(?:Formats?|Sizes?)\s*:?\s*\n',clean(spec.text()),maxsplit=1)[0]
  specifications=re.sub(r'^(?:Spécificités|Details)\s*\n','',specifications).strip()
  work['translations'][lang]={'specifications':specifications,'title':source['h1'][0],'artist':artist,'location':[fr_location,en_location][lang_index],'description':source['description'],'medium':medium,'formats':formats,'availability':'Sur demande' if lang=='fr' else 'On inquiry'}
  work['seo'][lang]={'title':source['title'],'description':source['description'],'imageAlt':ALTS[id][lang_index]}
  interview_nodes=[n for n in source['nodes'] if n.cls('accordion-item__description') and clean(n.text())]
  if interview_nodes:
   interview_id=id+'-interview';work['interviewId']=interview_id
   interview=result['interviews'].setdefault(interview_id,{'id':interview_id,'photographerId':photographer_id,'translations':{}})
   quote=next((clean(n.text()) for n in source['nodes'] if n.cls('accordion-item__title')),'')
   quote=re.sub(r'\s*(?:Lire l.interview|Read (?:the )?interview|Read more)\s*\+?\s*$','',quote,flags=re.I)
   audio=next((n.attrs['href'] for n in source['nodes'] if n.tag=='a' and re.fullmatch(r'https://soundcloud\.com/cutoff-gallery/[a-z0-9-]+',n.attrs.get('href',''))),None)
   if audio:interview['audioUrl']=audio
   interview['translations'][lang]={'title':interview_title or (name+' raconte sa photo' if lang=='fr' else name+' tells the story'),'quote':quote,'body':plain_body(interview_nodes)}
  inventory['sources'].append({'entity':id,'language':lang,'url':('https://en.cutoffgallery.art' if lang=='en' else 'https://cutoffgallery.art')+path,'sha256':source['sha256'],'interviewWords':sum(len(clean(n.text()).split()) for n in interview_nodes),'biographyParagraphs':len(body)})
 source=loaded[path,'fr'];image=next(n for n in source['nodes'] if n.tag=='img' and n.attrs.get('data-src'))
 inventory['sourceImages'].append({'artworkId':id,'url':image.attrs['data-src'],'sourceDimensions':image.attrs.get('data-image-dimensions')})
 if id in ['justice','david-guetta']:
  w,h=map(int,image.attrs['data-image-dimensions'].split('x'))
  work.update(image='/artworks/'+id+'.jpg',width=w,height=h,aspectRatio=w/h)
 result['artworks'].append(work)
for id,path in PAGE_PATHS.items():
 target={'path':path,'translations':{},'seo':{},'socialArtworkId':'daft-punk'}
 for lang in ['fr','en']:
  source=loaded['/' if id=='gallery' else path,lang]
  fallback={'home':['Photographies d’art — Électro & Hip-Hop — Éditions limitées','Fine art photography — Electronic music & Hip-Hop — Limited editions'],'collection':['La collection','The collection'],'gallery':['La galerie','The gallery'],'contact':['Contact','Contact'],'terms':['Conditions générales','Terms and conditions'],'legal':['Mentions légales','Legal notice']}
  heading=source['h1'][0] if source['h1'] and id not in ['home','collection','gallery'] else fallback.get(id,['About','About'])[lang=='en']
  body=plain_body(source['rich'])
  if body.startswith(heading):body=body[len(heading):].strip()
  if id in ['terms','legal']:body=re.sub(r'(?<=[^\n])(?=(?:[1-9]\d?\. [A-ZÀ-Ÿ]|ARTICLE \d+))','\n\n',body)
  if id in ['home','collection','gallery']:body=''
  target['translations'][lang]={'heading':heading,'body':body}
  target['seo'][lang]={'title':source['title'],'description':source['description']}
  if id=='collection':target['seo'][lang]={'title':'Photographies d’art – French Touch, Electro & Hip-Hop' if lang=='fr' else 'Fine Art Photography – French Touch, Electronic Music & Hip-Hop','description':'Photographies rares et archives originales de la French Touch, de la musique électronique et du hip-hop. Tirages d’art signés et en édition limitée.' if lang=='fr' else 'Rare photographs and original archives of French Touch, electronic music and hip-hop. Signed, limited-edition fine art prints.'}
  if id=='gallery':target['seo'][lang]={'title':'La galerie — Parcours photographique' if lang=='fr' else 'The gallery — A photographic tour','description':'Explorez les photographies d’art de Cut Off Gallery dans une galerie immersive. Découvrez les œuvres et leurs photographes.' if lang=='fr' else 'Explore Cut Off Gallery’s fine art photographs in an immersive gallery. Discover the artworks and their photographers.'}
  if id in ['terms','legal'] and not target['seo'][lang]['description']:target['seo'][lang]['description']=('Conditions générales de vente de Cut Off Gallery.' if id=='terms' else 'Informations légales et coordonnées de Cut Off Gallery.') if lang=='fr' else ('Cut Off Gallery’s terms and conditions of sale.' if id=='terms' else 'Legal information and publisher details for Cut Off Gallery.')
 result['pages'][id]=target
(ROOT/'src/data/catalogue-import.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
(ROOT/'src/data/catalogue-import-sources.json').write_text(json.dumps(inventory,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'artworks':len(result['artworks']),'photographers':len(result['photographers']),'interviews':len(result['interviews']),'pages':len(result['pages']),'bytes':len(json.dumps(result).encode())}))
