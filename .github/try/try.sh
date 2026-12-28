# try.sh <out> <app built with child> <app built without>
O=$1; CHILD=$2; PLAIN=$3; H=$(cd "$(dirname "$0")" && pwd); cd "$(mktemp -d)"
clang -fobjc-arc -w -framework Cocoa -framework Carbon -undefined dynamic_lookup $H/probe.m -o probe || exit 1
sw_vers; ./probe list | grep -v "Window Server"
sudo dscl . -create /Users/$USER UserShell /bin/zsh; dscl . -read /Users/$USER UserShell; launchctl setenv SHELL /bin/zsh; killall Finder; sleep 2
mkdir -p ~/made-up/bin; printf '#!/bin/sh\necho hello from made-up\n' > ~/made-up/bin/greet; chmod +x ~/made-up/bin/greet
printf 'export PATH="$HOME/made-up/bin:$PATH"\nexport FROM_ZPROFILE=1\n' > ~/.zprofile; printf 'PROMPT="%%F{green}made-up%%f %%~ %% "\nexport FROM_ZSHRC=1\n' > ~/.zshrc
awk 'BEGIN{for(i=1;i<=100000;i++) printf "\033[3%dm%06d\033[0m a made-up line of a build log that is about as long as most of them\n", i%7+1, i}' > /tmp/lines.txt; ls -l /tmp/lines.txt
S=/tmp/trial-said; do_() { echo "$*" > /tmp/trial-do; sleep ${W:-1.2}; }
since() { sed -n "$((N+1)),\$p" $S; N=$(wc -l < $S); }
shot() { screencapture -x $O/$WAY-$1.png $O/$WAY-$1-second.png 2>/dev/null; }
sh_() { do_ "terminal window.__TAURI__.core.invoke('term_write', {text: '$1\\r'})"; }
key() { ./probe press "$@"; sleep .25; }
word() { for c in "$@"; do key $c; done; }  # h4 e14 l37 o31 n45 i34 a0 space49 return36
launch() { rm -f $S; touch $S; N=0; echo $WAY > /tmp/trial-way; open -a Finder; sleep .5
  osascript -e "with timeout of 10 seconds" -e "tell application \"Finder\" to open POSIX file \"$APP\"" -e "end timeout" >/dev/null || { echo "Finder did not open it, open does"; env -i HOME=$HOME USER=$USER PATH=/usr/bin:/bin open "$APP"; }
  for i in $(seq 40); do grep -q "main page is up" $S && break; sleep .5; done; sleep 1; do_ "main start()"
  for i in $(seq 40); do grep -q "shell is up" $S && break; sleep .5; done; sleep 1; since; }
