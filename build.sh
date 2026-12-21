#!/bin/bash
set -eu
mkdir -p build
swift Icon.swift
swiftc -O Keys.swift -o EcoKeys
npm run mac
bundle="release/mac-arm64/Eco Link.app"
codesign --force --sign - "$bundle/Contents/Resources/EcoKeys"
codesign --force --deep --sign - "$bundle"
codesign --verify --deep --strict "$bundle"
ditto -c -k --keepParent "$bundle" release/EcoLink-Mac.zip
npm run win
(cd release && shasum -a 256 EcoLink-Mac.zip EcoLink-Windows.exe > SHA256SUMS.txt)
