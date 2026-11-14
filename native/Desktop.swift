import AppKit
import WebKit

@MainActor
final class Desktop: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate, WKScriptMessageHandler, WKScriptMessageHandlerWithReply {
    private final class EditorWindow {
        let window: NSWindow
        let web: WKWebView
        var document: UUID?
        var documents: Set<UUID> = []
        var detached = false
        weak var group: EditorWindow?
        var dragRegion: CGRect = .zero
        var loadingBridge: CheckedContinuation<Void, Error>?
        var ready = false
        var hasLoadedBridge = false
        var contentTerminated = false
        var scriptReplies: [UUID: CheckedContinuation<Any?, Error>] = [:]
        var closing = false

        init(window: NSWindow, web: WKWebView) {
            self.window = window
            self.web = web
        }
    }

    private var editors: [EditorWindow] = []
    private var transfers: Set<UUID> = []
    private var windowDragMonitor: Any?
    private var statusItem: NSStatusItem!
    private var service: Process?
    private var pendingFiles: [[String]] = []
    private var openingFiles: Task<Void, Never>?
    private weak var fileOpeningWindow: EditorWindow?
    private var starting = false
    private var servicesReady = false
    private var quitting = false
    private var allowTermination = false
    private var preserveServicesAfterInterruptedClose = false
    private var loading: NSView!
    private var loadingLabel: NSTextField!
    private var popups: [NSWindow] = []
    private var downloads: [ObjectIdentifier: (temporary: URL, destination: URL)] = [:]
    private var activeDownloads: [ObjectIdentifier: WKDownload] = [:]
    private var failedDownloads: Set<ObjectIdentifier> = []
    private let appName = Bundle.main.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String ?? "OnlyOffice"
    private let root: String = {
        let bundled = Bundle.main.resourceURL?.appendingPathComponent("app").path ?? ""
        return FileManager.default.fileExists(atPath: bundled + "/packaging-layout.json") ? bundled : (Bundle.main.object(forInfoDictionaryKey: "ONLYOFFICERoot") as? String ?? "")
    }()
    private let node: String = {
        let candidates = ["/opt/homebrew/bin/node", "/usr/local/bin/node", Bundle.main.object(forInfoDictionaryKey: "ONLYOFFICENode") as? String ?? ""]
        return candidates.first(where: { FileManager.default.isExecutableFile(atPath: $0) }) ?? ""
    }()
    private let flavor = ProcessInfo.processInfo.environment["ONLYOFFICE_FLAVOR"] ?? (Bundle.main.object(forInfoDictionaryKey: "ONLYOFFICEFlavor") as? String)
    private lazy var origin: URL = {
        if flavor == "test" { return URL(string: "http://localhost:4351/")! }
        return URL(string: Bundle.main.object(forInfoDictionaryKey: "ONLYOFFICEOrigin") as? String ?? "")!
    }()
    private lazy var engineOrigin: URL = {
        if flavor == "test" { return URL(string: "http://localhost:8102/")! }
        return URL(string: Bundle.main.object(forInfoDictionaryKey: "ONLYOFFICEEngineOrigin") as? String ?? "")!
    }()