quit() { osascript -e 'tell application id "dev.trial.terminal" to quit'; sleep 2; pkill -x trial; sleep 1; }
film() { screencapture -v -V $2 -x $O/$WAY-$1.mov >/dev/null 2>&1 & F=$!; sleep 1.5; }
for WAY in $WAYS; do APP=$PLAIN; [ $WAY = child ] && APP=$CHILD
echo; echo "######## $WAY"; codesign -dv "$APP" 2>&1 | grep -i "flags\|signature"
launch; shot 1-open; ./probe list | grep -i trial; ps -A -o pid,rss,command | grep -c "[W]ebKit.WebContent"
echo "== who may do what"; do_ "terminal look()"; do_ "main attack()"; sleep 3; do_ "terminal look()"; since
[ -n "$ONLY" ] && { quit; continue; }
echo "== moving the edge"; film swing 8; do_ "main swing(5000)"; wait $F; since
echo "== dragging the edge with the mouse"; ./probe drag 700 416 700 260 900; sleep .5; shot 2-dragged; ./probe drag 700 260 700 416 900; since
echo "== resizing the window"; film resize 9; ./probe drag 958 658 720 520 2500; ./probe drag 720 520 958 658 2500; wait $F; sleep .5; shot 3-resized; since | tail -8
echo "== moving the window"; film move 6; ./probe drag 500 72 560 110 1500; ./probe drag 560 110 500 72 1500; wait $F; shot 4-moved; since | tail -4
echo "== the keyboard: press the terminal, type; press the page, type; back"
do_ "terminal window.loud = true"; ./probe click 700 560; word 4 34; ./probe click 140 125; word 4 34; do_ "main note(document.querySelector('#words').value + ' is in the field')"; since
echo "-- by code, there and back"; do_ "main window.__TAURI__.core.invoke('focus_on',{label:'terminal'})"; word 0; do_ "main window.__TAURI__.core.invoke('focus_on',{label:'main'})"; word 0; since
echo "-- command K and tab from the terminal"; ./probe click 700 560; key 40 cmd; sleep .5; word 0; ./probe click 700 560; key 48; since; key 8 ctrl
echo "== a sheet over it"; do_ "main sheet(true,false)"; shot 5-sheet-under; do_ "main sheet(false,false)"; do_ "main sheet(true,true)"; shot 6-sheet-hidden; word 4 34; do_ "main note(document.querySelector('#find').value + ' is in the sheet')"; do_ "main sheet(false,true)"; shot 7-sheet-gone; since
echo "== the shell"; ./probe click 700 560; do_ "terminal window.loud = false"
sh_ 'clear; { echo PATH=$PATH; echo zprofile $FROM_ZPROFILE zshrc $FROM_ZSHRC; echo $TERM $COLORTERM LANG=$LANG; tty; ulimit -n; which greet git gh; greet; stty size; tput colors; echo $0; } > /tmp/shell-says; echo; printf "\\\\033[31mred \\\\033[38;5;208morange \\\\033[38;2;90;140;255mblue\\\\033[0m\\\\n"; ls -G /; echo "żółć 你好 😀"'; sleep 1; cat /tmp/shell-says; shot 8-colours
echo "-- size after a resize"; do_ "main high(120)"; sh_ 'stty size > /tmp/shell-says'; cat /tmp/shell-says; do_ "main high(240)"; sh_ 'stty size > /tmp/shell-says'; cat /tmp/shell-says
echo "-- control C"; sh_ 'sleep 300; echo ended $? > /tmp/ended'; rm -f /tmp/ended; pgrep -fl "^sleep 300"; key 8 ctrl; sleep .5; pgrep -fl "^sleep 300" || echo "sleep is gone"; sh_ 'echo status $? > /tmp/ended'; cat /tmp/ended
echo "-- control D and control Z reach it"; sh_ 'cat > /dev/null'; key 6 ctrl; sh_ 'jobs > /tmp/ended'; cat /tmp/ended; sh_ 'kill %1'
echo "== letters"; rm -f /tmp/typed; do_ "terminal window.loud = true"; sh_ 'cat > /tmp/typed'
echo "-- accents: option e, e; option u, u; option n, n"; key 14 opt; shot 9-accent; key 14; key 32 opt; key 32; key 45 opt; key 45; key 36; since
echo "-- an input method, posted to the page"; W=5 do_ compose; key 36; since
echo "-- the Mac's own Pinyin"; ./probe ime com.apple.inputmethod.SCIM.ITABC; sleep 1; ./probe click 700 560; word 45 34 4 0 31; sleep 1; shot 10-pinyin; key 49; sleep .5; key 36; ./probe ime com.apple.keylayout.US; sleep .5; since
key 2 ctrl; sleep .5; echo "typed:"; cat /tmp/typed; xxd /tmp/typed | head
echo "== paste of three lines"; printf 'echo one >> /tmp/pasted\necho two >> /tmp/pasted\necho three' | pbcopy; rm -f /tmp/pasted; key 9 cmd; sleep 1; shot 11-paste; ls /tmp/pasted 2>&1; key 36; sleep .5; echo "after return:"; cat /tmp/pasted; since
echo "== copy"; do_ "terminal term.selectAll()"; printf nothing | pbcopy; key 8 cmd; pbpaste | head -c 120; echo; do_ "terminal term.clearSelection()"
echo "== 100,000 lines"; do_ "terminal window.loud = false"; for i in 1 2 3; do echo "main frames_(4000)" > /tmp/trial-do; sleep .2; do_ "terminal time('END$i')"; sh_ "clear; cat /tmp/lines.txt; echo END$i"; sleep 12; done; since; shot 12-lines
echo "-- control C in the middle of an endless one"; sh_ 'yes made-up'; sleep 2; key 8 ctrl; T=$(python3 -c 'import time;print(time.time())'); while pgrep -x yes >/dev/null; do sleep .05; done; python3 -c "import time;print('gone after',round(time.time()-$T,2),'s')"; sleep 2; shot 13-stopped
echo "== full screen"; do_ "full on"; sleep 3; shot 14-full; ./probe click 600 650; do_ "terminal window.loud = true"; word 4; do_ "main sheet(true,true)"; shot 15-full-sheet; do_ "main sheet(false,true)"; open -a "Mission Control"; sleep 2; shot 16-mission-full; open -a "Mission Control"; sleep 2; do_ "full off"; sleep 3; shot 17-after-full; since
echo "== Mission Control"; open -a "Mission Control"; sleep 2; shot 18-mission; open -a "Mission Control"; sleep 2
echo "== minimised, and hidden"; key 46 cmd; sleep 2; ./probe list | grep -i trial; shot 19-minimised; do_ "front"; do_ "main window.__TAURI__.window.getCurrentWindow().label"; open "$APP"; sleep 2; shot 20-back
osascript -e 'tell application "System Events" to set visible of process "Trial" to false'; sleep 1; ./probe list | grep -i "trial" ; open "$APP"; sleep 2; ./probe list | grep -i trial
echo "== another screen"; ./probe display 1 > /dev/null & D=$!; sleep 6; ./probe list | grep screen; X=$(./probe list | sed -n 's/^screen {{\(-*[0-9]*\), .* scale 2 .*/\1/p' | head -1); do_ "at $((X+40)) 60"; sleep 2; shot 21-second; ./probe list | grep -i trial; ./probe click $((X+600)) 600; word 4; since; kill $D; sleep 4; shot 22-screen-gone; ./probe list | grep -i trial; do_ "at 60 60"; sleep 1
echo "== closing, 1: only letting go of the terminal"; touch /tmp/trial-drop; sh_ 'sleep 1001 & nohup sleep 1002 >/dev/null 2>&1 & (trap "" HUP; exec sleep 1003) & disown; python3 -c "import signal,time; signal.signal(signal.SIGHUP,signal.SIG_IGN); time.sleep(1004)"'; sleep 2; pgrep -fl "sleep.1?00[1-4]"; W=3 do_ "main stop()"; echo "left:"; pgrep -fl "sleep.100[1-4]" ; shot 23-closed; since; pkill -f "sleep.100[1-4]"
echo "-- 2: ending the whole session"; rm /tmp/trial-drop; W=4 do_ "main start()"; sh_ 'sleep 1001 & nohup sleep 1002 >/dev/null 2>&1 & (trap "" HUP; exec sleep 1003) & disown; python3 -c "import signal,time; signal.signal(signal.SIGHUP,signal.SIG_IGN); time.sleep(1004)"'; sleep 2; pgrep -fl "sleep.100[1-4]"; W=4 do_ "main stop()"; echo "left:"; pgrep -fl "sleep.100[1-4]"; since
echo "-- the main page after closing: window grows, keys work"; ./probe click 140 125; word 0; since
echo "-- 3: quitting the app"; W=4 do_ "main start()"; sh_ 'sleep 1001 & sleep 1002'; quit; echo "left:"; pgrep -fl "sleep.100[1-4]"; since
echo "-- 4: the app is killed"; launch > /dev/null; sh_ 'sleep 1001 & sleep 1002'; pgrep -fl "sleep.100[12]"; pkill -9 -x trial; sleep 2; echo "left:"; pgrep -fl "sleep.100[1-4]"; pkill -f "sleep.100[1-4]"
echo "== without TERM and LANG set"; touch /tmp/trial-bare; launch | grep env; sh_ 'echo $TERM LANG=$LANG $(tput colors) > /tmp/shell-says; echo "żółć 你好"'; cat /tmp/shell-says; shot 24-bare; rm /tmp/trial-bare; quit
echo "== the page from an address of its own"; touch /tmp/trial-scheme; launch; do_ "main attack()"; sleep 3; do_ "terminal look()"; since | grep -i "heard\|origin\|broadcast\|WORKED"; rm /tmp/trial-scheme; quit
done
ls ~/Library/Logs/DiagnosticReports | grep -i trial; cp ~/Library/Logs/DiagnosticReports/trial* $O/ 2>/dev/null; true
