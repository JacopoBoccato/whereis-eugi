import nodemailer from "npm:nodemailer@10.6.7";
import { createMailSender } from "../supabase/functions/_shared/mail-transport.js";
Deno.test(
  "Gmail MIME generation works in the Edge Deno runtime without network access",
  async () => {
    let raw = "";
    const values: Record<string, string> = {
      MAIL_PROVIDER: "gmail",
      GMAIL_USER: "dedicated-test@gmail.com",
      GMAIL_APP_PASSWORD: "abcdefghijklmnop",
    };
    const sender = await createMailSender((k: string) => values[k] || "", {
      smtpFactory: async () => {
        const compiler = nodemailer.createTransport({
          streamTransport: true,
          buffer: true,
          newline: "unix",
        });
        return {
          sendMail: async (message: any) => {
            const result = await compiler.sendMail(message);
            raw = result.message.toString();
            return {
              accepted: message.to,
              rejected: [],
              messageId: result.messageId,
            };
          },
        };
      },
    });
    await sender.send(
      { id: "edge-runtime-test", key: "test" },
      {
        from: "PDB <dedicated-test@gmail.com>",
        to: ["recipient@example.test"],
        subject: "Prova locale",
        text: "Messaggio privato originale",
        html: "<p>Messaggio privato originale</p>",
      },
    );
    if (
      !raw.includes("Messaggio privato originale") ||
      !raw.includes("multipart/alternative") ||
      !raw.includes("<eugi-edge-runtime-test@gmail.com>")
    )
      throw Error("MIME output missing original content or stable Message-ID");
  },
);
