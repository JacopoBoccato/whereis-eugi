// Replace this module to add another delivery provider. No automatic recipients.
export async function copyMessage(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const input = document.createElement("textarea");
  input.value = text;
  input.style.position = "fixed";
  input.style.opacity = "0";
  document.body.append(input);
  input.select();
  const ok = document.execCommand?.("copy");
  input.remove();
  if (!ok)
    throw Error(
      "Copia non disponibile: seleziona e copia il testo del riepilogo.",
    );
}
export async function shareMessage(text, file) {
  if (file && navigator.canShare?.({ files: [file] }) && navigator.share) {
    try {
      await navigator.share({ text, files: [file] });
      return "shared";
    } catch (error) {
      if (error.name === "AbortError") return "cancelled";
    }
  }
  const link = document.createElement("a");
  link.href = "https://wa.me/?text=" + encodeURIComponent(text);
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.click();
  return "text-only";
}
