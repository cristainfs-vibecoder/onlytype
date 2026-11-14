import Foundation
import AppKit
import CryptoKit
import UniformTypeIdentifiers
import CoreText
import CoreGraphics

struct FileFailure: Error {
    let code: String
    let message: String
}

let manager = FileManager.default

func fail(_ code: String, _ message: String) -> FileFailure {
    FileFailure(code: code, message: message)
}

func fontCatalog() -> (paths: [String], revision: String) {
    let urls = CTFontManagerCopyAvailableFontURLs() as! [URL]
    let paths = Array(Set(urls.filter { $0.isFileURL }.map { $0.resolvingSymlinksInPath().path })).sorted()
    let revision = SHA256.hash(data: Data(paths.joined(separator: "\n").utf8)).map { String(format: "%02x", $0) }.joined()
    return (paths, revision)
}

// Read the actual face tables; family names alone do not describe OpenType capabilities.
func fontFeatures(_ family: String, bold: Bool, italic: Bool) throws -> [String: Any] {
    let descriptor = CTFontDescriptorCreateWithAttributes([kCTFontFamilyNameAttribute: family] as CFDictionary)
    guard let matched = CTFontDescriptorCreateMatchingFontDescriptor(descriptor, Set([kCTFontFamilyNameAttribute as String]) as CFSet) else {
        throw fail("FONT_NOT_FOUND", "A família de fonte não está instalada.")
    }
    let base = CTFontCreateWithFontDescriptor(matched, 12, nil)
    var traits: CTFontSymbolicTraits = []
    if bold { traits.insert(.traitBold) }
    if italic { traits.insert(.traitItalic) }
    let font = CTFontCreateCopyWithSymbolicTraits(base, 12, nil, traits, [.traitBold, .traitItalic]) ?? base
    var names: [String: String] = [:]
    var options: [String: [[String: Any]]] = [:]
    for group in CTFontCopyFeatures(font) as? [[String: Any]] ?? [] {
        let characterAlternatives = (group[kCTFontFeatureTypeIdentifierKey as String] as? Int) == kCharacterAlternativesType
        let groupTag = group[kCTFontOpenTypeFeatureTag as String] as? String ?? (characterAlternatives ? "aalt" : nil)
        if let tag = groupTag,
           let name = group[kCTFontFeatureTypeNameKey as String] as? String { names[tag] = name }
        for selector in group[kCTFontFeatureTypeSelectorsKey as String] as? [[String: Any]] ?? [] {
            let value = selector[kCTFontOpenTypeFeatureValue as String] as? Int
                ?? (characterAlternatives ? selector[kCTFontFeatureSelectorIdentifierKey as String] as? Int : nil)
            if let tag = selector[kCTFontOpenTypeFeatureTag as String] as? String ?? groupTag,
               let value = value, value > 0,
               let name = selector[kCTFontFeatureSelectorNameKey as String] as? String {
                if names[tag] == nil { names[tag] = name }
                if !(options[tag] ?? []).contains(where: { ($0["value"] as? Int) == value }) {
                    options[tag, default: []].append(["value": value, "name": name])
                }
            }
        }
    }
    var features: [String: [String]] = [:]
    for table in ["GSUB", "GPOS"] {
        let tag = table.utf8.reduce(UInt32(0)) { ($0 << 8) | UInt32($1) }
        guard let bytes = CTFontCopyTable(font, tag, CTFontTableOptions(rawValue: 0)) as Data? else { continue }
        func word(_ offset: Int) -> Int? {
            guard offset >= 0, offset + 2 <= bytes.count else { return nil }
            return Int(bytes[offset]) << 8 | Int(bytes[offset + 1])
        }
        guard let list = word(6), list > 0, let count = word(list), count <= (bytes.count - list - 2) / 6 else { continue }
        for index in 0..<count {
            let offset = list + 2 + index * 6
            guard let feature = String(data: bytes.subdata(in: offset..<offset + 4), encoding: .ascii),
                  feature.range(of: "^[a-zA-Z0-9]{4}$", options: .regularExpression) != nil else { continue }
            if !(features[feature] ?? []).contains(table) { features[feature, default: []].append(table) }
        }
    }
    return ["family": CTFontCopyFamilyName(font) as String, "postscript": CTFontCopyPostScriptName(font) as String,
            "style": CTFontCopyName(font, kCTFontStyleNameKey) as String? ?? "",
            "bold": CTFontGetSymbolicTraits(font).contains(.traitBold), "italic": CTFontGetSymbolicTraits(font).contains(.traitItalic),
            "features": features.keys.sorted().map { ["tag": $0, "name": names[$0] ?? $0, "tables": features[$0]!, "options": options[$0] ?? []] as [String: Any] }]
}

