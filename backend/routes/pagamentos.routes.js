
import express from 'express';

import stripe from '../config/stripe.js';
import db from '../config/database.js';

const router = express.Router();

router.post('/checkout', async (req, res) => {
    try {
        const { servico_id } = req.body;

        if (!Number.isInteger(Number(servico_id)) || Number(servico_id) <= 0) {
            return res.status(400).json({
                success: false,
                message: 'ID do serviço inválido.'
            });
        }

        const [servicos] = await db.execute(
            `SELECT servico_id, nome, descricao, preco,
                    ROUND(preco * 100) AS preco_centimos
             FROM servicos
             WHERE servico_id = ? AND ativo = TRUE`,
            [Number(servico_id)]
        );

        if (servicos.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Serviço não encontrado ou indisponível.'
            });
        }

        const servico = servicos[0];

        const session = await stripe.checkout.sessions.create({
            payment_method_types: ['card'],
            mode: 'payment',

            line_items: [
                {
                    price_data: {
                        currency: 'eur',
                        product_data: {
                            name: servico.nome,
                            description: servico.descricao || undefined
                        },
                        unit_amount: Number(servico.preco_centimos)
                    },
                    quantity: 1
                }
            ],

            metadata: {
                servico_id: String(servico.servico_id)
            },

            success_url: `${process.env.FRONTEND_URL}/sucesso.php?session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${process.env.FRONTEND_URL}/cancelado.php`
        });

        res.status(200).json({
            success: true,
            message: 'Sessão de pagamento criada.',
            url: session.url
        });

    } catch (error) {
        console.error('Erro Stripe:', error);

        res.status(500).json({
            success: false,
            message: 'Erro ao processar o pagamento.'
        });
    }
});

export default router;
