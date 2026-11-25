
import express from "express";
import db from "../config/db.js";

const router = express.Router();

router.get("/", async (req, res) => {
    try {
        const [marcacoes] = await db.query(
            `SELECT
                m.*,
                a.nome AS animal_nome,
                s.nome AS servico_nome,
                s.preco AS servico_preco,
                e.nome AS estado_nome
            FROM marcacoes m
            INNER JOIN animais a ON m.animal_id = a.animal_id
            INNER JOIN servicos s ON m.service_id = s.service_id
            INNER JOIN estados_marcacao e ON m.estado_id = e.estado_marc_id
            ORDER BY m.data_criacao DESC`
        );

        res.status(200).json({ marcacoes });

    } catch (error) {
        res.status(500).json({
            mensagem: "Erro ao procurar marcações.",
            erro: error.message
        });
    }
});

router.get("/:id", async (req, res) => {
    try {
        const { id } = req.params;

        const [marcacoes] = await db.query(
            `SELECT
                m.*,
                a.nome AS animal_nome,
                s.nome AS servico_nome,
                s.preco AS servico_preco,
                e.nome AS estado_nome
            FROM marcacoes m
            INNER JOIN animais a ON m.animal_id = a.animal_id
            INNER JOIN servicos s ON m.service_id = s.service_id
            INNER JOIN estados_marcacao e ON m.estado_id = e.estado_marc_id
            WHERE m.marc_id = ?`,
            [id]
        );

        if (marcacoes.length === 0) {
            return res.status(404).json({
                mensagem: "Marcação não encontrada."
            });
        }

        res.status(200).json({
            marcacao: marcacoes[0]
        });

    } catch (error) {
        res.status(500).json({
            mensagem: "Erro ao procurar marcação.",
            erro: error.message
        });
    }
});

router.post("/", async (req, res) => {
    try {
        const {
            util_id,
            animal_id,
            service_id,
            estado_id,
            data_inicio,
            data_fim,
            observacoes,
            plano
        } = req.body;

        if (
            !util_id ||
            !animal_id ||
            !service_id ||
            !estado_id ||
            !data_inicio ||
            !data_fim
        ) {
            return res.status(400).json({
                mensagem: "Preenche todos os campos obrigatórios."
            });
        }

        const [animais] = await db.query(
            "SELECT animal_id FROM animais WHERE animal_id = ? AND util_id = ?",
            [animal_id, util_id]
        );

        if (animais.length === 0) {
            return res.status(404).json({
                mensagem: "Animal não encontrado para este utilizador."
            });
        }

        const [servicos] = await db.query(
            "SELECT service_id FROM servicos WHERE service_id = ? AND ativo = TRUE",
            [service_id]
        );

        if (servicos.length === 0) {
            return res.status(404).json({
                mensagem: "Serviço não encontrado ou indisponível."
            });
        }

        const [resultado] = await db.query(
            `INSERT INTO marcacoes
                (animal_id, service_id, util_id, estado_id,
                 data_inicio, data_fim, observacoes, plano)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                animal_id,
                service_id,
                util_id,
                estado_id,
                data_inicio,
                data_fim,
                observacoes || null,
                plano || null
            ]
        );

        res.status(201).json({
            mensagem: "Marcação criada com sucesso!",
            marcacao_id: resultado.insertId
        });

    } catch (error) {
        res.status(500).json({
            mensagem: "Erro ao criar marcação.",
            erro: error.message
        });
    }
});

router.patch("/:id/cancelar", async (req, res) => {
    try {
        const { id } = req.params;

        const [resultado] = await db.query(
            "UPDATE marcacoes SET estado_id = 3 WHERE marc_id = ?",
            [id]
        );

        if (resultado.affectedRows === 0) {
            return res.status(404).json({
                mensagem: "Marcação não encontrada."
            });
        }

        res.status(200).json({
            mensagem: "Marcação cancelada com sucesso!"
        });

    } catch (error) {
        res.status(500).json({
            mensagem: "Erro ao cancelar marcação.",
            erro: error.message
        });
    }
});

export default router;