func bytes(_ url: URL) throws -> Data {
    let attributes = try manager.attributesOfItem(atPath: url.path)
    guard attributes[.type] as? FileAttributeType == .typeRegular else {
        throw fail("INVALID_FILE", "Escolha um arquivo regular.")
    }
    guard (attributes[.size] as? NSNumber)?.int64Value ?? Int64.max <= 104857600 else {
        throw fail("TOO_LARGE", "O limite por arquivo é de 100 MB.")
    }
    return try Data(contentsOf: url)
}

func metadata(_ url: URL, _ data: Data) throws -> [String: Any] {
    let attributes = try manager.attributesOfItem(atPath: url.path)
    let device = (attributes[.systemNumber] as? NSNumber)?.stringValue ?? ""
    let inode = (attributes[.systemFileNumber] as? NSNumber)?.stringValue ?? ""
    return ["path": url.path, "hash": SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined(),
            "identity": "\(device):\(inode)", "size": data.count]
}

func coordinate(_ url: URL, writing: Bool, _ body: (URL) throws -> [String: Any]) throws -> [String: Any] {
    var coordinationError: NSError?
    var result: Result<[String: Any], Error>?
    let accessor: (URL) -> Void = { coordinatedURL in result = Result { try body(coordinatedURL) } }
    let coordinator = NSFileCoordinator()
    if writing {
        coordinator.coordinate(writingItemAt: url, options: .forReplacing, error: &coordinationError, byAccessor: accessor)
    } else {
        coordinator.coordinate(readingItemAt: url, options: [], error: &coordinationError, byAccessor: accessor)
    }
    if let error = coordinationError { throw error }
    guard let value = result else { throw fail("COORDINATION_FAILED", "Não foi possível coordenar o acesso ao arquivo.") }
    return try value.get()
}

