
import express from "express";
import stripe from "../config/stripe.js";
import db from "../config/db.js";

const router = express.Router();

router.post("/", express.raw({ type: "application/json" }), async (req, res) => {
    const signature = req.headers["stripe-signature"];
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    if (!webhookSecret) {
        return res.status(500).json({
            sucesso: false,
            mensagem: "Configuração do webhook indisponível."
        });
    }

    let event;

    try {
        if (!stripe) {
            throw new Error("STRIPE_SECRET_KEY não está definida.");
        }

        event = stripe.webhooks.constructEvent(
            req.body,
            signature,
            webhookSecret
        );
    } catch (error) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "Assinatura do webhook inválida."
        });
    }

    try {
        if (
            event.type === "checkout.session.completed" ||
            event.type === "checkout.session.async_payment_succeeded"
        ) {
            const session = event.data.object;

            if (session.payment_status === "paid") {
                const paymentIntentId =
                    typeof session.payment_intent === "string"
                        ? session.payment_intent
                        : session.payment_intent?.id || null;

                await db.query(
                    `UPDATE pagamentos
                     SET stripe_payment_intent_id = ?,
                         data_pagamento = NOW()
                     WHERE stripe_session_id = ?
                     AND data_pagamento IS NULL`,
                    [paymentIntentId, session.id]
                );
            }
        }

        return res.status(200).json({
            recebido: true
        });

    } catch (error) {
        console.error("Erro no webhook Stripe:", error);

        return res.status(500).json({
            sucesso: false,
            mensagem: "Erro ao atualizar o pagamento."
        });
    }
});

export default router;
