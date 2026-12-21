# Eco Link

Share a Mac or Windows desktop over your local network. Use the Windows keyboard and mouse on a Mac, including when no screen is streaming.

[Download for Apple Silicon](https://github.com/1zyxu/eco-link/releases/latest/download/EcoLink-Mac.zip) · [Windows x64 installer](https://github.com/1zyxu/eco-link/releases/latest/download/EcoLink-Windows.exe) · [Release notes](https://github.com/1zyxu/eco-link/releases/latest)

## Start sharing

1. Install the same release on both computers. On Mac, unzip the app and put it in a writable Applications folder. Open Eco Link on both computers on a trusted private Wi-Fi or Ethernet network.
2. On the sending computer, choose **Screen + audio**, **Screen only**, **Audio only** or **Connect only**. Find your other computer under **Nearby devices** and click **Share** or **Connect**.
3. Check the device name and network address on the receiving computer. Click **Accept** to start or **Decline** to dismiss. No pairing code is needed. The initial request expires after 45 seconds.
4. Use **Switch** on the receiving computer to start sending in the other direction. The current source can also click **Request** and the other device can approve or decline. The Source label shows which device is sending. One source shares at a time. **Stop** ends media. **Disconnect** ends the session and releases control.

The app shares the primary display by default. If automatic capture fails on Mac, click **Choose Screen** to use the macOS picker where supported. For Screen + audio, Eco Link can continue with video alone if system audio is unavailable. Audio only never falls back to sending video. Audio only stops the local video track before sending. The capture API may still request screen recording access. System output can continue playing on the source. Microphone audio is excluded. Protected content may be unavailable.

## Low-latency video

Update both computers to 1.2.0 or newer. Start with **Auto** at **60 fps**. Auto caps capture at 1536 × 864 and reduces it under sustained encoder or network pressure. **Fast · 720p** caps capture at 1280 × 720 and targets a lower bitrate. Try 30 fps if capacity is limited. Full HD and QHD favor detail. The FPS and resolution menus on either computer change the current video sender without restarting capture. Actual frame rate and resolution may be lower.

The receiver reports decoded FPS, network round-trip time (RTT) and recent average jitter buffer delay when available. Neither RTT nor buffer delay measures complete screen-to-screen latency. For unstable Wi-Fi, use wired networking or move both computers closer to the access point.

If the initial TCP connection fails, supported peers try connecting in the reverse direction automatically. You still have to accept the invitation. No firewall settings are changed.

## OBS video output

With Windows sending video, click **OBS output** on the Mac. In OBS, use window capture and select **Eco Link OBS**. This frameless window contains only the remote video. It is muted so the main player remains the single audio source. Keep the output window open and unminimized. It goes black when receiving stops and closes on disconnect. The same workflow works in reverse. The Windows source is the entire primary display, including any visible notifications.

## Control your Mac

On Mac, click **Allow mouse & keyboard** and grant Accessibility access if prompted. Retry the button after granting permission. On Windows, select a mouse speed and click **Control Mac**. Move, click, drag, scroll or type with Eco Link focused.

**Press Esc to return both controls to Windows.** Changing focus also releases them. The Mac can revoke access independently. Screen sharing continues after releasing control.

Left Ctrl maps to Command, right Ctrl to Control and Alt to Option. The key map supports common US keyboard keys. OS-reserved shortcuts can stay local. Pointer movement is limited to the primary Mac display.

## Network and privacy

- On macOS, allow Local Network and Screen & System Audio Recording when prompted. Reopen the app after changing permissions. Allow private network access through Windows Firewall.
- Discovery broadcasts the computer name, platform and a temporary public key. The app uses UDP 47840–47841 for discovery, TCP 47838–47839 for signaling, and dynamic WebRTC media ports. Guest Wi-Fi with device isolation, VPNs and blocked broadcasts can prevent discovery.
- Use a trusted network. Discovery names and IPs do not authenticate device ownership. A malicious LAN participant could impersonate a device. Accept only expected requests. Signaling uses X25519, HKDF and AES-GCM. WebRTC carries encrypted media and input directly between peers.
- The packaged app checks GitHub Releases on launch and every six hours. New versions download automatically. Eco Link verifies the Ed25519-signed release metadata and SHA-256 package hash. Disconnect and click **Install** when ready. Mac updates require write access beside the app and keep the previous bundle in a hidden backup folder.
- This early release has an ad hoc Mac signature and no Apple notarization or Windows publisher certificate. OS warnings may appear. The release signature is separate from platform signing.

## Development

Build on Apple Silicon with Xcode, Node.js and npm.

```sh
npm ci
bash build.sh
node update-test.cjs
node capture-test.cjs
```

For the local integration test, extract the matching Electron Darwin ARM64 archive into .test so .test/Electron.app exists. Run `npm test`. Two local Electron processes exercise discovery, decline, accept, automatic sharing, both stream directions and input release. The test substitutes canvas and oscillator media, simulated pointer lock and an input logger. It does not measure physical device latency or verify Windows installation and native capture.

For a release, bump the version and rebuild. The maintainer runs `node sign.cjs` with the private release key outside the repository, then publishes both packages, SHA256SUMS.txt and update.json to the matching GitHub release tag. Forks should replace the GitHub URL in app/updates.cjs and use their own signing key pair.

Frame rate settings of 30, 60 and 120 fps are targets. Capture, encoding, hardware and network conditions determine actual results.
