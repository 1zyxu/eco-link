import ApplicationServices
import Foundation

guard AXIsProcessTrusted() else { exit(1) }

var held = Set<CGKeyCode>()
let mods: [CGKeyCode: CGEventFlags] = [55:.maskCommand,56:.maskShift,58:.maskAlternate,59:.maskControl]
var flags: CGEventFlags { held.compactMap { mods[$0] }.reduce(CGEventFlags()) { $0.union($1) } }
func post(_ k: CGKeyCode, _ down: Bool) {
    if down { held.insert(k) } else { held.remove(k) }
    let ev = CGEvent(keyboardEventSource:nil, virtualKey:k, keyDown:down)
    ev?.flags = flags
    ev?.post(tap:.cghidEventTap)
}

let buttons: [CGMouseButton] = [.left, .center, .right]
let downs: [CGEventType] = [.leftMouseDown, .otherMouseDown, .rightMouseDown]
let ups: [CGEventType] = [.leftMouseUp, .otherMouseUp, .rightMouseUp]
let drags: [CGEventType] = [.leftMouseDragged, .otherMouseDragged, .rightMouseDragged]
var pressed = Set<Int>()
var position = CGEvent(source:nil)?.location ?? .zero
var lastClick = Date.distantPast
var lastPoint = CGPoint.zero
var lastButton = -1
var count: Int64 = 0

func pointer(_ action: String, _ x: Int, _ y: Int) {
    if action == "reset" {
        for b in Array(pressed) { pointer("button", b, 0) }
        for k in Array(held) { post(k, false) }
        position = CGEvent(source:nil)?.location ?? position
        return
    }
    if action == "scroll" {
        let ev = CGEvent(scrollWheelEvent2Source:nil, units:.pixel, wheelCount:2,
                         wheel1:Int32(clamping:-y), wheel2:Int32(clamping:-x), wheel3:0)
        ev?.flags = flags
        ev?.post(tap:.cghidEventTap)
        return
    }
    var b = pressed.sorted().first ?? 0
    var kind: CGEventType = pressed.isEmpty ? .mouseMoved : drags[b]
    if action == "move" {
        let box = CGDisplayBounds(CGMainDisplayID())
        position.x = min(box.maxX-1,max(box.minX,position.x+CGFloat(x)))
        position.y = min(box.maxY-1,max(box.minY,position.y+CGFloat(y)))
    } else if action == "button", buttons.indices.contains(x) {
        b = x
        if y == 1 {
            guard pressed.insert(b).inserted else { return }
            kind = downs[b]
            let close = hypot(lastPoint.x-position.x,lastPoint.y-position.y) < 5
            count = b == lastButton && close && Date().timeIntervalSince(lastClick)<0.45 ? count+1 : 1
            lastClick = Date()
            lastPoint = position
            lastButton = b
        } else {
            guard pressed.remove(b) != nil else { return }
            kind = ups[b]
        }
    } else { return }
    let ev = CGEvent(mouseEventSource:nil, mouseType:kind, mouseCursorPosition:position, mouseButton:buttons[b])
    ev?.flags = flags
    if action == "button" { ev?.setIntegerValueField(.mouseEventClickState, value:count) }
    if action == "move" {
        ev?.setIntegerValueField(.mouseEventDeltaX, value:Int64(x))
        ev?.setIntegerValueField(.mouseEventDeltaY, value:Int64(y))
    }
    ev?.post(tap:.cghidEventTap)
}
print("ready")
fflush(stdout)
while let line = readLine() {
    let a = line.split(separator:" ")
    if a.count == 2, let k = UInt16(a[0]), k <= 126 { post(k,a[1]=="1") }
    if a.count == 3, let x = Int(a[1]), let y = Int(a[2]), (-8192...8192).contains(x), (-8192...8192).contains(y) {
        pointer(String(a[0]),x,y)
    }
}
pointer("reset",0,0)
