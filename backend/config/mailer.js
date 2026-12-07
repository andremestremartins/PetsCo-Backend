import nodemailer from "nodemailer";

const mailer = nodemailer.createTransport({
    host: process.env.EMAIL_HOST || "smtp.gmail.com",
    port: Number(process.env.EMAIL_PORT) || 587,
    secure: process.env.EMAIL_SECURE === "true",
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
    },
});

export async function enviarEmail({ to, subject, html, bcc }) {
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
        throw new Error("Configuração de email indisponível.");
    }

    return mailer.sendMail({
        from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
        to,
        bcc,
        subject,
        html,
    });
}
