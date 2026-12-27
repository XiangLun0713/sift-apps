O=$1; APP=$2; cd "$(mktemp -d)"
clang -fobjc-arc -w -framework Cocoa -undefined dynamic_lookup $O/probe.m -o probe || exit 1
mkdir -p Other.app/Contents/MacOS; cp probe Other.app/Contents/MacOS/Other; printf '<plist version="1.0"><dict><key>CFBundleExecutable</key><string>Other</string><key>CFBundleIdentifier</key><string>try.Other</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleName</key><string>Other</string></dict></plist>' > Other.app/Contents/Info.plist; codesign -s - Other.app
rm -f /tmp/pet-said; touch /tmp/pet-said; tail -f /tmp/pet-said | grep -v "asks in" & 
do_() { echo $@ > /tmp/pet-do; sleep 2.5; }
see() { ./probe list | grep -i "front\|screen\|sift\|other"; screencapture -x $O/$1.png $O/$1-b.png $O/$1-c.png 2>/dev/null; }
asks() { sleep 4.2; grep asks /tmp/pet-said | tail -1; }
other() { open -n Other.app --stderr $O/other.err --args full $1; sleep $2; }
H=$(./probe list | sed -n 's/^screen {{0, 0}.*visible {{0, \([0-9]*\)}.*/\1/p'); S=$(./probe list | sed -n 's/^screen {{0, 0}, {[0-9]*, \([0-9]*\)}}.*/\1/p'); Y=$((S-H-25)); echo "the pet stands at 60,$Y"
presses() { for i in 1 2 3 4 5; do ./probe move 500 300; ./probe click 60 $Y; sleep .6; ./probe list | grep front; ./probe click 700 300; sleep .4; done; }
for way in plain spi; do echo "== presses, $way"; echo $way > /tmp/pet-way
open $APP --stderr $O/sift-$way.err --env RUST_BACKTRACE=1; sleep 5; do_ all; cat $O/sift-$way.err
echo windowed; open -n Other.app --args full windowed; sleep 3; presses; pkill -x Other; sleep 1
echo full screen; open -n Other.app --args full; sleep 6; presses; pkill -x Other; sleep 3
osascript -e 'tell application id "dev.sift.desktop" to quit'; sleep 2; done
rm -f $O/other.err
open $APP --stderr $O/sift.err --env RUST_BACKTRACE=1; sleep 6
echo "== 1 out on one screen"; do_ all; see 1; asks
echo "== 2 the other app in front, windowed: press the pet, then beside it, then type"
other windowed 3; ./probe move 500 300; ./probe click 60 $Y; sleep 1; ./probe list | grep front; ./probe key; ./probe click 400 200; sleep 1; ./probe list | grep front; cat $O/other.err; see 2; pkill -x Other; sleep 1
echo "== 3 over the other app in full screen"; other "" 7; ./probe move 500 300; see 3; ./probe click 60 $Y; sleep 1; ./probe list | grep front; ./probe key; ./probe click 700 $Y; sleep 1; cat $O/other.err; see 3-after; pkill -x Other; sleep 3
echo "== 4 Sift itself in full screen"; do_ front full; sleep 3; see 4; do_ full; sleep 2
echo "== 5 Mission Control"; open -a "Mission Control"; sleep 2; see 5; open -a "Mission Control"; sleep 2
echo "== 6 a second and a third screen"; ./probe move 500 300
./probe display 1 & sleep 6; see 6; asks
X=$(./probe list | sed -n 's/^screen {{\(-*[0-9]*\), .* scale 2 .*/\1/p' | head -1); echo "to the second at $((X+600))"; ./probe move $((X+600)) 600; asks; see 6-moved
./probe display 2 & sleep 6; see 7; asks
echo "== 7 main only, off, on and off quickly"; do_ main; see 8; asks; do_ all; see 9; do_ off; see 10; asks; do_ off all off all; see 11; do_ off all off; see 12
echo "== 8 processor"; ./probe move 500 300
cpu() { ps -A -o time=,command= | grep "WebKit\|MacOS/sift" | grep -v grep | awk '{split($1,t,":"); s+=t[1]*60+t[2]} END {printf "%.2f", s}'; }
use() { sleep 3; a=$(cpu); sleep 15; b=$(cpu); echo "$1: $(echo "($b-$a)/15*100" | bc -l | cut -c1-5)% of one core"; asks; }
do_ off; use "no pet"; do_ walk; use "walking on three screens"; do_ main; use "walking on the main screen"
kill $(pgrep -f "probe display"); sleep 4; do_ walk; use "every screen, one there"; see 13
do_ all; use "standing still, one screen"
echo "== 9 quit"; osascript -e 'tell application id "dev.sift.desktop" to quit'; sleep 3; pgrep -x sift && echo "still there"; ls ~/Library/Logs/DiagnosticReports | tee $O/crashes.txt; cp ~/Library/Logs/DiagnosticReports/sift* $O/ 2>/dev/null
log show --last 6m --predicate 'process == "sift" AND messageType >= 16' --style compact 2>/dev/null | grep -v networkd | grep -i "NSWindow\|panel\|KVO\|exception" | head -20
cat $O/sift.err; cp /tmp/pet-said $O/said.txt; kill $(jobs -p) 2>/dev/null; true
