p='src/diff/settle.ts';s=open(p).read()
a="    draw(inView.length ? inView : [ahead!]);\n    if (!inView.length) more = false;\n"; assert a in s
s=s.replace(a,"    draw(inView.length ? inView : [ahead!]);\n").replace("    if (!inView.length && ahead && !more) {","    more = true;\n    if (!inView.length && ahead && !more) {")
open(p,'w').write(s)
