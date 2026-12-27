// Lecture du code-barres EAN/UPC : API native si présente, sinon ZXing (iPhone, Firefox).
export async function startScan(video, onCode) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Caméra indisponible (HTTPS requis).');
  let stopped = false;
  const constraints = { video: { facingMode: 'environment' }, audio: false };

  if ('BarcodeDetector' in window) {
    const supported = await BarcodeDetector.getSupportedFormats();
    if (supported.includes('ean_13')) {
      const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'].filter((f) => supported.includes(f)) });
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      video.srcObject = stream;
      await video.play();
      const stop = () => { stopped = true; stream.getTracks().forEach((t) => t.stop()); };
      (async function tick() {
        if (stopped) return;
        const [hit] = await detector.detect(video).catch(() => []);
        if (hit && !stopped) { stop(); onCode(hit.rawValue); }
        else setTimeout(tick, 200);
      })();
      return stop;
    }
  }

  const reader = new ZXing.BrowserMultiFormatReader();
  const stop = () => { stopped = true; reader.reset(); };
  await reader.decodeFromConstraints(constraints, video, (result) => {
    if (result && !stopped) { stop(); onCode(result.getText()); }
  });
  return stop;
}
