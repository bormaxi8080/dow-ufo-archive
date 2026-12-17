// swiftc -O scripts/pdf_text.swift -o .local/pdf-text
import Foundation
import PDFKit
import AppKit

struct Page: Codable {
    let method: String
    let text: String
}

func extract(_ page: PDFPage) throws -> Page {
    let layer = (page.string ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    let letters = layer.filter { $0.isLetter }
    if letters.count >= 60 && !layer.contains("\u{fffd}") {
        return Page(method: "embedded", text: layer)
    }
    let bounds = page.bounds(for: .cropBox)
    let scale = 1650 / max(bounds.width, bounds.height, 1)
    let image = page.thumbnail(of: NSSize(width: bounds.width * scale, height: bounds.height * scale), for: .cropBox)
    guard let cg = image.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
        throw NSError(domain: "Render", code: 1)
    }
    let tmp = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".png")
    defer { try? FileManager.default.removeItem(at: tmp) }
    let bitmap = NSBitmapImageRep(cgImage: cg)
    guard let png = bitmap.representation(using: .png, properties: [:]) else {
        throw NSError(domain: "PNG", code: 1)
    }
    try png.write(to: tmp)
    let task = Process()
    task.executableURL = URL(fileURLWithPath: "/usr/bin/env")
    task.environment = ProcessInfo.processInfo.environment.merging(["OMP_THREAD_LIMIT": "1"]) { _, new in new }
    task.arguments = ["tesseract", tmp.path, "stdout", "-l", "eng"]
    let pipe = Pipe()
    task.standardOutput = pipe
    try task.run()
    let bytes = pipe.fileHandleForReading.readDataToEndOfFile()
    task.waitUntilExit()
    guard task.terminationStatus == 0 else { throw NSError(domain: "Tesseract", code: Int(task.terminationStatus)) }
    let text = String(decoding: bytes, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
    if text.isEmpty || (!layer.contains("\u{fffd}") && text.filter({ $0.isLetter }).count < letters.count) {
        return Page(method: layer.isEmpty ? "empty" : "embedded", text: layer)
    }
    return Page(method: "tesseract", text: text)
}

let input = URL(fileURLWithPath: CommandLine.arguments[1])
let output = URL(fileURLWithPath: CommandLine.arguments[2])
guard let pdf = PDFDocument(url: input), pdf.pageCount > 0, !pdf.isLocked else { exit(1) }
let encoder = JSONEncoder()
encoder.outputFormatting = [.sortedKeys]
var pages = [Page]()
for i in 0..<pdf.pageCount {
    try autoreleasepool {
        guard let page = pdf.page(at: i) else { throw NSError(domain: "PDF", code: i) }
        pages.append(try extract(page))
    }
}
try encoder.encode(pages).write(to: output, options: .atomic)
