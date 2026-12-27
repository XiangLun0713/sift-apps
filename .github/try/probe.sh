cd "$(mktemp -d)" && O=$1
bundle() { mkdir -p $1.app/Contents/MacOS; cp probe $1.app/Contents/MacOS/$1; printf '<plist version="1.0"><dict><key>CFBundleExecutable</key><string>%s</string><key>CFBundleIdentifier</key><string>try.%s</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleName</key><string>%s</string></dict></plist>' $1 $1 $1 > $1.app/Contents/Info.plist; codesign -s - $1.app; }
clang -fobjc-arc -w -framework Cocoa -undefined dynamic_lookup $O/probe.m -o probe || exit 1
bundle Pet; bundle Other; sw_vers
./probe list
for way in window joins mask panel swapped; do
  echo "== $way"
  open -n Pet.app --stderr $O/$way.err --args $way; sleep 3
  open -n Other.app --stderr $O/$way-other.err --args full; sleep 7
  ./probe list | grep -v "Window Server\|Dock\|Control Cent" ; screencapture -x $O/$way.png; cat $O/$way.err
  pkill -x Pet; pkill -x Other; sleep 3
done
echo "== display"; ./probe display 1 & sleep 5; ./probe list | grep screen; ./probe display 2 & sleep 5; ./probe list | grep screen; kill %1; sleep 3; ./probe list | grep screen; kill %2
