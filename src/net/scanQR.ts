// Reads a QR code with the phone's camera, inside the game. Pictures never leave the phone.
import jsQR from 'jsqr';

/** Opens the camera until a code is read. Null if the player cancels; throws a message to show if there's no camera. */
export async function scanQR(accept: (text: string) => boolean): Promise<string | null> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser can\'t open the camera here. Type the code instead.');
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
  } catch {
    throw new Error('The camera didn\'t open. Allow the camera for this site, or type the code instead.');
  }
  const box = document.createElement('div');
  box.className = 'qr-scan';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', 'Scan a horse card');
  box.innerHTML = '<div class="qr-view"><video playsinline muted></video><i></i></div><p aria-live="polite">Point the camera at the QR on a horse card</p><button class="big ghost">Cancel</button>';
  document.body.append(box);
  const video = box.querySelector('video')!;
  const note = box.querySelector('p')!;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  return new Promise((resolve) => {
    let timer = 0;
    const end = (r: string | null) => { clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); box.remove(); resolve(r); };
    box.querySelector('button')!.addEventListener('click', () => end(null));
    video.srcObject = stream;
    void video.play().catch(() => { /* the poster frame still scans once it starts */ });
    timer = window.setInterval(() => {
      if (!video.videoWidth) return;
      const k = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.round(video.videoWidth * k); canvas.height = Math.round(video.videoHeight * k);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const hit = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' });
      if (!hit?.data) return;
      if (accept(hit.data)) end(hit.data);
      else note.textContent = 'That isn\'t a horse card. Look for the QR at the bottom of the card.';
    }, 160);
  });
}
