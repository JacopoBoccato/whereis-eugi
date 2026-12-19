import { config } from "../config.js";
const KEY = "eugi-session";
export const configured = !!(config.supabaseUrl && config.anonKey);
let session;
try {
  session = JSON.parse(localStorage.getItem(KEY) || "null");
} catch {
  localStorage.removeItem(KEY);
}
async function auth(path, body, token) {
  const r = await fetch(`${config.supabaseUrl}/auth/v1/${path}`, {
    method: "POST",
    headers: {
      apikey: config.anonKey,
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok)
    throw Error(
      d.msg || d.error_description || d.message || "Accesso non riuscito",
    );
  if (d.access_token && !d.expires_at)
    d.expires_at = Math.floor(Date.now() / 1000) + (d.expires_in || 3600);
  return d;
}
export async function requestCode(email) {
  await auth("otp", { email, create_user: false });
}
export async function login(email, code) {
  session = await auth("verify", { email, token: code, type: "email" });
  localStorage.setItem(KEY, JSON.stringify(session));
}
export function loggedIn() {
  return !!session;
}
export async function logout() {
  try {
    if (session) await auth("logout", {}, session.access_token);
  } finally {
    session = null;
    localStorage.removeItem(KEY);
  }
}
let refreshing;
async function token() {
  if (!session) throw Error("Accedi per continuare");
  if ((session.expires_at || 0) * 1000 < Date.now() + 60000) {
    refreshing ??= auth("token?grant_type=refresh_token", {
      refresh_token: session.refresh_token,
    })
      .then((s) => {
        session = s;
        localStorage.setItem(KEY, JSON.stringify(s));
      })
      .finally(() => (refreshing = null));
    await refreshing;
  }
  return session.access_token;
}
export async function api(action, data = {}) {
  const r = await fetch(
    `${config.supabaseUrl}/functions/v1/${encodeURIComponent(config.apiFunction || "api")}`,
    {
      method: "POST",
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${await token()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ action, ...data }),
    },
  );
  const d = await r.json();
  if (!r.ok) throw Error(d.error || "Operazione non riuscita");
  return d;
}
export async function compress(file) {
  if (!file || file.size > 25 * 1024 * 1024)
    throw Error("Scegli una foto fino a 25 MB");
  let image;
  try {
    image = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    if (
      /\.(heic|heif)$/i.test(file.name || "") ||
      /image\/hei[cf]/i.test(file.type)
    ) {
      try {
        if (!window.heic2any)
          await new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = new URL(
              "../assets/vendor/heic2any.min.js",
              import.meta.url,
            ).href;
            script.onload = resolve;
            script.onerror = reject;
            document.head.append(script);
          });
        const decoded = await window.heic2any({
          blob: file,
          toType: "image/jpeg",
          quality: 0.85,
        });
        image = await createImageBitmap(
          Array.isArray(decoded) ? decoded[0] : decoded,
        );
      } catch {
        throw Error(
          "Conversione HEIC non riuscita. Esporta la foto come JPEG oppure usa la fotocamera.",
        );
      }
    } else
      throw Error(
        "Formato non leggibile. Scegli una foto JPEG, PNG, WebP o HEIC.",
      );
  }
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  let blob;
  for (const quality of [0.84, 0.7, 0.55, 0.4]) {
    blob = await new Promise((r) => canvas.toBlob(r, "image/jpeg", quality));
    if (blob && blob.size <= 1500000) return blob;
  }
  throw Error("Foto troppo grande: scegli un’immagine più piccola");
}
export async function base64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
