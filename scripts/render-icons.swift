import AppKit
import Foundation

let destination = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
let sizes = [16, 32, 48, 64]

func render(source: URL, size: Int, output: URL) throws {
    guard let image = NSImage(contentsOf: source) else { throw CocoaError(.fileReadCorruptFile) }
    let pixels = NSBitmapImageRep(
        bitmapDataPlanes: nil,
        pixelsWide: size,
        pixelsHigh: size,
        bitsPerSample: 8,
        samplesPerPixel: 4,
        hasAlpha: true,
        isPlanar: false,
        colorSpaceName: .deviceRGB,
        bytesPerRow: 0,
        bitsPerPixel: 0
    )!
    NSGraphicsContext.saveGraphicsState()
    let context = NSGraphicsContext(bitmapImageRep: pixels)!
    NSGraphicsContext.current = context
    context.imageInterpolation = .high
    context.cgContext.clear(CGRect(x: 0, y: 0, width: size, height: size))
    image.draw(in: CGRect(x: 0, y: 0, width: size, height: size), from: .zero, operation: .sourceOver, fraction: 1)
    NSGraphicsContext.restoreGraphicsState()
    guard let data = pixels.representation(using: .png, properties: [:]) else { throw CocoaError(.fileWriteUnknown) }
    try data.write(to: output, options: .atomic)
}

func verifyToolbarIcon(_ url: URL, size: Int) throws {
    guard let source = NSImage(contentsOf: url), let tiff = source.tiffRepresentation,
          let image = NSBitmapImageRep(data: tiff), image.pixelsWide == size, image.pixelsHigh == size,
          let bytes = image.bitmapData else { throw CocoaError(.fileReadCorruptFile) }
    var transparent = false, visible = false
    var offset = 0
    for _ in 0..<(size * size) {
        let red = bytes[offset], green = bytes[offset + 1], blue = bytes[offset + 2], alpha = bytes[offset + 3]
        transparent = transparent || alpha == 0
        visible = visible || alpha > 0
        guard red == green && green == blue else { throw CocoaError(.fileReadCorruptFile) }
        offset += 4
    }
    guard transparent && visible else { throw CocoaError(.fileReadCorruptFile) }
}


for size in sizes {
    let out = destination.appendingPathComponent("fc-\(size).png")
    try render(source: destination.appendingPathComponent("fc.svg"), size: size, output: out)
    try verifyToolbarIcon(out, size: size)
}
let asset = destination.appendingPathComponent("fc-app.svg")
for size in [48, 128, 256, 512] {
    try render(source: asset, size: size, output: destination.appendingPathComponent("\(size).png"))
}
let project = destination.deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("safari/freeCode/freeCode")
try render(source: asset, size: 1024, output: project.appendingPathComponent("Resources/Icon.png"))
for size in [16,32,128,256,512] {
    for scale in [1,2] {
        try render(source: asset, size: size*scale, output: project.appendingPathComponent("Assets.xcassets/AppIcon.appiconset/mac-icon-\(size)@\(scale)x.png"))
    }
}