func run(_ arguments: [String]) throws -> [String: Any] {
    guard let operation = arguments.first else { throw fail("INVALID_ARGUMENTS", "Operação ausente.") }
    if operation == "validate-pdf" {
        guard arguments.count == 2 else { throw fail("INVALID_ARGUMENTS", "Caminho ausente.") }
        let url = URL(fileURLWithPath: arguments[1])
        guard let document = CGPDFDocument(url as CFURL), document.catalog != nil,
              document.numberOfPages > 0, !document.isUnlocked || document.page(at: 1) != nil else {
            throw fail("FORMAT", "O resultado recebido não é um PDF válido.")
        }
        return ["valid": true]
    }
    if operation == "reveal" {
        guard arguments.count == 2, (arguments[1] as NSString).isAbsolutePath, !arguments[1].contains("\0") else {
            throw fail("INVALID_ARGUMENTS", "Informe o caminho absoluto do documento.")
        }
        let url = URL(fileURLWithPath: arguments[1]).standardizedFileURL
        guard manager.fileExists(atPath: url.path) else {
            throw fail("NOT_FOUND", "O documento foi movido ou removido da pasta original.")
        }
        let attributes = try manager.attributesOfItem(atPath: url.path)
        guard attributes[.type] as? FileAttributeType == .typeRegular else {
            throw fail("INVALID_FILE", "O caminho original não é mais um arquivo regular.")
        }
        NSWorkspace.shared.activateFileViewerSelecting([url])
        return ["revealed": true]
    }
    if operation == "font-catalog" {
        guard arguments.count == 1 else { throw fail("INVALID_ARGUMENTS", "Operação de fontes sem argumentos.") }
        let catalog = fontCatalog()
        return ["paths": catalog.paths, "total": catalog.paths.count, "revision": catalog.revision]
    }
    if operation == "font-features" {
        guard arguments.count == 4, !arguments[1].isEmpty, arguments[1].utf8.count <= 512,
              !arguments[1].contains("\0"), ["0", "1"].contains(arguments[2]), ["0", "1"].contains(arguments[3]) else {
            throw fail("INVALID_ARGUMENTS", "Informe a família e as variantes da fonte.")
        }
        return try fontFeatures(arguments[1], bold: arguments[2] == "1", italic: arguments[3] == "1")
    }
    if operation == "fonts" {
        let offset = arguments.count > 1 ? Int(arguments[1]) ?? -1 : 0
        let limit = arguments.count > 2 ? Int(arguments[2]) ?? -1 : 100
        guard offset >= 0, limit >= 1, limit <= 100 else {
            throw fail("INVALID_ARGUMENTS", "Página de fontes inválida.")
        }
        let catalog = fontCatalog()
        return ["paths": Array(catalog.paths.dropFirst(offset).prefix(limit)), "total": catalog.paths.count, "revision": catalog.revision]
    }
    if operation == "choose" || operation == "choose-copy" || operation == "choose-new" || operation == "choose-folder" {
        let app = NSApplication.shared
        app.setActivationPolicy(.regular)
        let menu = NSMenu()
        menu.addItem(NSMenuItem())
        let edit = NSMenu(title: "Editar")
        let editItem = NSMenuItem()
        editItem.submenu = edit
        menu.addItem(editItem)
        for (title, action, key) in [
            ("Desfazer", Selector(("undo:")), "z"),
            ("Refazer", Selector(("redo:")), "Z"),
            ("Cortar", #selector(NSText.cut(_:)), "x"),
            ("Copiar", #selector(NSText.copy(_:)), "c"),
            ("Colar", #selector(NSText.paste(_:)), "v"),
            ("Selecionar tudo", #selector(NSText.selectAll(_:)), "a")
        ] {
            edit.addItem(withTitle: title, action: action, keyEquivalent: key)
        }
        app.mainMenu = menu
        app.finishLaunching()
        app.activate(ignoringOtherApps: true)
        if operation == "choose-folder" {
            let panel = NSOpenPanel()
            panel.title = "Escolher pasta"
            panel.canChooseFiles = false
            panel.canChooseDirectories = true
            panel.allowsMultipleSelection = false
            panel.canCreateDirectories = true
            return ["path": panel.runModal() == .OK ? panel.url?.path as Any : NSNull()]
        }
        if operation == "choose" {
            let panel = NSOpenPanel()
            panel.title = "Abrir arquivo original no ONLYOFFICE"
            panel.canChooseDirectories = false
            panel.allowsMultipleSelection = false
            panel.allowedContentTypes = ["docx", "xlsx", "pptx", "pdf"].compactMap { UTType(filenameExtension: $0) }
            return ["path": panel.runModal() == .OK ? panel.url?.path as Any : NSNull()]
        }
        let panel = NSSavePanel()
        panel.title = operation == "choose-new" ? "Criar documento a partir do modelo" : "Salvar cópia de recuperação"
        panel.nameFieldStringValue = arguments.count > 1 ? arguments[1] : "Recuperação.docx"
        if operation == "choose-new", arguments.count > 2, !arguments[2].isEmpty {
            panel.directoryURL = URL(fileURLWithPath: arguments[2], isDirectory: true)
        }
        if let type = UTType(filenameExtension: (panel.nameFieldStringValue as NSString).pathExtension) {
            panel.allowedContentTypes = [type]
        }
        return ["path": panel.runModal() == .OK ? panel.url?.path as Any : NSNull()]
    }
    guard arguments.count >= 3 else { throw fail("INVALID_ARGUMENTS", "Caminho ausente.") }
    let requested = URL(fileURLWithPath: arguments[1]).standardizedFileURL
    let other = URL(fileURLWithPath: arguments[2]).standardizedFileURL
    if operation == "snapshot" {
        let canonical = requested.resolvingSymlinksInPath()
        return try coordinate(canonical, writing: false) { url in
            let data = try bytes(url)
            try data.write(to: other, options: .atomic)
            try manager.setAttributes([.posixPermissions: 0o600], ofItemAtPath: other.path)
            return try metadata(url, data)
        }
    }
    if operation == "replace" {
        guard arguments.count == 5 else { throw fail("INVALID_ARGUMENTS", "Revisão ausente.") }
        let data = try bytes(other)
        guard requested.resolvingSymlinksInPath().path == requested.path,
              manager.fileExists(atPath: requested.path) else {
            throw fail("CONFLICT", "O original foi removido, movido ou substituído. A recuperação foi preservada.")
        }
        let replacementDirectory = try manager.url(for: .itemReplacementDirectory, in: .userDomainMask, appropriateFor: requested, create: true)
        try manager.setAttributes([.posixPermissions: 0o700], ofItemAtPath: replacementDirectory.path)
        let temporary = replacementDirectory.appendingPathComponent("document.tmp")
        defer { try? manager.removeItem(at: replacementDirectory) }
        guard manager.createFile(atPath: temporary.path, contents: nil, attributes: [.posixPermissions: 0o600]) else {
            throw fail("WRITE_FAILED", "Não foi possível preparar a gravação do original.")
        }
        let handle = try FileHandle(forWritingTo: temporary)
        try handle.write(contentsOf: data)
        try handle.synchronize()
        try handle.close()
        return try coordinate(requested, writing: true) { url in
            guard url.resolvingSymlinksInPath().path == requested.path,
                  manager.fileExists(atPath: url.path) else {
                throw fail("CONFLICT", "O destino original mudou. A recuperação foi preservada.")
            }
            let current = try metadata(url, bytes(url))
            guard current["hash"] as? String == arguments[3], current["identity"] as? String == arguments[4] else {
                throw fail("CONFLICT", "O arquivo mudou fora do ONLYOFFICE. O original não foi sobrescrito.")
            }
            guard manager.isWritableFile(atPath: url.path) else {
                throw fail("WRITE_FAILED", "O arquivo original está protegido contra gravação.")
            }
            _ = try manager.replaceItemAt(url, withItemAt: temporary)
            return try metadata(url, data)
        }
    }
    if operation == "copy" {
        let data = try bytes(other)
        return try coordinate(requested, writing: true) { url in
            guard !manager.fileExists(atPath: url.path) else {
                throw fail("EXISTS", "Já existe um arquivo nesse caminho. Escolha outro nome.")
            }
            try data.write(to: url, options: .withoutOverwriting)
            return try metadata(url, data)
        }
    }
    throw fail("INVALID_ARGUMENTS", "Operação desconhecida.")
}

do {
    let result = try run(Array(CommandLine.arguments.dropFirst()))
    print(String(data: try JSONSerialization.data(withJSONObject: result, options: .sortedKeys), encoding: .utf8)!)
} catch {
    let failure = error as? FileFailure
    let result = ["error": failure?.code ?? "FILE_ERROR", "message": failure?.message ?? error.localizedDescription]
    print(String(data: try JSONSerialization.data(withJSONObject: result), encoding: .utf8)!)
    exit(2)
}
