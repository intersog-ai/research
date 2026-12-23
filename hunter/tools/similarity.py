#!/usr/bin/env python3
"""Similarity check: is our TypeScript closer to an existing port than to the C original?
Compares identifier 6-grams and comment lines of each TS module with (a) the 1997 C file and (b) the same file of a
known port (vlang/doom, a C-to-V translation of Chocolate Doom). Copying would show as n-grams or comments shared with the
port but absent from the C original."""
import re, sys, os, json
TS, C, P = sys.argv[1], sys.argv[2], sys.argv[3]
KW = set('''if else for while do return break continue switch case default const let var function export import from
new null true false typeof void this class extends interface type number any boolean string as of in fn mut pub struct
unsafe int char short long unsigned signed static extern sizeof enum typedef goto struct union u8 i8 i16 u16 i32 u32 f64
match none or and not is it mut voidptr isnil'''.split())
def idents(t): return [w for w in re.findall(r'[A-Za-z_]\w*', t) if w not in KW]
def strip_comments(t): return re.sub(r'//[^\n]*|/\*.*?\*/', ' ', t, flags=re.S)
def comments(t):
    out = set()
    for c in re.findall(r'//([^\n]*)|/\*(.*?)\*/', t, flags=re.S):
        for line in (c[0] or c[1]).split('\n'):
            s = re.sub(r'\W+', ' ', line).strip().lower()
            if len(s.split()) >= 5: out.add(s)
    return out
def grams(ws, n=6): return {tuple(ws[i:i+n]) for i in range(len(ws)-n+1)}
rows = []; tot = {'g': 0, 'c': 0, 'p': 0, 'p_only': 0, 'com': 0, 'com_p_only': 0}
for f in sorted(os.listdir(TS)):
    base = f[:-3]
    cf, pf = os.path.join(C, base + '.c'), os.path.join(P, base + '.v')
    if not (f.endswith('.ts') and os.path.exists(cf) and os.path.exists(pf)): continue
    t, c, p = open(os.path.join(TS, f)).read(), open(cf, encoding='latin-1').read(), open(pf).read()
    gt, gc, gp = grams(idents(strip_comments(t))), grams(idents(strip_comments(c))), grams(idents(strip_comments(p)))
    ct, cc, cp = comments(t), comments(c), comments(p)
    r = dict(file=f, grams=len(gt), in_c=len(gt & gc), in_port=len(gt & gp), port_not_c=len((gt & gp) - gc),
             comments=len(ct), comments_port_not_c=len((ct & cp) - cc))
    rows.append(r)
    for k, v in (('g', r['grams']), ('c', r['in_c']), ('p', r['in_port']), ('p_only', r['port_not_c']), ('com', r['comments']), ('com_p_only', r['comments_port_not_c'])): tot[k] += v
for r in rows: print(f"{r['file']:12s} 6-grams {r['grams']:6d}  shared with C {100*r['in_c']/max(1,r['grams']):5.1f}%  with port {100*r['in_port']/max(1,r['grams']):5.1f}%  port-only {r['port_not_c']:4d}  comments {r['comments']:3d} port-only {r['comments_port_not_c']}")
print(f"TOTAL 6-grams {tot['g']}: shared with C {100*tot['c']/tot['g']:.1f}%, with the port {100*tot['p']/tot['g']:.1f}%, with the port but not C {tot['p_only']} ({100*tot['p_only']/tot['g']:.2f}%); comment lines {tot['com']}, shared with the port but not C: {tot['com_p_only']}")
json.dump(dict(rows=rows, total=tot), open(sys.argv[4], 'w'), indent=1)
