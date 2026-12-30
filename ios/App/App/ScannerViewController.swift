import AVFoundation
import UIKit

/// Scanner plein écran pour les codes-barres de boîtiers (EAN-13, EAN-8, UPC).
final class ScannerViewController: UIViewController, AVCaptureMetadataOutputObjectsDelegate {
    private let session = AVCaptureSession()
    private let queue = DispatchQueue(label: "filmovie.scanner")
    private let preview = AVCaptureVideoPreviewLayer()
    private var completion: ((String?) -> Void)?

    init(completion: @escaping (String?) -> Void) {
        self.completion = completion
        super.init(nibName: nil, bundle: nil)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("init(coder:) non utilisé") }

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        preview.session = session
        preview.videoGravity = .resizeAspectFill
        view.layer.addSublayer(preview)
        addOverlay()
        queue.async { [weak self] in self?.configure() }
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        preview.frame = view.bounds
    }

    override func viewDidDisappear(_ animated: Bool) {
        super.viewDidDisappear(animated)
        queue.async { [session] in session.stopRunning() }
        finish(nil) // sans effet si un code a déjà été transmis
    }

    private func configure() {
        guard let device = AVCaptureDevice.default(for: .video),
              let input = try? AVCaptureDeviceInput(device: device),
              session.canAddInput(input) else { return }
        session.beginConfiguration()
        session.addInput(input)
        let output = AVCaptureMetadataOutput()
        if session.canAddOutput(output) {
            session.addOutput(output)
            output.setMetadataObjectsDelegate(self, queue: .main)
            // iOS lit les UPC-A comme des EAN-13 précédés d'un zéro.
            let wanted: [AVMetadataObject.ObjectType] = [.ean13, .ean8, .upce]
            output.metadataObjectTypes = wanted.filter(output.availableMetadataObjectTypes.contains)
        }
        session.commitConfiguration()
        if (try? device.lockForConfiguration()) != nil {
            if device.isFocusModeSupported(.continuousAutoFocus) { device.focusMode = .continuousAutoFocus }
            // Léger zoom : le boîtier reste assez loin pour que la mise au point se fasse.
            device.videoZoomFactor = min(1.6, device.activeFormat.videoMaxZoomFactor)
            device.unlockForConfiguration()
        }
        session.startRunning()
    }

    func metadataOutput(_ output: AVCaptureMetadataOutput, didOutput metadataObjects: [AVMetadataObject], from connection: AVCaptureConnection) {
        guard completion != nil,
              let code = metadataObjects.compactMap({ ($0 as? AVMetadataMachineReadableCodeObject)?.stringValue }).first else { return }
        UINotificationFeedbackGenerator().notificationOccurred(.success)
        let done = completion
        completion = nil
        dismiss(animated: true) { done?(code) }
    }

    private func finish(_ code: String?) {
        let done = completion
        completion = nil
        done?(code)
    }

    private func addOverlay() {
        let frame = UIView()
        frame.layer.borderColor = UIColor.white.cgColor
        frame.layer.borderWidth = 3
        frame.layer.cornerRadius = 20

        let label = UILabel()
        label.text = "Place le code-barres dans le cadre"
        label.textColor = .white
        label.font = .preferredFont(forTextStyle: .headline)
        label.textAlignment = .center
        label.numberOfLines = 0

        let close = UIButton(type: .system)
        close.setImage(UIImage(systemName: "xmark.circle.fill", withConfiguration: UIImage.SymbolConfiguration(pointSize: 34)), for: .normal)
        close.tintColor = .white
        close.accessibilityLabel = "Fermer"
        close.addAction(UIAction { [weak self] _ in self?.dismiss(animated: true) }, for: .touchUpInside)

        for item in [frame, label, close] {
            item.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(item)
        }
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            frame.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            frame.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            frame.widthAnchor.constraint(equalTo: view.widthAnchor, multiplier: 0.82),
            frame.heightAnchor.constraint(equalTo: frame.widthAnchor, multiplier: 0.55),
            label.topAnchor.constraint(equalTo: frame.bottomAnchor, constant: 20),
            label.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 24),
            label.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -24),
            close.topAnchor.constraint(equalTo: safe.topAnchor, constant: 12),
            close.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -16),
            close.widthAnchor.constraint(equalToConstant: 48),
            close.heightAnchor.constraint(equalToConstant: 48)
        ])
    }
}
