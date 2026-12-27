# Sift on iPhone and Apple Watch

An iPhone app that takes your queue along, a widget that counts what is left, and a watch app that taps you when checks pass on a PR you have read. It is not in the App Store.

The phone talks to your Mac and to nothing else, straight over the network both are on. There is no server in between, and the app never gets your GitHub login. `src-tauri/src/phone.rs` is the other side of the line.

## Build it

You need a Mac with Xcode 26 or later, and [XcodeGen](https://github.com/yonaskolb/XcodeGen), which makes the Xcode project from `project.yml`.

```sh
cd phone/ios
SIFT_TEAM=<your team id> xcodegen
open Sift.xcodeproj
```

Pick your iPhone and press Run. The names `dev.sift.phone` and `group.dev.sift.phone` can belong to one team only, so change them in `project.yml`, `Shared/Shelf.swift` and `App/SiftApp.swift` if Xcode says that they are taken.

In a simulator, which has no camera, start it with what the code on the Mac says: `xcrun simctl launch booted dev.sift.phone -pair 'https://studio.local:47438/#…'`.

## What is where

| Part      | What it does                                                                                    |
| --------- | ----------------------------------------------------------------------------------------------- |
| `Core/`   | What the queue is, what waits for the Mac, who may be approved. `swift test` runs on Linux too. |
| `App/`    | The iPhone app. Only `Phone.swift` changes what is kept.                                        |
| `Widget/` | The widget. It fetches nothing and shows what the app left for it.                              |
| `Watch/`  | The watch app. It only talks to the phone.                                                      |
| `Shared/` | What more than one of them shows.                                                               |

`bun scripts/check.ts --ios` runs the tests and builds everything. GitHub does the same when something in here changes.

## What must always hold

1. **A high risk is never approved from the watch.** The Mac does not offer it, the Mac refuses it, and `Yes` in `Core` cannot be made for it.
2. **Double Tap never approves.** It presses "Later", or "Undo". The alert has no Approve button, because Double Tap would press it.
3. **Approving takes two taps on two screens,** and it is off until you turn it on in Sift on the Mac.
4. **No code on a screen that shows without unlocking.** The widget and the watch get counts, titles and names.
5. **Only the Mac whose code you scanned.** The code holds the SHA-256 of its certificate, and no other is trusted.

## What it cannot do without a server

- **Tap you the moment checks pass.** The phone hears it when it next asks the Mac: every 20 seconds while the app is open, and otherwise when iOS allows it, which can take hours. Only a push can wake a phone at once, and a push always goes through Apple.
- **Reach the Mac from elsewhere.** Away from its network, answers and a yes wait on the phone.
- **Wake a sleeping Mac.**
