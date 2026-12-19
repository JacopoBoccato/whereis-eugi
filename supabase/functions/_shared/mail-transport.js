// Server only. No credential, transport, or provider dependency enters the static build.
export class MailDeliveryError extends Error {
  constructor(message, retrySafe) {
    super(message);
    this.name = "MailDeliveryError";
    this.retrySafe = retrySafe;
  }
}
export function mailProvider(env) {
  const provider = (env("MAIL_PROVIDER") || "resend").trim().toLowerCase();
  if (!["gmail", "resend"].includes(provider))
    throw Error("MAIL_PROVIDER deve essere gmail o resend.");
  return provider;
}
export function sendingAddress(env) {
  return (
    env("EMAIL_FROM") ||
    (mailProvider(env) === "gmail" && env("GMAIL_USER")
      ? `PDB <${env("GMAIL_USER").trim()}>`
      : "")
  );
}
function mailbox(value) {
  if (typeof value !== "string" || /[\r\n]/.test(value))
    throw Error("Indirizzo mittente non valido.");
  const address = (value.match(/<([^<>]+)>\s*$/)?.[1] || value)
    .trim()
    .toLowerCase();
  if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(address))
    throw Error("Indirizzo mittente non valido.");
  return address;
}
export function gmailOptions(env) {
  const user = mailbox(env("GMAIL_USER"));
  if (!/@(?:gmail|googlemail)\.com$/.test(user))
    throw Error("GMAIL_USER deve essere l’account Gmail dedicato.");
  const pass = env("GMAIL_APP_PASSWORD").replace(/\s/g, "");
  if (!/^[a-zA-Z]{16}$/.test(pass))
    throw Error(
      "Configura la password per le app Gmail di 16 caratteri nei segreti Edge.",
    );
  if (mailbox(sendingAddress(env)) !== user)
    throw Error("EMAIL_FROM deve corrispondere a GMAIL_USER.");
  return {
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user, pass },
    tls: { minVersion: "TLSv1.2" },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
    logger: false,
    debug: false,
    disableFileAccess: true,
    disableUrlAccess: true,
  };
}
export function smtpRetrySafe(error) {
  // An explicit SMTP rejection has not accepted the message. After DATA, an
  // interrupted connection may already have delivered it; never guess and resend.
  const response = Number(error?.responseCode);
  if (Number.isInteger(response) && response >= 400 && response <= 599)
    return true;
  const command = String(error?.command || "").toUpperCase();
  return (
    ["CONN", "EHLO", "HELO", "STARTTLS", "MAIL FROM", "RCPT TO"].includes(
      command,
    ) || command.startsWith("AUTH")
  );
}
export function failureStatus(provider, error, started = false) {
  return provider === "gmail" && started && error?.retrySafe !== true
    ? "uncertain"
    : "failed";
}
export function staleDeliveryStatus(record, currentProvider) {
  return (record.delivery_provider || currentProvider) === "gmail"
    ? "uncertain"
    : "failed";
}
/** @returns {Promise<{sendMail(message: any): Promise<any>}>} */
async function defaultSmtpFactory(options) {
  const { default: nodemailer } = await import("npm:nodemailer@10.6.7");
  return nodemailer.createTransport(options);
}
export async function createMailSender(
  env,
  { smtpFactory = defaultSmtpFactory, fetchImpl = globalThis.fetch } = {},
) {
  const provider = mailProvider(env);
  if (provider === "resend") {
    const key = env("RESEND_API_KEY");
    if (!key) throw Error("Configura RESEND_API_KEY nei segreti Edge.");
    return {
      provider,
      async send(notification, payload) {
        try {
          const response = await fetchImpl("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${key}`,
              "Content-Type": "application/json",
              "Idempotency-Key": notification.key,
            },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(15000),
          });
          if (!response.ok)
            throw new MailDeliveryError(
              `Resend: invio rifiutato (HTTP ${response.status}).`,
              true,
            );
          const result = await response.json();
          if (!result.id)
            throw new MailDeliveryError("Resend: ricevuta non valida.", true);
          return { id: result.id };
        } catch (error) {
          if (error instanceof MailDeliveryError) throw error;
          throw new MailDeliveryError(
            "Resend: connessione interrotta; nuovo tentativo con la stessa chiave.",
            true,
          );
        }
      },
    };
  }
  const options = gmailOptions(env),
    transport = await smtpFactory(options);
  return {
    provider,
    async send(notification, payload) {
      if (!Array.isArray(payload.to) || payload.to.length !== 1)
        throw new MailDeliveryError(
          "Gmail: è richiesto un destinatario per messaggio.",
          true,
        );
      const to = mailbox(payload.to[0]);
      if (mailbox(payload.from || sendingAddress(env)) !== options.auth.user)
        throw new MailDeliveryError(
          "Gmail: mittente diverso dall’account dedicato.",
          true,
        );
      if (!/^[a-zA-Z0-9_-]{1,100}$/.test(notification.id))
        throw new MailDeliveryError(
          "Identificatore notifica non valido.",
          true,
        );
      const id = `<eugi-${notification.id}@gmail.com>`;
      try {
        const message = {
          from: payload.from || sendingAddress(env),
          to: [to],
          envelope: { from: options.auth.user, to: [to] },
          subject: payload.subject,
          text: payload.text,
          html: payload.html,
          messageId: id,
          disableFileAccess: true,
          disableUrlAccess: true,
          attachments: (payload.attachments || []).map((a) => ({
            filename: a.filename,
            content: a.content,
            encoding: "base64",
          })),
        };
        const result = await transport.sendMail(message);
        if (!result.accepted?.length || result.rejected?.length)
          throw new MailDeliveryError(
            "Gmail: messaggio non accettato dal destinatario.",
            true,
          );
        return { id: result.messageId || id };
      } catch (error) {
        if (error instanceof MailDeliveryError) throw error;
        const safe = smtpRetrySafe(error);
        const code = Number(error?.responseCode);
        throw new MailDeliveryError(
          `Gmail SMTP: ${Number.isInteger(code) ? `risposta ${code}` : "connessione interrotta"}. ${safe ? "Verifica account e password per le app." : "Esito incerto: controlla Posta inviata prima di reinviare."}`,
          safe,
        );
      }
    },
  };
}
