
import express from "express";
import db from "../config/db.js";
import { authMiddleware } from "../middleware/authMiddleware.js";

const router = express.Router();
router.use(authMiddleware);

router.get("/", async (req, res) => {
    try {
        const [animais] = await db.query(
            "SELECT * FROM animais WHERE util_id = ?",
            [req.user.util_id],
        );
        return res.status(200).json({ sucesso: true, animais });
    } catch (error) {
        return res.status(500).json({ sucesso: false, mensagem: "Erro ao procurar animais." });
    }
});

router.get("/:id", async (req, res) => {
    try {
        const [animais] = await db.query(
            "SELECT * FROM animais WHERE animal_id = ? AND util_id = ?",
            [req.params.id, req.user.util_id],
        );
        if (animais.length === 0) {
            return res.status(404).json({ sucesso: false, mensagem: "Animal não encontrado." });
        }
        return res.status(200).json({ sucesso: true, animal: animais[0] });
    } catch (error) {
        return res.status(500).json({ sucesso: false, mensagem: "Erro ao procurar o animal." });
    }
});

router.post("/", async (req, res) => {
    try {
        const { nome, fotografia, especie, raca, data_nascimento, sexo, peso, informacoes } = req.body;
        if (!nome || !especie) {
            return res.status(400).json({ sucesso: false, mensagem: "Nome e espécie são obrigatórios." });
        }
        const [resultado] = await db.query(
            `INSERT INTO animais
             (util_id, nome, fotografia, especie, raca, data_nascimento, sexo, peso, informacoes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [req.user.util_id, nome, fotografia || null, especie, raca || null,
             data_nascimento || null, sexo || null, peso || null, informacoes || null],
        );
        return res.status(201).json({
            sucesso: true,
            mensagem: "Animal criado com sucesso.",
            animal_id: resultado.insertId,
        });
    } catch (error) {
        return res.status(500).json({ sucesso: false, mensagem: "Erro ao criar o animal." });
    }
});

router.put("/:id", async (req, res) => {
    try {
        const { nome, fotografia, especie, raca, data_nascimento, sexo, peso, informacoes } = req.body;
        const [resultado] = await db.query(
            `UPDATE animais SET nome = ?, fotografia = ?, especie = ?, raca = ?,
             data_nascimento = ?, sexo = ?, peso = ?, informacoes = ?
             WHERE animal_id = ? AND util_id = ?`,
            [nome, fotografia || null, especie, raca || null, data_nascimento || null,
             sexo || null, peso || null, informacoes || null, req.params.id, req.user.util_id],
        );
        if (resultado.affectedRows === 0) {
            return res.status(404).json({ sucesso: false, mensagem: "Animal não encontrado." });
        }
        return res.status(200).json({ sucesso: true, mensagem: "Animal atualizado com sucesso." });
    } catch (error) {
        return res.status(500).json({ sucesso: false, mensagem: "Erro ao atualizar o animal." });
    }
});

router.delete("/:id", async (req, res) => {
    try {
        const [resultado] = await db.query(
            "DELETE FROM animais WHERE animal_id = ? AND util_id = ?",
            [req.params.id, req.user.util_id],
        );
        if (resultado.affectedRows === 0) {
            return res.status(404).json({ sucesso: false, mensagem: "Animal não encontrado." });
        }
        return res.status(200).json({ sucesso: true, mensagem: "Animal removido com sucesso." });
    } catch (error) {
        return res.status(500).json({ sucesso: false, mensagem: "Erro ao remover o animal." });
    }
});

export default router;
