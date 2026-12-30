import AVFoundation
import Capacitor
import UIKit

/// Fonctions appelées depuis js/native.js : lecture du code-barres et partage de la sauvegarde.
@objc(FilmovieNativePlugin)
class FilmovieNativePlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "FilmovieNativePlugin"
    let jsName = "FilmovieNative"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "scan", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "shareFile", returnType: CAPPluginReturnPromise)
    ]

    /// Renvoie { value: "3700…" }, ou {} si l'utilisateur ferme le scanner.
    @objc func scan(_ call: CAPPluginCall) {
        guard AVCaptureDevice.default(for: .video) != nil else {
            call.reject("Pas de caméra ici (simulateur ?). Tape le code à la main.")
            return
        }
        AVCaptureDevice.requestAccess(for: .video) { granted in
            DispatchQueue.main.async {
                guard granted else {
                    call.reject("Caméra refusée. Autorise-la dans Réglages, puis Filmovie.")
                    return
                }
                let scanner = ScannerViewController { code in
                    if let code = code {
                        call.resolve(["value": code])
                    } else {
                        call.resolve()
                    }
                }
                scanner.modalPresentationStyle = .fullScreen
                self.bridge?.viewController?.present(scanner, animated: true)
            }
        }
    }

    /// Écrit le texte dans un fichier temporaire et ouvre la feuille de partage iOS.
    @objc func shareFile(_ call: CAPPluginCall) {
        guard let name = call.getString("name"), let content = call.getString("content") else {
            call.reject("Fichier incomplet.")
            return
        }
        let url = FileManager.default.temporaryDirectory
            .appendingPathComponent((name as NSString).lastPathComponent)
        do {
            try content.write(to: url, atomically: true, encoding: .utf8)
        } catch {
            call.reject("Impossible de créer la sauvegarde.")
            return
        }
        DispatchQueue.main.async {
            guard let host = self.bridge?.viewController else {
                call.reject("Écran indisponible.")
                return
            }
            let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
            sheet.popoverPresentationController?.sourceView = host.view
            sheet.popoverPresentationController?.sourceRect = CGRect(x: host.view.bounds.midX, y: host.view.bounds.maxY, width: 0, height: 0)
            sheet.completionWithItemsHandler = { _, _, _, _ in call.resolve() }
            host.present(sheet, animated: true)
        }
    }
}
