# Temporary. try.sh <out> <Sift.app>
O=$1; APP=$2; H=$(cd "$(dirname "$0")" && pwd); cd "$(mktemp -d)"
clang -fobjc-arc -w -framework Cocoa -framework Carbon -undefined dynamic_lookup $H/probe.m -o probe || exit 1
sw_vers; ./probe list | grep screen
sudo dscl . -create /Users/$USER UserShell /bin/zsh; launchctl setenv SHELL /bin/zsh; killall Finder; sleep 2
mkdir -p ~/made-up/bin ~/code; printf '#!/bin/sh\necho hello from made-up\n' > ~/made-up/bin/greet; chmod +x ~/made-up/bin/greet
printf 'export PATH="$HOME/made-up/bin:$PATH"\nexport FROM_ZPROFILE=1\n' > ~/.zprofile; printf 'PROMPT="%%F{green}made-up%%f %%~ %% "\nexport FROM_ZSHRC=1\n' > ~/.zshrc
g() { git -c user.name=robin -c user.email=robin@example.com "$@"; }
( mkdir -p ~/code/web && cd ~/code/web && g init -q -b main && g remote add origin https://github.com/acme/web.git && g commit -q --allow-empty -m start && g worktree add -q -b docs ../web-docs )
D="$HOME/Library/Application Support/dev.sift.desktop"; mkdir -p "$D"
echo '{"owners":["acme"],"repos":["acme/web"],"reading":"off","code":"~/code","terminal":true}' > "$D/config.json"
sqlite3 "$D/sift.db" "create table if not exists doc (key text primary key, value text not null, used integer not null default (unixepoch()));"
R='{"repository":{"name":"web","owner":{"login":"acme"}},"number":11,"headRefName":"docs","author":{"login":"kim"}}'
sqlite3 "$D/sift.db" "insert into doc (key,value) values ('queue','{\"me\":\"robin\",\"asked\":[$R],\"mine\":[]}');"
shot() { screencapture -x $O/$1.png $O/$1-second.png 2>/dev/null; }
key() { ./probe press "$@"; sleep .25; }
typ() { python3 - "$1" <<'P' | while read -r l; do ./probe press $l; done; sleep .4
import sys
m=dict(zip("asdfhgzxcv",[0,1,2,3,4,5,6,7,8,9]));m.update(dict(zip("bqweryt",[11,12,13,14,15,16,17])));m.update(dict(zip("123465=97-80]ou[ip",[18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35])))
m.update({"l":37,"j":38,"'":39,"k":40,";":41,"\\":42,",":43,"/":44,"n":45,"m":46,".":47," ":49,"\n":36})
s=dict(zip('!@#$^%+(&_*)}{"|<>?~:',"1234" "65=97-80][" "'\\,./`;"))
m["`"]=50
for c in sys.argv[1]:
    if c in s: print(m[s[c]],"shift")
    elif c.isupper(): print(m[c.lower()],"shift")
    else: print(m[c])
P
}
run() { typ "$1"; key 36; sleep .6; }
facts() { printf "" | pbcopy; ./probe press 98; for i in $(seq 30); do sleep .1; P=$(pbpaste); case "$P" in {*) echo "$P"; return;; esac; done; echo "no answer to F7" >&2; echo "{}"; }
go() { key 50 ctrl; sleep .7; }
at() { ./probe click $((WX+$1)) $((WY+$2)); }
left() { echo "running: $(pgrep -fl 'sleep.100[0-9]' | tr '\n' ';')"; }
where() { L=$(./probe list | grep -i "^ *sift " | grep "layer 0" | grep -v "x[1-9][0-9]$" | head -1); echo "$L"; WX=$(echo "$L" | sed 's/.*| \(-*[0-9]*\),\(-*[0-9]*\) \([0-9]*\)x\([0-9]*\).*/\1/'); WY=$(echo "$L" | sed 's/.*| \(-*[0-9]*\),\(-*[0-9]*\) \([0-9]*\)x\([0-9]*\).*/\2/'); WW=$(echo "$L" | sed 's/.* \([0-9]*\)x\([0-9]*\)$/\1/'); WH=$(echo "$L" | sed 's/.* \([0-9]*\)x\([0-9]*\)$/\2/'); }
launch() { osascript -e "with timeout of 10 seconds" -e "tell application \"Finder\" to open POSIX file \"$APP\"" -e "end timeout" >/dev/null || { echo "Finder did not open it, open does"; open "$APP"; }; sleep 8; ./probe list | grep -i sift; where; }
quit() { osascript -e 'tell application id "dev.sift.desktop" to quit'; sleep 3; }
S="$(basename "$APP" .app)"
get() { python3 -c "import json;d=json.load(open('f'));print(round($1))"; }
sift() { at 330 93; facts > f; BX=$(get "d['box'][0]"); BY=$(get "d['box'][1]"); }
term() { sift; at $((BX+300)) $((BY+150)); sleep .4; }
seen() { python3 -c "import json;d=json.load(open('f'));print(chr(10).join(d['seen']))"; }
try() { rm -f /tmp/x; term; run "echo $1 > /tmp/x"; W=$(cat /tmp/x 2>/dev/null); if [ "$W" = "$1" ]; then echo "$1 arrived"; else echo "$1 LOST"; shot lost-$1; at 330 93; facts > f; seen; key 53; key 53; fi; }
full() { osascript -e 'with timeout of 10 seconds' -e "tell application \"System Events\" to tell process \"Sift\" to set value of attribute \"AXFullScreen\" of window 1 to $1" -e 'end timeout'; }
wide() { python3 -c "import json;print(json.load(open('f')).get('window'))"; }
settle() { for n in $(seq 20); do sleep 2; where > /dev/null; at 330 93; facts > f 2>/dev/null; [ "$(wide)" = "[$1, $2]" ] && break; done; echo "settled after $((n*2)) s or more: page $(wide), window $WX,$WY ${WW}x$WH"; ./probe list | grep -i "front"; }
steps() { for r in 1 2; do
  term; key 3 cmd ctrl; sleep 5; where >/dev/null; try f$r; shot $1-full$r; term; key 3 cmd ctrl; sleep 5; where; shot $1-back$r; try w$r; shot $1-typed$r
done; term; key 13 cmd; sleep 1.5; open "$APP"; sleep 2; where; shot $1-reopened; try r; term; at $((BX+150)) $((BY+15)); shot $1-beside; ./probe rclick $((WX+BX+150)) $((WY+BY+15)); sleep 1; shot $1-right; key 53; }
launch; go; sleep 3; try first; run 'seq 40'; ./probe drag $((WX+WW-2)) $((WY+WH-2)) $((WX+WW-300)) $((WY+WH-160)) 1500; sleep 1; where; shot dragged; try smaller; shot smaller
term; key 100; sleep 1; echo "== old"; steps old; term; key 100; sleep 1; echo "== now"; steps now
term; key 100; sleep 1; steps old-again; term; key 100; sleep 1; steps now-again
