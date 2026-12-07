import express from "express";
import db from "../config/db.js";
import { authMiddleware } from "../middleware/authMiddleware.js";

const router = express.Router();
router.use(authMiddleware);

router.get("/", async (req, res) => {
    try {
        const [denuncia] = await db.query(
            "SELECT * FROM denuncias WHERE util_id = ?",
            [req.user.util_id]
        );

        res.json({ denuncia });

    } catch (error) {
        res.status(500).json({
            mensagem: "Erro ao fazer a denuncia.",
            erro: error.message
        });
    }
});


router.get("/:id", async (req, res) => {
    try {
        const { id } = req.params;

        const [denuncia] = await db.query(
            "SELECT * FROM denuncias WHERE denuncia_id = ? AND util_id = ?",
            [id, req.user.util_id]
        );

        if (denuncia.length === 0) {
            return res.status(404).json({
                mensagem: "denuncia não encontrado."
            });
        }

        res.json({
            denuncia: denuncia[0]
        });

    } catch (error) {
        res.status(500).json({
            denuncia: "Erro ao fazer a denuncia.",
            erro: error.message
        });
    }
});


router.post("/", async (req, res) => {
    try {
        const {
            marc_id,
            categoria,
            assunto,
            descricao
        } = req.body;

        const [resultado] = await db.query(
            `INSERT INTO denuncias
           (util_id, marc_id, categoria, assunto, descricao, estado)
            VALUES (?, ?, ?, ?, ?, 'Pendente')`,
            [
                req.user.util_id,
                marc_id || null,
                categoria,
                assunto,
                descricao
                
            ]
    );

        res.status(201).json({
            mensagem: "Denuncia enviada!",
            denuncia_id: resultado.insertId
        });

    } catch (error) {
        res.status(500).json({
            mensagem: "Erro ao enviar a denuncia.",
            erro: error.message
        });
    }
});


router.put("/:id", async (req, res) => {
    try {
        const { marc_id, categoria, assunto, descricao } = req.body;
        const [denuncia] = await db.query(
            `UPDATE denuncias SET marc_id = ?, categoria = ?, assunto = ?, descricao = ?
             WHERE denuncia_id = ? AND util_id = ? AND estado = 'Pendente'`,
            [marc_id || null, categoria, assunto, descricao, req.params.id, req.user.util_id]
        );
        if (denuncia.affectedRows === 0) {
            return res.status(404).json({ mensagem: "Denúncia não encontrada ou já não pode ser alterada." });
        }
        return res.json({ sucesso: true, mensagem: "Denúncia atualizada com sucesso." });
    } catch (error) {
        return res.status(500).json({ sucesso: false, mensagem: "Erro ao atualizar a denúncia." });
    }
});


router.delete("/:id", async (req, res) => {
    try {
        const { id } = req.params;

        const [resultado] = await db.query(
            "DELETE FROM denuncias WHERE denuncia_id = ? AND util_id = ?",
            [id, req.user.util_id]
        );

        if (resultado.affectedRows === 0) {
            return res.status(404).json({
                mensagem: "Denúncia não encontrada."
            });
        }

        res.json({
            mensagem: `Denúncia com o ID ${id} apagada com sucesso!`
        });

    } catch (error) {
        res.status(500).json({
            mensagem: "Erro ao apagar denúncia.",
            erro: error.message
        });
    }
});

export default router;