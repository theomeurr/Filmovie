// Lecture du code-barres EAN/UPC : API native si présente, sinon ZXing (iPhone, Firefox).
export async function startScan(video, onCode) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Caméra indisponible (HTTPS requis).');
  let stopped = false;
  // Haute définition : les barres fines d'un boîtier sont illisibles en 640×480.
  const constraints = { video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false };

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

  const reader = zxingReader();
  const stop = () => { stopped = true; reader.reset(); };
  await reader.decodeFromConstraints(constraints, video, (result) => {
    if (result && !stopped) { stop(); onCode(result.getText()); }
  });
  return stop;
}

// TRY_HARDER bloque la lecture en direct : réservé aux photos (où il lit aussi les codes verticaux).
function zxingReader(tryHarder = false) {
  const { BarcodeFormat: F, DecodeHintType: H } = ZXing;
  const hints = new Map([[H.POSSIBLE_FORMATS, [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E]]]);
  if (tryHarder) hints.set(H.TRY_HARDER, true);
  return new ZXing.BrowserMultiFormatReader(hints, 150);
}

// Secours : lire le code sur une photo, prise avec l'appareil du téléphone (meilleure mise au point).
export async function scanPhoto(file) {
  const bmp = await createImageBitmap(file);
  const reader = zxingReader(true);
  // Plusieurs tailles : une photo trop grande ou trop petite peut échouer.
  for (const max of [1600, 1000, 2400]) {
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
    try { return (await reader.decodeFromImageUrl(canvas.toDataURL('image/png'))).getText(); }
    catch { /* essai suivant */ }
  }
  return null;
}
