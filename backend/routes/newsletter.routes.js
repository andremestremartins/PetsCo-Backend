import express from "express";
import db from "../config/db.js";
import { enviarEmail } from "../config/mailer.js";
import { authMiddleware, adminMiddleware } from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/subscribe", async (req, res) => {
    try {
        const email = String(req.body.email || "").trim().toLowerCase();

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 100) {
            return res.status(400).json({
                sucesso: false,
                mensagem: "Introduz um endereço de email válido.",
            });
        }

        await db.query(
            `INSERT INTO newsletter (email)
             VALUES (?)
             ON DUPLICATE KEY UPDATE ativo = TRUE`,
            [email],
        );

        return res.status(201).json({
            sucesso: true,
            mensagem: "Inscrição na newsletter efetuada.",
        });
    } catch (error) {
        console.error("Erro ao subscrever newsletter:", error);
        return res.status(500).json({
            sucesso: false,
            mensagem: "Não foi possível efetuar a inscrição.",
        });
    }
});

router.post("/unsubscribe", async (req, res) => {
    const email = String(req.body.email || "").trim().toLowerCase();

    if (!email) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Email obrigatório.",
        });
    }

    await db.query(
        "UPDATE newsletter SET ativo = FALSE WHERE email = ?",
        [email],
    );

    return res.status(200).json({
        sucesso: true,
        mensagem: "Inscrição cancelada.",
    });
});

router.post("/send", authMiddleware, adminMiddleware, async (req, res) => {
    try {
        const { assunto, mensagem } = req.body;

        if (!assunto || !mensagem) {
            return res.status(400).json({
                sucesso: false,
                mensagem: "Assunto e mensagem são obrigatórios.",
            });
        }

        const [subscritores] = await db.query(
            "SELECT email FROM newsletter WHERE ativo = TRUE",
        );

        if (subscritores.length === 0) {
            return res.status(400).json({
                sucesso: false,
                mensagem: "Não existem subscritores ativos.",
            });
        }

        await enviarEmail({
            bcc: subscritores.map((subscritor) => subscritor.email),
            subject: assunto,
            html: mensagem,
        });

        return res.status(200).json({
            sucesso: true,
            mensagem: "Newsletter enviada.",
        });
    } catch (error) {
        console.error("Erro ao enviar newsletter:", error);
        return res.status(500).json({
            sucesso: false,
            mensagem: "Não foi possível enviar a newsletter.",
        });
    }
});

export default router;
