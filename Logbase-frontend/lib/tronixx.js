// Small helpers for Tronixx, the AI helper that adds products from what a person types, says or photographs.

// Tronixx is built but kept out of sight until it is switched on: set NEXT_PUBLIC_TRONIXX=on on Vercel (and ANTHROPIC_API_KEY on Render).
export const TRONIXX_ON = process.env.NEXT_PUBLIC_TRONIXX === 'on';

// A picture from the camera or gallery, shrunk to a JPEG (as text) so it is quick to send and cheap to read.
export function shrinkImage(file, maxSide = 1400, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('That picture could not be opened. Try another one.'));
    };
    img.src = url;
  });
}

// "data:image/jpeg;base64,..." back into a file, for saving the photo as the product's picture
export async function dataUrlToFile(dataUrl, name = 'product.jpg') {
  const blob = await (await fetch(dataUrl)).blob();
  return new File([blob], name, { type: blob.type || 'image/jpeg' });
}

// Speaking. Two ways, whichever the device has:
//  - inside the store apps: the phone's own speech recognition (the speech-recognition plugin; the first time, the phone asks to use the microphone)
//  - in a normal browser (Chrome, Edge, Safari): the browser's own speech recognition
// An older copy of the store app has neither, in which case the page tells people to use the microphone on their keyboard.
function nativePlugin() {
  if (typeof window === 'undefined') return null;
  const cap = window.Capacitor;
  const plugin = cap && cap.Plugins && cap.Plugins.SpeechRecognition;
  return plugin && typeof plugin.start === 'function' ? plugin : null;
}

function recognitionClass() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function speechSupported() {
  return Boolean(nativePlugin() || recognitionClass());
}

const MIC_DENIED = 'Allow the microphone to speak to Tronixx (in your phone settings), or use the microphone on your keyboard.';
const NOT_HEARD = 'Tronixx could not hear you. Try again, or type it.';

// The phone's speech recognition. Asks for permission first, then sends what it hears as it goes.
function listenNative(plugin, { onText, onEnd, onError }) {
  let stopped = false;
  let finished = false;
  const handles = [];

  const finish = async () => {
    if (finished) return;
    finished = true;
    for (const h of handles) {
      try {
        await h.remove();
      } catch {
        // already gone
      }
    }
    onEnd();
  };

  (async () => {
    try {
      let permission = await plugin.checkPermissions();
      if (!permission || permission.speechRecognition !== 'granted') permission = await plugin.requestPermissions();
      if (!permission || permission.speechRecognition !== 'granted') {
        onError(MIC_DENIED);
        await finish();
        return;
      }
      const availability = await plugin.available();
      if (availability && availability.available === false) {
        onError('Speech recognition is not available on this phone. Use the microphone on your keyboard instead.');
        await finish();
        return;
      }
      handles.push(
        await plugin.addListener('partialResults', (data) => {
          const heard = data && Array.isArray(data.matches) ? data.matches[0] : '';
          if (heard) onText(String(heard).trim());
        })
      );
      handles.push(
        await plugin.addListener('listeningState', (data) => {
          if (data && data.status === 'stopped') finish();
        })
      );
      if (stopped) {
        await finish();
        return;
      }
      try {
        await plugin.start({ language: 'en-NG', maxResults: 1, partialResults: true, popup: false });
      } catch {
        // this phone may not know Nigerian English: plain English
        await plugin.start({ language: 'en-US', maxResults: 1, partialResults: true, popup: false });
      }
    } catch {
      onError(NOT_HEARD);
      await finish();
    }
  })();

  return () => {
    stopped = true;
    Promise.resolve()
      .then(() => plugin.stop())
      .catch(() => {})
      .then(finish);
  };
}

// Starts listening. onText gets everything heard so far in this go; onEnd runs when it stops.
// Returns a function that stops it.
export function startListening({ onText, onEnd, onError }) {
  const plugin = nativePlugin();
  if (plugin) return listenNative(plugin, { onText, onEnd, onError });

  const Recognition = recognitionClass();
  if (!Recognition) {
    onEnd();
    return () => {};
  }
  const rec = new Recognition();
  rec.lang = 'en-NG';
  rec.interimResults = true;
  rec.continuous = true;
  rec.onresult = (event) => {
    let text = '';
    for (let i = 0; i < event.results.length; i += 1) text += event.results[i][0].transcript;
    onText(text.trim());
  };
  rec.onerror = (event) => {
    const code = event && event.error;
    if (code === 'not-allowed' || code === 'service-not-allowed') onError(MIC_DENIED);
    else if (code && code !== 'no-speech' && code !== 'aborted') onError(NOT_HEARD);
  };
  rec.onend = () => onEnd();
  try {
    rec.start();
  } catch {
    onEnd();
  }
  return () => {
    try {
      rec.stop();
    } catch {
      // already stopped
    }
  };
}