    // The WebKit wrapper owns the Command chords. The Docs 10.0.0-169 UI owns their actions.
    private static func documentShortcuts(engineOrigin: URL) -> String {
        #"""
    (() => {
        if (location.origin !== new URL("\#(engineOrigin.absoluteString)").origin ||
            !location.pathname.endsWith('/web-apps/apps/documenteditor/main/index.html')) return;

        addEventListener('keydown', event => {
            if (!event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.isComposing) return;
            const key = event.key.toLowerCase();
            if (!['f', 'g', '8', 't', 'h'].includes(key) ||
                !window.DE?.getController('Main')?._isDocReady ||
                Common.Utils.ModalWindow.isVisible()) return;

            event.preventDefault();
            event.stopImmediatePropagation();
            if (event.repeat) return;

            if (key === 'g') {
                document.querySelector('.local-grid-toggle input')?.click();
            } else if (key === '8' || key === 't') {
                const toolbar = DE.getController('Toolbar');
                const menu = toolbar.toolbar?.mnuNonPrinting;
                if (!menu) return;
                const item = menu.items[key === '8' ? 0 : 1];
                const show = key === '8' ? toolbar.api.get_ShowParaMarks() : toolbar.api.get_ShowTableEmptyLine();
                item.setChecked(!show, true);
                toolbar.onMenuNonPrintingToggle(menu, item, !show);
            } else {
                const left = DE.getController('LeftMenu');
                if (key === 'f') {
                    left.onShortcut('replace', event);
                } else if (!left.leftMenu.btnNavigation.isDisabled()) {
                    left.onShowHideNavigation(!left.leftMenu.btnNavigation.isActive());
                }
            }
        }, true);
    })();
    """#
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        buildMenus()
        windowDragMonitor = NSEvent.addLocalMonitorForEvents(matching: .leftMouseDown) { [weak self] event in
            let handled = MainActor.assumeIsolated { self?.dragWindow(event) ?? false }
            return handled ? nil : event
        }
        showWindow(nil)
    }

    private func makeWindow() -> EditorWindow {
        let configuration = WKWebViewConfiguration()
        let source = Self.documentShortcuts(engineOrigin: engineOrigin)
        configuration.userContentController.addUserScript(WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: false))
        configuration.userContentController.add(self, name: "desktopReady")
        configuration.userContentController.add(self, name: "desktopWorkspace")
        configuration.userContentController.add(self, name: "desktopChrome")
        configuration.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "desktopOpen")
        configuration.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "desktopTransfer")
        configuration.websiteDataStore = .default()
        let web = WKWebView(frame: .zero, configuration: configuration)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = false
        let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 860),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
        window.title = appName
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.minSize = NSSize(width: 800, height: 580)
        window.tabbingMode = .disallowed
        window.isReleasedWhenClosed = false
        window.delegate = self
        let host = NSView(frame: NSRect(x: 0, y: 0, width: 1280, height: 860))
        web.frame = host.bounds
        web.autoresizingMask = [.width, .height]
        host.addSubview(web)
        window.contentView = host
        if let other = currentEditor {
            let frame = other.window.frame
            window.setFrame(frame, display: false)
            window.cascadeTopLeft(from: NSPoint(x: frame.minX + 22, y: frame.maxY - 22))
        } else {
            window.center()
            window.setFrameAutosaveName("ONLYOFFICELocalWindow")
        }
        let editor = EditorWindow(window: window, web: web)
        editors.append(editor)
        return editor
    }

    private func dragWindow(_ event: NSEvent) -> Bool {
        guard let editor = editors.first(where: { $0.window === event.window }), !editor.closing,
              !editor.window.styleMask.contains(.fullScreen) else { return false }
        let point = editor.web.convert(event.locationInWindow, from: nil)
        let y = editor.web.isFlipped ? point.y : editor.web.bounds.height - point.y
        guard editor.dragRegion.contains(CGPoint(x: point.x, y: y)) else { return false }
        if event.clickCount == 2 {
            switch UserDefaults.standard.string(forKey: "AppleActionOnDoubleClick") {
            case "Minimize": editor.window.miniaturize(nil)
            case "None": break
            default: editor.window.performZoom(nil)
            }
        } else { editor.window.performDrag(with: event) }
        return true
    }

    private func buildMenus() {
        let main = NSMenu()
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "Ocultar " + appName, action: #selector(NSApplication.hide(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Encerrar completamente", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let appItem = NSMenuItem(); appItem.submenu = appMenu; main.addItem(appItem)
        let edit = NSMenu(title: "Editar")
        for (title, selector, key) in [("Desfazer", "undo:", "z"), ("Refazer", "redo:", "Z"),
                                       ("Recortar", "cut:", "x"), ("Copiar", "copy:", "c"),
                                       ("Colar", "paste:", "v"), ("Selecionar tudo", "selectAll:", "a")] {
            edit.addItem(withTitle: title, action: Selector(selector), keyEquivalent: key)
        }
        let editItem = NSMenuItem(); editItem.submenu = edit; main.addItem(editItem)
        let file = NSMenu(title: "Arquivo")
        let newWindow = file.addItem(withTitle: "Nova janela", action: #selector(showHome(_:)), keyEquivalent: "n")
        newWindow.target = self
        let openFile = file.addItem(withTitle: "Abrir…", action: #selector(chooseDocument(_:)), keyEquivalent: "o")
        openFile.target = self
        let fileItem = NSMenuItem(); fileItem.submenu = file; main.insertItem(fileItem, at: 1)
        let windows = NSMenu(title: "Janela")
        let closeTab = windows.addItem(withTitle: "Fechar aba", action: #selector(closeDocumentTab(_:)), keyEquivalent: "w")
        closeTab.target = self
        let closeWindow = windows.addItem(withTitle: "Fechar janela", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "W")
        closeWindow.keyEquivalentModifierMask = [.command, .shift]
        let tabsItem = NSMenuItem(title: "Selecionar aba", action: nil, keyEquivalent: "")
        let tabsMenu = NSMenu(title: tabsItem.title)
        for position in 1...9 {
            let tab = tabsMenu.addItem(withTitle: "Aba \(position)", action: #selector(selectDocumentTab(_:)), keyEquivalent: String(position))
            tab.target = self
            tab.tag = position
            if position == 8 { tab.keyEquivalentModifierMask = [.command, .option] }
        }
        tabsItem.submenu = tabsMenu
        windows.addItem(tabsItem)
        let reopen = windows.addItem(withTitle: "Abrir " + appName, action: #selector(showWindow(_:)), keyEquivalent: "0")
        reopen.target = self
        let recover = windows.addItem(withTitle: "Recuperar download…", action: #selector(recoverDownload(_:)), keyEquivalent: "")
        recover.target = self
        windows.addItem(withTitle: "Minimizar", action: #selector(NSWindow.miniaturize(_:)), keyEquivalent: "m")
        let windowItem = NSMenuItem(); windowItem.submenu = windows; main.addItem(windowItem)
        NSApp.mainMenu = main
        NSApp.windowsMenu = windows
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        statusItem.button?.image = NSImage(systemSymbolName: "doc.text", accessibilityDescription: appName)
        statusItem.button?.toolTip = appName
        let menu = NSMenu()
        let open = menu.addItem(withTitle: "Abrir " + appName, action: #selector(showWindow(_:)), keyEquivalent: "")
        open.target = self
        menu.addItem(.separator())
        menu.addItem(withTitle: "Encerrar completamente", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "")
        statusItem.menu = menu
    }

    private func makeLoadingView(in editor: EditorWindow) {
        loading = NSView(frame: editor.web.bounds)
        loading.autoresizingMask = [.width, .height]
        loading.wantsLayer = true
        loading.layer?.backgroundColor = NSColor.windowBackgroundColor.cgColor
        let spinner = NSProgressIndicator()
        spinner.style = .spinning
        spinner.startAnimation(nil)
        loadingLabel = NSTextField(labelWithString: "Iniciando ONLYOFFICE…")
        let stack = NSStackView(views: [spinner, loadingLabel])
        stack.orientation = .vertical
        stack.spacing = 16
        stack.translatesAutoresizingMaskIntoConstraints = false
        loading.addSubview(stack)
        NSLayoutConstraint.activate([stack.centerXAnchor.constraint(equalTo: loading.centerXAnchor),
                                     stack.centerYAnchor.constraint(equalTo: loading.centerYAnchor)])
    }

    private var currentEditor: EditorWindow? {
        editors.first { $0.window === NSApp.keyWindow }
            ?? NSApp.orderedWindows.lazy.compactMap { window in self.editors.first { $0.window === window } }.first
            ?? editors.last
    }

    @objc private func closeDocumentTab(_ sender: Any?) {
        guard let editor = currentEditor, !editor.closing else { return }
        if editor.document == nil { editor.window.performClose(sender); return }
        Task {
            do { _ = try await script("await window.onlyofficeDesktop.closeTab();", in: editor) }
            catch { alert("Não foi possível fechar a aba", javaScriptMessage(error)) }
        }
    }

    @objc private func selectDocumentTab(_ sender: NSMenuItem) {
        guard !quitting, let editor = currentEditor, editor.ready, !editor.closing,
              sender.tag > 0, sender.tag <= editor.documents.count else { return }
        editor.web.evaluateJavaScript("window.onlyofficeDesktop.selectTabAtPosition(\(sender.tag));")
    }

    private func activate(_ editor: EditorWindow) {
        editor.window.deminiaturize(nil)
        editor.window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc private func showWindow(_ sender: Any?) {
        guard !quitting else { return }
        let editor = currentEditor ?? makeWindow()
        activate(editor)
        if !servicesReady { startServices(in: editor) }
        else if editor.web.url == nil && !editor.web.isLoading { editor.web.load(URLRequest(url: origin)) }
    }

    @objc private func showHome(_ sender: Any?) {
        guard !quitting else { return }
        guard servicesReady else { showWindow(nil); return }
        let home = makeWindow()
        home.web.load(URLRequest(url: origin))
        activate(home)
    }

    @objc private func chooseDocument(_ sender: Any?) {
        showWindow(nil)
        guard !quitting, let editor = currentEditor, editor.ready, !editor.closing else { return }
        Task {
            do { _ = try await script("await window.onlyofficeDesktop.chooseDocument();", in: editor) }
            catch { alert("Não foi possível abrir o arquivo", javaScriptMessage(error)) }
        }
    }

    func windowShouldClose(_ sender: NSWindow) -> Bool {
        guard !quitting else { return false }
        guard let editor = editors.first(where: { $0.window === sender }) else {
            return !hasDownload(in: sender.contentView as? WKWebView)
        }
        guard !editor.closing else { return false }
        if hasDownload(in: editor.web) {
            alert("Há um download em andamento", "Conclua ou cancele o download antes de fechar a janela.")
            return false
        }
        if !servicesReady || !editor.hasLoadedBridge { return true }
        lock(editor, true)
        Task {
            do {
                let state = try await closeState(in: editor)
                if state == .pending && !confirmSave(allWindows: false) { lock(editor, false); return }
                let saved = state.permitsSave ? try await saveBeforeClosing(editor) : false
                guard !hasDownload(in: editor.web) else {
                    lock(editor, false)
                    alert("Há um download em andamento", "Conclua ou cancele o download antes de fechar a janela.")
                    return
                }
                let interrupted = !saved || editor.contentTerminated
                let needsConfirmation = interrupted && (!editor.documents.isEmpty || state == .busy)
                if needsConfirmation && !confirmInterruptedClose(allWindows: false, busy: state == .busy) {
                    lock(editor, false)
                    return
                }
                if needsConfirmation { preserveServicesAfterInterruptedClose = true }
                sender.close()
            } catch {
                lock(editor, false)
                alert("Não foi possível fechar a janela", javaScriptMessage(error))
            }
        }
        return false
    }

    func windowWillClose(_ notification: Notification) {
        guard let window = notification.object as? NSWindow else { return }
        if let index = editors.firstIndex(where: { $0.window === window }) {
            let editor = editors.remove(at: index)
            resolveBridge(in: editor, error: WindowError("A janela de destino foi fechada."))
            if fileOpeningWindow === editor { openingFiles?.cancel() }
            for name in ["desktopReady", "desktopWorkspace", "desktopChrome"] {
                editor.web.configuration.userContentController.removeScriptMessageHandler(forName: name)
            }
            for name in ["desktopOpen", "desktopTransfer"] {
                editor.web.configuration.userContentController.removeScriptMessageHandler(forName: name, contentWorld: .page)
            }
            editor.web.stopLoading()
            window.contentView = nil
        }
        popups.removeAll { $0 === window }
        if !pendingFiles.isEmpty && !quitting {
            showWindow(nil)
            openPendingFiles()
        }
    }

    func applicationWillTerminate(_ notification: Notification) {
        if let windowDragMonitor { NSEvent.removeMonitor(windowDragMonitor) }
    }

    func windowDidEnterFullScreen(_ notification: Notification) { updateWindowChrome(notification) }
    func windowDidExitFullScreen(_ notification: Notification) { updateWindowChrome(notification) }

    private func updateWindowChrome(_ notification: Notification) {
        guard let window = notification.object as? NSWindow,
              let editor = editors.first(where: { $0.window === window }) else { return }
        updateWindowChrome(in: editor)
    }

    private func updateWindowChrome(in editor: EditorWindow) {
        let window = editor.window
        let fullScreen = window.styleMask.contains(.fullScreen)
        let right = window.standardWindowButton(.zoomButton).map { $0.convert($0.bounds, to: nil).maxX } ?? 77
        let inset = fullScreen ? 8 : max(85, Int(right.rounded(.up)) + 10)
        editor.web.evaluateJavaScript("document.body.style.setProperty('--window-controls', '\(inset)px');")
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { false }
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        showWindow(nil)
        return true
    }

    func application(_ sender: NSApplication, openFiles filenames: [String]) {
        guard !filenames.isEmpty, !quitting else {
            sender.reply(toOpenOrPrint: .failure)
            return
        }
        pendingFiles.append(filenames)
        if statusItem != nil { showWindow(nil) }
        openPendingFiles()
    }

    private func openPendingFiles() {
        guard servicesReady, openingFiles == nil, !quitting, !pendingFiles.isEmpty,
              !editors.contains(where: \.closing),
              let source = (currentEditor?.ready == true ? currentEditor : editors.first(where: \.ready)) else { return }
        let paths = pendingFiles.removeFirst()
        fileOpeningWindow = source
        openingFiles = Task {
            defer {
                openingFiles = nil
                fileOpeningWindow = nil
                openPendingFiles()
            }
            var opened: [[String: Any]] = []
            var errors: [String] = []
            for path in paths {
                do {
                    try Task.checkCancellation()
                    let value = try await script("return await window.onlyofficeDesktop.openDocument(path);", in: source,
                                                 arguments: ["path": path], timeout: .seconds(125))
                    if let result = value as? [String: Any] { opened.append(result) }
                    else { errors.append("O serviço não retornou um documento válido.") }
                } catch is CancellationError {
                    break
                } catch {
                    errors.append(URL(fileURLWithPath: path).lastPathComponent + "\n" + javaScriptMessage(error))
                }
            }
            guard !Task.isCancelled, !quitting else {
                NSApp.reply(toOpenOrPrint: .failure)
                return
            }
            for result in opened {
                do { try await showDocument(result, from: source) }
                catch { errors.append(error.localizedDescription) }
            }
            NSApp.reply(toOpenOrPrint: errors.isEmpty ? .success : .failure)
            if !errors.isEmpty { alert("Não foi possível abrir todos os arquivos", errors.joined(separator: "\n\n")) }
        }
    }

    private func showDocument(_ opened: [String: Any], from source: EditorWindow, destination: String? = nil) async throws {
        guard let address = opened["url"] as? String, let url = URL(string: address),
              let document = documentID(url), let title = opened["title"] as? String else {
            throw WindowError("O serviço não retornou um endereço local válido.")
        }
        if destination == nil, transfers.contains(document) { throw WindowError("Aguarde a transferência deste documento.") }
        let args = ["url": address, "title": title]
        let existing = editors.first(where: { $0.documents.contains(document) && (destination == nil || $0 !== source) })
        let originalGroup = source.group.flatMap { group in
            editors.contains(where: { $0 === group }) && group.ready && !group.closing ? group : nil
        }
        let target = existing ?? (destination == "group" ? originalGroup ?? editors.first(where: { !$0.detached && $0 !== source && $0.ready && !$0.closing })
            : (destination == nil ? source : nil))
        if let target {
            guard target.ready && !target.closing else { throw WindowError("A janela do documento ainda está ocupada.") }
            let method = destination == nil || existing != nil ? "present" : "acceptTransfer"
            _ = try await script("await window.onlyofficeDesktop.\(method)(opened);", in: target,
                                 arguments: ["opened": args], timeout: .seconds(45))
            target.documents.insert(document)
            activate(target)
            return
        }
        let editor = makeWindow()
        editor.detached = destination == "window"
        if editor.detached { editor.group = source.detached ? source.group : source }
        do {
            try await loadBridge(in: editor)
            _ = try await script("await window.onlyofficeDesktop.acceptTransfer(opened);", in: editor,
                                 arguments: ["opened": args], timeout: .seconds(45))
            editor.documents.insert(document)
            activate(editor)
        } catch {
            if editor.documents.isEmpty { editor.window.close() }
            throw error
        }
    }

    private func loadBridge(in editor: EditorWindow) async throws {
        let timeout = Task { @MainActor in
            do { try await Task.sleep(for: .seconds(10)) }
            catch { return }
            resolveBridge(in: editor, error: WindowError("A janela de destino não respondeu."))
        }
        defer { timeout.cancel() }
        try await withCheckedThrowingContinuation { continuation in
            editor.loadingBridge = continuation
            editor.web.load(URLRequest(url: origin))
            activate(editor)
        }
    }

    private func resolveBridge(in editor: EditorWindow, error: Error? = nil) {
        guard let continuation = editor.loadingBridge else { return }
        editor.loadingBridge = nil
        if let error { continuation.resume(throwing: error) }
        else { continuation.resume() }
    }

    private func startServices(in editor: EditorWindow) {
        guard !starting else { return }
        starting = true
        loading?.removeFromSuperview()
        makeLoadingView(in: editor)
        editor.window.contentView?.addSubview(loading)
        runService("start") { [weak self] error in
            guard let self else { return }
            self.starting = false
            if let error {
                self.loadingLabel.stringValue = "O serviço não iniciou. Use Abrir ONLYOFFICE para tentar novamente."
                self.alert("Não foi possível iniciar o ONLYOFFICE", error)
                for _ in self.pendingFiles { NSApp.reply(toOpenOrPrint: .failure) }
                self.pendingFiles.removeAll()
            } else {
                self.servicesReady = true
                self.currentEditor?.web.load(URLRequest(url: self.origin))
            }
        }
    }

    private func runService(_ operation: String, completion: @escaping (String?) -> Void) {
        let task = Process()
        guard !node.isEmpty else { completion("Instale Node 26.7 (série 26) e Docker/Colima para abrir o OnlyOffice."); return }
        task.executableURL = URL(fileURLWithPath: node)
        task.arguments = [root + "/scripts/desktop-service.mjs", operation]
        task.currentDirectoryURL = URL(fileURLWithPath: root)
        var environment = ProcessInfo.processInfo.environment
        environment["PATH"] = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
        if let flavor = flavor {
            environment["ONLYOFFICE_FLAVOR"] = flavor
            let name = flavor == "test" ? "OnlyOffice Test" : "OnlyOffice"
            let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
            environment["ONLYOFFICE_DATA"] = flavor == "test" ? (environment["ONLYOFFICE_DATA"] ?? support.appendingPathComponent(name).path) : support.appendingPathComponent(name).path
            environment["ONLYOFFICE_CACHE"] = flavor == "test" ? (environment["ONLYOFFICE_CACHE"] ?? caches.appendingPathComponent(name).path) : caches.appendingPathComponent(name).path
        }
        task.environment = environment
        let logURL = FileManager.default.temporaryDirectory.appendingPathComponent("onlyoffice-desktop-" + UUID().uuidString)
        FileManager.default.createFile(atPath: logURL.path, contents: nil, attributes: [.posixPermissions: 0o600])
        guard let output = try? FileHandle(forWritingTo: logURL) else { completion("Não foi possível criar o registro de inicialização."); return }
        task.standardOutput = FileHandle.nullDevice
        task.standardError = output
        task.terminationHandler = { process in
            try? output.close()
            let reader = try? FileHandle(forReadingFrom: logURL)
            let data = (try? reader?.read(upToCount: 65536)) ?? Data()
            try? reader?.close()
            try? FileManager.default.removeItem(at: logURL)
            DispatchQueue.main.async {
                let message = String(data: data, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
                self.service = nil
                completion(process.terminationStatus == 0 ? nil : (message.isEmpty ? "Confira os serviços locais e tente novamente." : message))
            }
        }
        do { service = task; try task.run() }
        catch {
            service = nil
            try? output.close()
            try? FileManager.default.removeItem(at: logURL)
            completion(error.localizedDescription)
        }
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        if allowTermination { return .terminateNow }
        if quitting { return .terminateCancel }
        if editors.contains(where: \.closing) || !transfers.isEmpty {
            alert("Há uma janela sendo fechada", "Aguarde a janela terminar de fechar antes de encerrar.")
            return .terminateCancel
        }
        if downloadsInProgress {
            alert("Há um download em andamento", "Conclua ou cancele o download antes de encerrar.")
            return .terminateCancel
        }
        guard servicesReady else { return .terminateNow }
        quitting = true
        let interruptedOpening = openingFiles != nil
        openingFiles?.cancel()
        let windows = editors
        for editor in windows { lock(editor, true) }
        Task { await prepareQuit(windows, interruptedOpening: interruptedOpening) }
        return .terminateLater
    }

    private func lock(_ editor: EditorWindow, _ locked: Bool) {
        editor.closing = locked
        editor.window.ignoresMouseEvents = locked
        if locked { editor.window.makeFirstResponder(nil) }
        else {
            if editor.window.isKeyWindow { editor.window.makeFirstResponder(editor.web) }
            openPendingFiles()
        }
    }

    private func hasDownload(in web: WKWebView?) -> Bool {
        guard let web else { return false }
        return activeDownloads.contains { !failedDownloads.contains($0.key) && $0.value.webView === web }
    }

    private var downloadsInProgress: Bool {
        activeDownloads.keys.contains { !failedDownloads.contains($0) }
    }

    private func script(_ source: String, in editor: EditorWindow, arguments: [String: Any] = [:],
                        timeout: Duration? = nil) async throws -> Any? {
        guard !editor.contentTerminated else { throw WindowError("O processo da interface foi interrompido.") }
        let id = UUID()
        let watchdog = timeout.map { timeout in
            Task { @MainActor [weak editor] in
                do { try await Task.sleep(for: timeout) }
                catch { return }
                editor?.scriptReplies.removeValue(forKey: id)?.resume(throwing: WebKitReplyTimeout())
            }
        }
        defer { watchdog?.cancel() }
        return try await withTaskCancellationHandler {
            try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Any?, Error>) in
                guard !Task.isCancelled else { continuation.resume(throwing: CancellationError()); return }
                editor.scriptReplies[id] = continuation
                editor.web.callAsyncJavaScript(source, arguments: arguments, in: nil, in: .page, completionHandler: { [weak editor] result in
                    editor?.scriptReplies.removeValue(forKey: id)?.resume(with: result.map { $0 as Any? })
                })
            }
        } onCancel: {
            Task { @MainActor [weak editor] in
                editor?.scriptReplies.removeValue(forKey: id)?.resume(throwing: CancellationError())
            }
        }
    }

    private enum CloseState {
        case clean, pending, unavailable, busy

        var permitsSave: Bool { self == .clean || self == .pending }
    }
    private struct WebKitReplyTimeout: LocalizedError {
        var errorDescription: String? { "A interface do editor não respondeu." }
    }

    private func closeState(in editor: EditorWindow) async throws -> CloseState {
        if editor.contentTerminated { return .unavailable }
        let value: Any?
        do {
            value = try await script("return window.onlyofficeDesktop.getCloseState();", in: editor, timeout: .seconds(3))
        } catch where editor.contentTerminated || error is WebKitReplyTimeout {
            return .unavailable
        }
        guard let state = value as? [String: Bool], let pending = state["pending"],
              let ready = state["ready"], let busy = state["busy"] else {
            throw WindowError("Não foi possível consultar o estado do documento.")
        }
        if busy { return .busy }
        guard ready else { throw WindowError("Aguarde o documento terminar de abrir.") }
        return pending ? .pending : .clean
    }

    private func saveBeforeClosing(_ editor: EditorWindow) async throws -> Bool {
        if editor.contentTerminated { return false }
        do {
            // Allow the editor's save loop (60 s) and its last bridge request (20 s) to finish.
            _ = try await script("await window.onlyofficeDesktop.prepareToQuit();", in: editor, timeout: .seconds(85))
            return true
        } catch where editor.contentTerminated || error is WebKitReplyTimeout {
            return false
        }
    }

    private struct WindowError: LocalizedError {
        let errorDescription: String?
        init(_ message: String) { errorDescription = message }
    }

    private func confirmSave(allWindows: Bool) -> Bool {
        let confirmation = NSAlert()
        confirmation.messageText = allWindows ? "Salvar alterações antes de encerrar?" : "Salvar alterações antes de fechar a janela?"
        confirmation.informativeText = "Há alterações que ainda não foram salvas nos arquivos originais."
        confirmation.addButton(withTitle: allWindows ? "Salvar e encerrar" : "Salvar e fechar")
        confirmation.addButton(withTitle: "Cancelar").keyEquivalent = "\u{1b}"
        return confirmation.runModal() == .alertFirstButtonReturn
    }

    private func confirmInterruptedClose(allWindows: Bool, busy: Bool = false) -> Bool {
        let confirmation = NSAlert()
        if busy {
            confirmation.messageText = "Há uma operação do editor em andamento"
        } else {
            confirmation.messageText = allWindows ? "Encerrar sem resposta do editor?" : "Fechar a janela sem resposta do editor?"
        }
        confirmation.informativeText = "Se você fechar agora, alterações que ainda não chegaram ao salvamento podem ser perdidas. O arquivo original e as cópias de recuperação existentes serão preservados."
        let close = confirmation.addButton(withTitle: allWindows ? "Encerrar mesmo assim" : "Fechar mesmo assim")
        close.keyEquivalent = ""
        let cancel = confirmation.addButton(withTitle: "Cancelar")
        cancel.keyEquivalent = "\u{1b}"
        confirmation.window.defaultButtonCell = cancel.cell as? NSButtonCell
        return confirmation.runModal() == .alertFirstButtonReturn
    }

    private func prepareQuit(_ windows: [EditorWindow], interruptedOpening: Bool) async {
        do {
            var pending = false
            var busy = false
            var unavailable: Set<ObjectIdentifier> = []
            for editor in windows where editor.hasLoadedBridge {
                switch try await closeState(in: editor) {
                case .clean: break
                case .pending: pending = true
                case .unavailable: unavailable.insert(ObjectIdentifier(editor))
                case .busy:
                    busy = true
                    unavailable.insert(ObjectIdentifier(editor))
                }
            }
            if pending && !confirmSave(allWindows: true) { cancelQuit(); return }
            for editor in windows where editor.hasLoadedBridge && !unavailable.contains(ObjectIdentifier(editor)) {
                if try await !saveBeforeClosing(editor) { unavailable.insert(ObjectIdentifier(editor)) }
            }
            guard !downloadsInProgress else {
                cancelQuit("Conclua ou cancele o download antes de encerrar.")
                return
            }
            if busy || windows.contains(where: { !$0.documents.isEmpty && ($0.contentTerminated || unavailable.contains(ObjectIdentifier($0))) }) {
                guard confirmInterruptedClose(allWindows: true, busy: busy) else { cancelQuit(); return }
                preserveServicesAfterInterruptedClose = true
            }
            for _ in pendingFiles { NSApp.reply(toOpenOrPrint: .failure) }
            pendingFiles.removeAll()
            for editor in windows { editor.window.close() }
            if preserveServicesAfterInterruptedClose || interruptedOpening { finishQuit() }
            else { stopServices() }
        } catch {
            cancelQuit(javaScriptMessage(error))
        }
    }

    private func stopServices() {
        runService("stop") { [weak self] error in
            guard let self else { return }
            if let error {
                // The document was preserved and unloaded. Other editors may still need
                // the services, or the services may already be stopped. Neither keeps
                // this application open or authorizes starting services again.
                NSLog("ONLYOFFICE: aplicativo encerrado; parada dos serviços não confirmada: %@", error)
            }
            self.finishQuit()
        }
    }

    private func finishQuit() {
        allowTermination = true
        NSApp.reply(toApplicationShouldTerminate: true)
    }

    private func cancelQuit(_ message: String? = nil) {
        quitting = false
        for editor in editors { lock(editor, false) }
        NSApp.reply(toApplicationShouldTerminate: false)
        if let message { alert("Não foi possível encerrar o ONLYOFFICE", message) }
    }

    private func javaScriptMessage(_ error: Error) -> String {
        let message = (error as NSError).userInfo["WKJavaScriptExceptionMessage"] as? String ?? error.localizedDescription
        return message.hasPrefix("Error: ") ? String(message.dropFirst(7)) : message
    }

    private func alert(_ title: String, _ message: String) {
        NSApp.activate(ignoringOtherApps: true)
        let alert = NSAlert()
        alert.messageText = title
        alert.informativeText = message
        alert.addButton(withTitle: "OK")
        alert.runModal()
    }

    private static func matchesOrigin(_ url: URL, _ expected: URL) -> Bool {
        let defaultPort: Int? = url.scheme == "http" ? 80 : nil
        return expected.scheme == url.scheme && expected.host == url.host &&
            (expected.port ?? defaultPort) == (url.port ?? defaultPort)
    }

    private func isLocal(_ url: URL) -> Bool {
        Self.matchesOrigin(url, origin) || Self.matchesOrigin(url, engineOrigin)
    }

    private func documentID(_ url: URL) -> UUID? {
        guard Self.matchesOrigin(url, origin), url.path == "/", url.user == nil, url.password == nil, url.fragment == nil,
              let query = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems, query.count == 1,
              query[0].name == "document", let value = query[0].value else { return nil }
        return UUID(uuidString: value)
    }

    private static func isMarketplaceCatalog(_ url: URL) -> Bool {
        url.scheme == "https" && url.host == "onlyoffice.github.io" && (url.port ?? 443) == 443 &&
            url.user == nil && url.password == nil && url.fragment == nil &&
            url.path(percentEncoded: true) == "/store/index.html"
    }

    static func allowsMarketplaceNavigation(
        from source: URL, to destination: URL, engineOrigin: URL,
        sourceIsMain: Bool, targetIsMain: Bool?, download: Bool
    ) -> Bool {
        guard !sourceIsMain, targetIsMain == false, !download, matchesOrigin(source, engineOrigin),
              source.user == nil, source.password == nil, isMarketplaceCatalog(destination) else { return false }
        let managerPath = "/sdkjs-plugins/marketplace/index.html"
        let sourcePath = source.path(percentEncoded: true)
        if sourcePath == managerPath { return true }
        // The engine also serves the manager under a single versioned asset directory.
        guard sourcePath.hasSuffix(managerPath) else { return false }
        let prefix = sourcePath.dropLast(managerPath.count)
        return prefix.range(of: #"^/[0-9]+\.[0-9]+\.[0-9]+-[A-Za-z0-9_-]+$"#, options: .regularExpression) != nil
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        let isPopup = popups.contains { $0.contentView === webView }
        if url.absoluteString == "about:blank" || isLocal(url) ||
            ((isPopup || action.targetFrame?.isMainFrame == false) && ["blob", "data"].contains(url.scheme ?? "")) {
            decisionHandler(action.shouldPerformDownload ? .download : .allow)
        } else if !isPopup, let source = action.sourceFrame.request.url,
                  Self.allowsMarketplaceNavigation(from: source, to: url, engineOrigin: engineOrigin,
                                                   sourceIsMain: action.sourceFrame.isMainFrame,
                                                   targetIsMain: action.targetFrame?.isMainFrame, download: action.shouldPerformDownload) {
            decisionHandler(.allow)
        } else { decisionHandler(.cancel) }
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        let disposition = (response.response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Disposition") ?? ""
        let download = !response.canShowMIMEType || disposition.lowercased().contains("attachment")
        if let url = response.response.url, ["http", "https"].contains(url.scheme ?? ""), !isLocal(url) {
            // Check the final URL after redirects and keep external responses out of the download flow.
            decisionHandler(!response.isForMainFrame && !download && Self.isMarketplaceCatalog(url) ? .allow : .cancel)
        } else {
            decisionHandler(download ? .download : .allow)
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if let url = webView.url, Self.matchesOrigin(url, origin), loading?.window === webView.window {
            loading?.removeFromSuperview()
        }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard !quitting, message.frameInfo.isMainFrame, let url = message.frameInfo.request.url,
              Self.matchesOrigin(url, origin), url.path == "/",
              let source = editors.first(where: { $0.web === message.webView }) else { return }
        if message.name == "desktopReady" {
            source.hasLoadedBridge = true
            source.ready = true
            source.web.evaluateJavaScript("window.onlyofficeDesktop.setDetached(\(source.detached));")
            updateWindowChrome(in: source)
            resolveBridge(in: source)
            openPendingFiles()
        } else if message.name == "desktopWorkspace", let state = message.body as? [String: Any],
                  let documents = state["documents"] as? [String] {
            let wasPopulated = !source.documents.isEmpty
            source.documents = Set(documents.compactMap { UUID(uuidString: $0) })
            source.document = (state["active"] as? String).flatMap { UUID(uuidString: $0) }
            source.window.title = (state["title"] as? String) ?? appName
            if source.detached && wasPopulated && source.documents.isEmpty && !hasDownload(in: source.web) {
                source.window.performClose(nil)
            }
        } else if message.name == "desktopChrome", let state = message.body as? [String: Double],
                  let x = state["x"], let width = state["width"], x.isFinite, width.isFinite {
            source.dragRegion = CGRect(x: x, y: 0, width: max(0, width), height: 40)
        }
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard !quitting, message.frameInfo.isMainFrame, let url = message.frameInfo.request.url,
              Self.matchesOrigin(url, origin), url.path == "/",
              let source = editors.first(where: { $0.web === message.webView }), !source.closing,
              let opened = message.body as? [String: Any] else {
            replyHandler(nil, "A janela do editor está indisponível.")
            return
        }
        let destination = message.name == "desktopTransfer" ? opened["destination"] as? String : nil
        var transferredDocument: UUID?
        if message.name == "desktopTransfer" {
            guard destination == "window" || destination == "group",
                  let address = opened["url"] as? String, let url = URL(string: address),
                  let document = documentID(url), source.documents.contains(document), !hasDownload(in: source.web),
                  transfers.insert(document).inserted else {
                replyHandler(nil, "Conclua a operação do documento antes de mover a aba.")
                return
            }
            transferredDocument = document
        }
        Task {
            defer { if let transferredDocument { transfers.remove(transferredDocument) } }
            do {
                try await showDocument(opened, from: source, destination: destination)
                replyHandler(true, nil)
            } catch { replyHandler(nil, javaScriptMessage(error)) }
        }
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        editors.first(where: { $0.web === webView })?.ready = false
    }

    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        guard let editor = editors.first(where: { $0.web === webView }),
              let url = webView.url, Self.matchesOrigin(url, origin) else { return }
        editor.hasLoadedBridge = false
        editor.document = documentID(url)
        editor.documents = Set([editor.document].compactMap { $0 })
        if editor.document == nil { editor.window.title = appName }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code == NSURLErrorCancelled { return }
        if !quitting && editors.contains(where: { $0.web === webView && !$0.closing }) {
            if loading?.window === webView.window { loading?.removeFromSuperview() }
            alert("Não foi possível abrir o editor", error.localizedDescription)
        }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        guard let editor = editors.first(where: { $0.web === webView }), !editor.contentTerminated else { return }
        editor.contentTerminated = true
        editor.ready = false
        let replies = editor.scriptReplies
        editor.scriptReplies.removeAll()
        for reply in replies.values { reply.resume(throwing: WindowError("O processo da interface foi interrompido.")) }
        if !editor.closing && !quitting {
            alert("O processo da interface foi interrompido", "Você pode fechar esta janela ou encerrar pelo menu do aplicativo.")
        }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        guard !quitting, action.targetFrame == nil, let url = action.request.url,
              isLocal(url) || url.scheme == "blob" || url.absoluteString == "about:blank" else { return nil }
        let child = WKWebView(frame: .zero, configuration: configuration)
        child.navigationDelegate = self
        child.uiDelegate = self
        let popup = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 900, height: 700), styleMask: [.titled, .closable, .resizable], backing: .buffered, defer: false)
        popup.title = appName + " — Visualização"
        popup.isReleasedWhenClosed = false
        popup.delegate = self
        popup.contentView = child
        popups.append(popup)
        popup.center()
        popup.makeKeyAndOrderFront(nil)
        return child
    }

    func webViewDidClose(_ webView: WKWebView) {
        popups.first(where: { $0.contentView === webView })?.performClose(nil)
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        alert("ONLYOFFICE", message)
        completionHandler()
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = NSAlert(); alert.messageText = message
        alert.addButton(withTitle: "Continuar"); alert.addButton(withTitle: "Cancelar")
        completionHandler(alert.runModal() == .alertFirstButtonReturn)
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel(); panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = parameters.allowsDirectories
        panel.begin { result in completionHandler(result == .OK ? panel.urls : nil) }
    }

    private func receive(_ download: WKDownload) {
        activeDownloads[ObjectIdentifier(download)] = download
        download.delegate = self
    }
    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { receive(download) }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { receive(download) }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = suggestedFilename
        panel.directoryURL = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask).first
        panel.begin { result in
            guard result == .OK, let destination = panel.url else {
                self.activeDownloads.removeValue(forKey: ObjectIdentifier(download))
                completionHandler(nil)
                return
            }
            let temporary = destination.deletingLastPathComponent().appendingPathComponent(".onlyoffice-download-" + UUID().uuidString)
            self.downloads[ObjectIdentifier(download)] = (temporary, destination)
            completionHandler(temporary)
        }
    }

    func downloadDidFinish(_ download: WKDownload) {
        let id = ObjectIdentifier(download)
        guard downloads[id] != nil else {
            activeDownloads.removeValue(forKey: id)
            return
        }
        commitDownload(id)
    }

    private func commitDownload(_ id: ObjectIdentifier) {
        guard let file = downloads[id] else { return }
        do {
            if FileManager.default.fileExists(atPath: file.destination.path) {
                _ = try FileManager.default.replaceItemAt(file.destination, withItemAt: file.temporary)
            } else { try FileManager.default.moveItem(at: file.temporary, to: file.destination) }
            downloads.removeValue(forKey: id)
            activeDownloads.removeValue(forKey: id)
            failedDownloads.remove(id)
        } catch {
            failedDownloads.insert(id)
            alert("O download está preservado", "Não foi possível gravar no destino escolhido. Use Janela → Recuperar download para escolher outro local.\nArquivo temporário: " + file.temporary.path + "\n" + error.localizedDescription)
        }
    }

    @objc private func recoverDownload(_ sender: Any?) {
        guard let id = failedDownloads.first, let file = downloads[id] else { return }
        let panel = NSSavePanel()
        panel.nameFieldStringValue = file.destination.lastPathComponent
        panel.begin { result in
            guard result == .OK, let destination = panel.url else { return }
            self.downloads[id] = (file.temporary, destination)
            self.commitDownload(id)
        }
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        activeDownloads.removeValue(forKey: ObjectIdentifier(download))
        if let file = downloads.removeValue(forKey: ObjectIdentifier(download)) { try? FileManager.default.removeItem(at: file.temporary) }
        if (error as NSError).code != NSURLErrorCancelled { alert("Não foi possível baixar o arquivo", error.localizedDescription) }
    }
}

@main
struct Main {
    @MainActor static func main() {
        let application = NSApplication.shared
        let delegate = Desktop()
        application.delegate = delegate
        application.setActivationPolicy(.regular)
        withExtendedLifetime(delegate) { application.run() }
    }
}
