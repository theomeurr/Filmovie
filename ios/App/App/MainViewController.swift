import UIKit
import Capacitor

/// Écran principal : la vue web de Filmovie, plus les fonctions natives de l'app.
class MainViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(FilmovieNativePlugin())
        // Évite un éclair blanc au lancement, en clair comme en sombre.
        let background = UIColor(named: "LaunchBackground")
        view.backgroundColor = background
        webView?.isOpaque = false
        webView?.backgroundColor = background
        webView?.scrollView.backgroundColor = background
    }
}
