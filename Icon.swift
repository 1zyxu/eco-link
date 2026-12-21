import AppKit
let image=NSImage(size:NSSize(width:1024,height:1024))
image.lockFocus()
let bg=NSBezierPath(roundedRect:NSRect(x:52,y:52,width:920,height:920),xRadius:212,yRadius:212)
NSGradient(starting:NSColor(srgbRed:0.11,green:0.29,blue:0.31,alpha:1),ending:NSColor(srgbRed:0.03,green:0.07,blue:0.15,alpha:1))!.draw(in:bg,angle:-72)
for i in 0...1 {
 let r=NSBezierPath(roundedRect:NSRect(x:202+i*196,y:384-i*126,width:424,height:350),xRadius:94,yRadius:94)
 r.lineWidth=57
 (i==0 ? NSColor(srgbRed:0.37,green:1,blue:0.78,alpha:1):NSColor(srgbRed:0.66,green:0.72,blue:1,alpha:1)).setStroke()
 r.stroke()
}
image.unlockFocus()
try NSBitmapImageRep(data:image.tiffRepresentation!)!.representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:"build/icon.png"))
