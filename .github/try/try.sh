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
facts() { key 98; sleep .3; pbpaste; echo; }
go() { key 50 ctrl; sleep .7; }
at() { ./probe click $((WX+$1)) $((WY+$2)); }
left() { echo "running: $(pgrep -fl 'sleep.100[0-9]' | tr '\n' ';')"; }
where() { L=$(./probe list | grep -i "^ *sift " | grep "layer 0" | grep -v "x[1-9][0-9]$" | head -1); echo "$L"; WX=$(echo "$L" | sed 's/.*| \(-*[0-9]*\),\(-*[0-9]*\) \([0-9]*\)x\([0-9]*\).*/\1/'); WY=$(echo "$L" | sed 's/.*| \(-*[0-9]*\),\(-*[0-9]*\) \([0-9]*\)x\([0-9]*\).*/\2/'); WW=$(echo "$L" | sed 's/.* \([0-9]*\)x\([0-9]*\)$/\1/'); WH=$(echo "$L" | sed 's/.* \([0-9]*\)x\([0-9]*\)$/\2/'); }
launch() { osascript -e "with timeout of 10 seconds" -e "tell application \"Finder\" to open POSIX file \"$APP\"" -e "end timeout" >/dev/null || { echo "Finder did not open it, open does"; open "$APP"; }; sleep 8; ./probe list | grep -i sift; where; }
quit() { osascript -e 'tell application id "dev.sift.desktop" to quit'; sleep 3; }
S="$(basename "$APP" .app)"
launch; shot 01-start
echo "== the main page tries the commands of the terminal"; key 97; sleep .5; pbpaste; echo; ls /tmp/broken-in 2>&1
echo "== its key opens it"; facts; go; sleep 2; shot 02-opened; go; facts; go
echo "== typing starts a shell"; pgrep -lP $(pgrep -x sift); run 'pwd > /tmp/said; tty >> /tmp/said; echo $TERM $COLORTERM $LANG $FROM_ZPROFILE $FROM_ZSHRC >> /tmp/said; greet | tee -a /tmp/said'; sleep 1; run 'stty size >> /tmp/said'; cat /tmp/said; shot 03-shell
echo "== letters of Sift stay in the shell"; typ 'aaa'; shot 04-letters; key 8 ctrl; go; facts
echo "== there and back"; key 125; sleep 1; facts; shot 05-other-pr; key 126; sleep 1; go; run 'echo back again >> /tmp/said'; tail -1 /tmp/said
echo "== search from the terminal"; key 40 cmd; sleep 1; shot 06-search; typ 'docs'; shot 07-search-typed; key 53; sleep .8; shot 08-after-search; go; run 'echo still here >> /tmp/said'; tail -1 /tmp/said
echo "== control C"; run 'sleep 1001'; left; key 8 ctrl; sleep .5; left; run 'echo ended $? >> /tmp/said'; tail -1 /tmp/said
echo "== dragging the edge"; go; facts > f; cat f; Y=$(python3 -c "import json;d=json.load(open('f'));print(round(d['box'][1]))"); X=$(python3 -c "import json;d=json.load(open('f'));print(round(d['box'][0]+d['box'][2]/2))"); T=$((WY+Y-38))
for d in 0 -1 -2 -3; do ./probe drag $((WX+X)) $((T+d)) $((WX+X)) $((T-200)) 900; facts > f2; python3 -c "import json;a,b=json.load(open('f')),json.load(open('f2'));print(a['box'],b['box'])"; cmp -s f f2 || break; done
sleep .5; shot 09-dragged; go; run 'stty size >> /tmp/said'; tail -1 /tmp/said
echo "== resizing the window"; ./probe drag $((WX+WW-2)) $((WY+WH-2)) $((WX+WW-300)) $((WY+WH-160)) 1500; sleep 1; where; shot 10-smaller; go; go; run 'stty size >> /tmp/said'; tail -1 /tmp/said; ./probe drag $((WX+WW-2)) $((WY+WH-2)) $((WX+WW+298)) $((WY+WH+158)) 700; sleep 1; where; shot 11-larger
get() { python3 -c "import json;d=json.load(open('f'));print(round($1))"; }
sift() { at 600 32; facts > f; BX=$(get "d['box'][0]"); BY=$(get "d['box'][1]"); }
term() { sift; at $((BX+300)) $((BY+150)); sleep .4; }
echo "== paste of two lines"; printf 'echo one >> /tmp/pasted\necho two >> /tmp/pasted\n' > p; term; pbcopy < p; key 9 cmd; sleep 1; shot 12-paste; ls /tmp/pasted 2>&1; key 36; sleep .5; ls /tmp/pasted 2>&1; key 9 cmd; sleep .8; key 36 cmd; sleep 1; shot 12b-pasted; key 36; sleep .5; cat /tmp/pasted
echo "== full screen"; term; key 3 cmd ctrl; sleep 4; shot 13-full; run 'echo in full screen >> /tmp/said; stty size >> /tmp/said'; tail -2 /tmp/said; key 53; sleep 1; ./probe list | grep -i sift; key 40 cmd; sleep 1; shot 14-full-sheet; key 53; sleep .5; key 50 ctrl; sleep .7; shot 15-full-after; key 3 cmd ctrl; sleep 4; where; shot 16-window-again
echo "== the window closes and opens"; term; run 'sleep 1002 &'; key 13 cmd; sleep 1.5; ./probe list | grep -i "sift | layer 0"; left; open "$APP"; sleep 2; where; shot 17-reopened
echo "== closing with something running"; term; run '(trap "" HUP; exec sleep 1003) &'; run 'nohup sleep 1004 > /dev/null 2>&1 &'; run 'sleep 1005'; left
at $((BX+54)) $((BY+15)); sleep 1; shot 18-close-asks; left; key 36 cmd; sleep 2; left; shot 19-closed
echo "== the folder of the PR"; term; sleep 2; run 'pwd > /tmp/said2'; cat /tmp/said2; at $((BX+280)) $((BY+15)); sleep 2; run 'pwd > /tmp/said2; git branch --show-current >> /tmp/said2'; cat /tmp/said2; shot 19b-own-folder
echo "== quitting with something running"; run 'sleep 1006 & sleep 1007'; left; quit; left; pgrep -lx sift
echo "== turned off with something running"; launch; go; sleep 3; term; sleep 1; run 'sleep 1008'; left; shot 20-again; at 600 32; key 43 cmd; sleep 1
for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16; do facts > f; grep -q '"pr":"Terminal"' f && break; key 125; sleep .3; done; cat f; shot 22-settings-terminal
at $(get "d['sw'][0]") $(get "d['sw'][1]"); sleep 3; left; shot 23-off; grep terminal "$D/config.json"; key 53; sleep 1; go; shot 24-off-no-panel; facts
echo "== turned on again"; key 43 cmd; sleep 1; facts > f; at $(get "d['sw'][0]") $(get "d['sw'][1]"); sleep 1; key 53; sleep 3; term; sleep 1; run 'echo on again > /tmp/said3'; cat /tmp/said3; shot 24b-on-again
echo "== another screen"; ./probe display 1 > /dev/null & P=$!; sleep 6; ./probe list | grep screen; SX=$(./probe list | sed -n 's/^screen {{\(-*[0-9]*\), .* scale 2 .*/\1/p' | head -1); ./probe drag $((WX+1000)) $((WY+12)) $((SX+1000)) 40 1500; sleep 2; where; shot 25-second; run 'echo on the second screen > /tmp/said3'; cat /tmp/said3; kill $P; sleep 4; where; shot 26-screen-gone
quit
ls ~/Library/Logs/DiagnosticReports | grep -i sift; cp ~/Library/Logs/DiagnosticReports/sift* $O/ 2>/dev/null; true
