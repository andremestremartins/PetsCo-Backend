
import express from "express";
import stripe from "../config/stripe.js";
import db from "../config/db.js";
import { authMiddleware } from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/checkout", authMiddleware, async (req, res) => {
    try {
        if (!stripe) {
            throw new Error("STRIPE_SECRET_KEY não está definida.");
        }

        const { marc_id } = req.body;

        if (!Number.isInteger(Number(marc_id)) || Number(marc_id) <= 0) {
            return res.status(400).json({
                sucesso: false,
                mensagem: "ID da marcação inválido."
            });
        }

        const [marcacoes] = await db.query(
            `SELECT
                m.marc_id,
                m.util_id,
                s.service_id,
                s.nome,
                s.descricao,
                s.preco
            FROM marcacoes m
            INNER JOIN servicos s ON m.service_id = s.service_id
            WHERE m.marc_id = ?
            AND m.util_id = ?
            AND s.ativo = TRUE`,
            [Number(marc_id), req.user.util_id]
        );

        if (marcacoes.length === 0) {
            return res.status(404).json({
                sucesso: false,
                mensagem: "Marcação não encontrada ou sem autorização."
            });
        }

        const marcacao = marcacoes[0];

        const valorCentimos = Math.round(
            Number(marcacao.preco) * 100
        );

        if (!Number.isSafeInteger(valorCentimos) || valorCentimos <= 0) {
            return res.status(400).json({
                sucesso: false,
                mensagem: "Valor do serviço inválido."
            });
        }

        const [pagamentos] = await db.query(
            `SELECT pagamento_id, data_pagamento
             FROM pagamentos
             WHERE marc_id = ?
             ORDER BY pagamento_id DESC
             LIMIT 1`,
            [marcacao.marc_id]
        );

        if (
            pagamentos.length > 0 &&
            pagamentos[0].data_pagamento !== null
        ) {
            return res.status(409).json({
                sucesso: false,
                mensagem: "Esta marcação já foi paga."
            });
        }

        const session = await stripe.checkout.sessions.create({
            payment_method_types: ["card"],
            mode: "payment",
            line_items: [
                {
                    price_data: {
                        currency: "eur",
                        product_data: {
                            name: marcacao.nome,
                            description: marcacao.descricao || undefined
                        },
                        unit_amount: valorCentimos
                    },
                    quantity: 1
                }
            ],
            metadata: {
                marc_id: String(marcacao.marc_id),
                util_id: String(marcacao.util_id)
            },
            success_url: `${process.env.FRONTEND_URL}/sucesso.html?session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${process.env.FRONTEND_URL}/cancelado.html`
        });

        if (pagamentos.length > 0) {
            await db.query(
                `UPDATE pagamentos
                 SET valor = ?,
                     stripe_session_id = ?,
                     stripe_payment_intent_id = NULL,
                     data_pagamento = NULL
                 WHERE pagamento_id = ?`,
                [
                    marcacao.preco,
                    session.id,
                    pagamentos[0].pagamento_id
                ]
            );
        } else {
            await db.query(
                `INSERT INTO pagamentos
                    (marc_id, valor, stripe_session_id)
                 VALUES (?, ?, ?)`,
                [
                    marcacao.marc_id,
                    marcacao.preco,
                    session.id
                ]
            );
        }

        return res.status(200).json({
            sucesso: true,
            mensagem: "Sessão de pagamento criada com sucesso.",
            url: session.url
        });

    } catch (error) {
        console.error("Erro Stripe:", error);

        return res.status(500).json({
            sucesso: false,
            mensagem: "Erro ao processar o pagamento."
        });
    }
});

export default router;
