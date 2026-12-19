from pathlib import Path
import re
root=Path(r'G:\dsh-workspace\default-workspace\snow-confess')
missing=[]
for md in [root/'README.md', root/'docs'/'ACCEPTANCE.md', root/'docs'/'QA.md', root/'docs'/'DEPLOYMENT.md']:
    txt=md.read_text(encoding='utf-8')
    for m in re.finditer(r'\[[^\]]*\]\(([^)]+)\)', txt):
        target=m.group(1).strip()
        if target.startswith('http') or target.startswith('#') or target.startswith('mailto:'): continue
        target=target.split('#')[0].strip('<>')
        if not target: continue
        p=(md.parent/target).resolve()
        if not p.exists(): missing.append((str(md.relative_to(root)),target))
print('missing markdown links:',len(missing))
for x in missing: print(' ',x)
# site local references in index
html=(root/'site'/'index.html').read_text(encoding='utf-8')
refs=re.findall(r'(?:src|href)="([^"]+)"',html)
for r in refs:
    if r.startswith('http') or r.startswith('#'): continue
    if not (root/'site'/r).exists(): print('MISSING HTML REF',r)
print('html refs checked:',len(refs))
