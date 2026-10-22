import AppKit
import WebKit

@MainActor
final class Desktop: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    private var window: NSWindow!
    private var web: WKWebView!
    private var statusItem: NSStatusItem!
    private var service: Process?
    private var starting = false
    private var startupFailed = false
    private var quitting = false
    private var allowTermination = false
    private var quitURL: URL?
    private var loading: NSView!
    private var loadingLabel: NSTextField!
    private var popups: [NSWindow] = []
    private var downloads: [ObjectIdentifier: (temporary: URL, destination: URL)] = [:]
    private var activeDownloads: [ObjectIdentifier: WKDownload] = [:]
    private var failedDownloads: Set<ObjectIdentifier> = []
    private let root = Bundle.main.object(forInfoDictionaryKey: "ONLYOFFICERoot") as? String ?? ""
    private let node = Bundle.main.object(forInfoDictionaryKey: "ONLYOFFICENode") as? String ?? ""
    private let origin = URL(string: Bundle.main.object(forInfoDictionaryKey: "ONLYOFFICEOrigin") as? String ?? "")!
    private let engineOrigin = URL(string: Bundle.main.object(forInfoDictionaryKey: "ONLYOFFICEEngineOrigin") as? String ?? "")!

    func applicationDidFinishLaunching(_ notification: Notification) {
        buildMenus()
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .default()
        web = WKWebView(frame: .zero, configuration: configuration)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = false
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 860),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = Bundle.main.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String ?? "ONLYOFFICE Local"
        window.minSize = NSSize(width: 800, height: 580)
        window.isReleasedWhenClosed = false
        window.delegate = self
        let host = NSView(frame: NSRect(x: 0, y: 0, width: 1280, height: 860))
        web.frame = host.bounds
        web.autoresizingMask = [.width, .height]
        host.addSubview(web)
        window.contentView = host
        window.setFrameAutosaveName("ONLYOFFICELocalWindow")
        window.center()
        makeLoadingView()
        showWindow(nil)
        startServices()
    }

    private func buildMenus() {
        let main = NSMenu()
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "Ocultar ONLYOFFICE", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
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
        let windows = NSMenu(title: "Janela")
        windows.addItem(withTitle: "Fechar janela", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        let reopen = windows.addItem(withTitle: "Abrir ONLYOFFICE", action: #selector(showWindow(_:)), keyEquivalent: "0")
        reopen.target = self
        let recover = windows.addItem(withTitle: "Recuperar download…", action: #selector(recoverDownload(_:)), keyEquivalent: "")
        recover.target = self
        windows.addItem(withTitle: "Minimizar", action: #selector(NSWindow.miniaturize(_:)), keyEquivalent: "m")
        let windowItem = NSMenuItem(); windowItem.submenu = windows; main.addItem(windowItem)
        NSApp.mainMenu = main
        NSApp.windowsMenu = windows
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        statusItem.button?.image = NSImage(systemSymbolName: "doc.text", accessibilityDescription: "ONLYOFFICE Local")
        statusItem.button?.toolTip = "ONLYOFFICE Local — em segundo plano"
        let menu = NSMenu()
        let open = menu.addItem(withTitle: "Abrir ONLYOFFICE", action: #selector(showWindow(_:)), keyEquivalent: "")
        open.target = self
        menu.addItem(.separator())
        menu.addItem(withTitle: "Encerrar completamente", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "")
        statusItem.menu = menu
    }

    private func makeLoadingView() {
        loading = NSView(frame: web.bounds)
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

    @objc private func showWindow(_ sender: Any?) {
        NSApp.setActivationPolicy(.regular)
        window?.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        if startupFailed { startServices() }
    }

    func windowShouldClose(_ sender: NSWindow) -> Bool {
        // Preserve the WKWebView and its live editing session, including pending saves.
        sender.orderOut(nil)
        if sender === window && popups.allSatisfy({ !$0.isVisible }) { NSApp.setActivationPolicy(.accessory) }
        return false
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { false }
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        showWindow(nil)
        return true
    }

    private func startServices() {
        guard !starting else { return }
        startupFailed = false
        starting = true
        showLoading("Iniciando ONLYOFFICE…")
        runService("start") { [weak self] error in
            guard let self else { return }
            self.starting = false
            if let error {
                self.loadingLabel.stringValue = "O serviço não iniciou. Use Abrir ONLYOFFICE para tentar novamente."
                self.alert("Não foi possível iniciar o ONLYOFFICE", error)
                self.startupFailed = true
            } else { self.web.load(URLRequest(url: self.origin)) }
        }
    }

    private func showLoading(_ title: String) {
        loadingLabel.stringValue = title
        window.contentView?.addSubview(loading)
    }

    private func runService(_ operation: String, completion: @escaping (String?) -> Void) {
        let task = Process()
        task.executableURL = URL(fileURLWithPath: node)
        task.arguments = [root + "/scripts/desktop-service.mjs", operation]
        task.currentDirectoryURL = URL(fileURLWithPath: root)
        var environment = ProcessInfo.processInfo.environment
        environment["PATH"] = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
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
        if starting {
            alert("O ONLYOFFICE ainda está iniciando", "Aguarde a preparação dos serviços para encerrar completamente. Você pode fechar a janela e continuar em segundo plano.")
            return .terminateCancel
        }
        if quitting { return .terminateCancel }
        if !activeDownloads.isEmpty {
            alert("Há um download em andamento", "Conclua ou cancele o download antes de encerrar.")
            return .terminateCancel
        }
        quitting = true
        quitURL = web.url
        showWindow(nil)
        showLoading("Salvando e encerrando ONLYOFFICE…")
        web.callAsyncJavaScript("""
          if (!window.onlyofficeDesktop) throw new Error('Aguarde a interface terminar de abrir antes de encerrar.');
          await window.onlyofficeDesktop.prepareToQuit();
          return true;
          """, arguments: [:], in: nil, in: .page) { [weak self] result in
            guard let self else { return }
            switch result {
            case .success:
                // Unload only after the existing save flow confirms preservation in the original.
                self.web.load(URLRequest(url: URL(string: "about:blank")!))
            case .failure(let error): self.cancelQuit(error.localizedDescription)
            }
        }
        return .terminateLater
    }

    private func stopServices() {
        runService("stop") { [weak self] error in
            guard let self else { return }
            if let error {
                self.loadingLabel.stringValue = "Restabelecendo os serviços locais…"
                self.runService("start") { restartError in
                    if restartError == nil { self.web.load(URLRequest(url: self.quitURL ?? self.origin)) }
                    self.cancelQuit(error + (restartError.map { "\nNão foi possível restabelecer os serviços: " + $0 } ?? "\nOs serviços foram restabelecidos. Feche os demais documentos antes de tentar novamente."))
                    self.startupFailed = restartError != nil
                }
            } else {
                self.allowTermination = true
                NSApp.reply(toApplicationShouldTerminate: true)
            }
        }
    }

    private func cancelQuit(_ message: String) {
        quitting = false
        loading.removeFromSuperview()
        NSApp.reply(toApplicationShouldTerminate: false)
        alert("Não foi possível encerrar o ONLYOFFICE", message)
    }

    private func alert(_ title: String, _ message: String) {
        showWindow(nil)
        let alert = NSAlert()
        alert.messageText = title
        alert.informativeText = message
        alert.addButton(withTitle: "OK")
        alert.runModal()
    }

    private func isLocal(_ url: URL) -> Bool {
        [origin, engineOrigin].contains { $0.scheme == url.scheme && $0.host == url.host && $0.port == url.port }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if url.absoluteString == "about:blank" || isLocal(url) || ((webView !== web || action.targetFrame?.isMainFrame == false) && ["blob", "data"].contains(url.scheme ?? "")) {
            decisionHandler(action.shouldPerformDownload ? .download : .allow)
        } else { decisionHandler(.cancel) }
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        let disposition = (response.response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Disposition") ?? ""
        decisionHandler(!response.canShowMIMEType || disposition.lowercased().contains("attachment") ? .download : .allow)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if webView === web {
            if quitting && webView.url?.absoluteString == "about:blank" { stopServices() }
            else if !starting, let url = webView.url, isLocal(url) { loading.removeFromSuperview() }
        }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code == NSURLErrorCancelled { return }
        if quitting { cancelQuit(error.localizedDescription) }
        else { loading.removeFromSuperview(); alert("Não foi possível abrir o editor", error.localizedDescription) }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        alert("O processo da interface foi interrompido", "O editor não foi recarregado automaticamente. Preserve as recuperações locais antes de reabrir o documento.")
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        guard action.targetFrame == nil, let url = action.request.url, isLocal(url) || url.scheme == "blob" || url.absoluteString == "about:blank" else { return nil }
        let child = WKWebView(frame: .zero, configuration: configuration)
        child.navigationDelegate = self
        child.uiDelegate = self
        let popup = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 900, height: 700), styleMask: [.titled, .closable, .resizable], backing: .buffered, defer: false)
        popup.title = "ONLYOFFICE — Visualização"
        popup.isReleasedWhenClosed = false
        popup.contentView = child
        popups.append(popup)
        popup.center()
        popup.makeKeyAndOrderFront(nil)
        return child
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
        commitDownload(ObjectIdentifier(download))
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
