import { Router } from "express";
import { OAuth2Client } from "google-auth-library";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import crypto from "node:crypto";
import db from "../config/db.js";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { enviarEmail } from "../config/mailer.js";

const router = Router();

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const googleClient = new OAuth2Client();

// Gerar JWT
function gerarToken(user) {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET não está configurado.");
  }

  return jwt.sign(
    {
      util_id: user.util_id,
      email: user.email,
      role: user.role,
    },
    process.env.JWT_SECRET,
    {
      expiresIn: "1d",
    },
  );
}

async function associarGoogle(utilId, googleId) {
  try {
    const [resultado] = await db.query(
      "UPDATE utilizadores SET google_id = ? WHERE util_id = ? AND google_id IS NULL",
      [googleId, utilId],
    );

    if (resultado.affectedRows > 0) {
      return true;
    }

    const [users] = await db.query(
      "SELECT google_id FROM utilizadores WHERE util_id = ?",
      [utilId],
    );

    return users.length > 0 && users[0].google_id === googleId;
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return false;
    }

    throw error;
  }
}

router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (
      typeof email !== "string" ||
      !email ||
      typeof password !== "string" ||
      !password
    ) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Email e password são obrigatórios.",
      });
    }

    const [users] = await db.query(
      "SELECT * FROM utilizadores WHERE email = ?",
      [email],
    );

    if (users.length === 0) {
      return res.status(401).json({
        sucesso: false,
        mensagem: "Email ou password incorretos.",
      });
    }

    const user = users[0];

    if (!user.password) {
      return res.status(401).json({
        sucesso: false,
        mensagem: "Email ou password incorretos.",
      });
    }

    const passwordValida = await bcrypt.compare(password, user.password);

    if (!passwordValida) {
      return res.status(401).json({
        sucesso: false,
        mensagem: "Email ou password incorretos.",
      });
    }

    const token = gerarToken(user);

    return res.status(200).json({
      sucesso: true,
      mensagem: "Login efetuado com sucesso.",
      token,
      user: {
        id: user.util_id,
        nome: user.nome,
        email: user.email,
        telefone: user.telefone,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Erro no login:", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro interno do servidor.",
    });
  }
});
//criar conta
router.post("/registo", async (req, res) => {
  try {
    const { nome, email, telefone, password } = req.body;

    if (!nome || !email || !password) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Nome, email e password são obrigatórios.",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "A password deve ter pelo menos 8 caracteres.",
      });
    }

    const [usersExistentes] = await db.query(
      "SELECT util_id FROM utilizadores WHERE email = ?",
      [email],
    );

    if (usersExistentes.length > 0) {
      return res.status(409).json({
        sucesso: false,
        mensagem: "Este email já está registado.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const [resultado] = await db.query(
      `INSERT INTO utilizadores (nome, email, telefone, password, role)
       VALUES (?, ?, ?, ?, ?)`,
      [nome, email, telefone || null, passwordHash, "cliente"],
    );

    const user = {
      util_id: resultado.insertId,
      nome,
      email,
      telefone: telefone || null,
      role: "cliente",
    };

    const token = gerarToken(user);

    return res.status(201).json({
      sucesso: true,
      mensagem: "Registo efetuado com sucesso.",
      token,
      user,
    });
  } catch (error) {
    console.error("Erro no registo:", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro interno do servidor.",
    });
  }
});
//cria conta com o google
router.post("/google", async (req, res) => {
  const googleToken = req.body?.token;

  if (typeof googleToken !== "string" || !googleToken.trim()) {
    return res.status(400).json({
      sucesso: false,
      mensagem: "Token do Google é obrigatório.",
    });
  }

  if (!CLIENT_ID) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Configuração de autenticação Google indisponível.",
    });
  }

  let payload;

  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: googleToken,
      audience: CLIENT_ID,
    });

    payload = ticket.getPayload();
  } catch {
    return res.status(401).json({
      sucesso: false,
      mensagem: "Token do Google inválido ou expirado.",
    });
  }

  const email = typeof payload?.email === "string" ? payload.email.trim().toLowerCase() : "";
  const googleId = typeof payload?.sub === "string" ? payload.sub : "";
  const emailValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  if (!emailValido || payload.email_verified !== true || !googleId) {
    return res.status(401).json({
      sucesso: false,
      mensagem: "A conta Google não tem uma identidade e email válidos e verificados.",
    });
  }

  try {
    const [users] = await db.query(
      `SELECT util_id, nome, email, telefone, role
       FROM utilizadores
       WHERE google_id = ?`,
      [googleId],
    );

    let user = users[0];

    if (!user) {
      const [usersPorEmail] = await db.query(
        `SELECT util_id, nome, email, telefone, role, google_id
         FROM utilizadores
         WHERE email = ?`,
        [email],
      );

      user = usersPorEmail[0];

      if (user?.google_id && user.google_id !== googleId) {
        return res.status(409).json({
          sucesso: false,
          mensagem: "Este email já está associado a outra conta Google.",
        });
      }

      if (user) {
        if (!(await associarGoogle(user.util_id, googleId))) {
          return res.status(409).json({
            sucesso: false,
            mensagem: "Não foi possível associar esta conta Google.",
          });
        }

        user.google_id = googleId;
      } else {
        const nome =
          typeof payload.name === "string" && payload.name.trim()
            ? payload.name.trim()
            : email.split("@")[0];

        try {
          const [resultado] = await db.query(
            `INSERT INTO utilizadores (nome, email, telefone, password, role, google_id)
             VALUES (?, ?, NULL, NULL, ?, ?)`,
            [nome, email, "cliente", googleId],
          );

          user = {
            util_id: resultado.insertId,
            nome,
            email,
            telefone: null,
            role: "cliente",
            google_id: googleId,
          };
        } catch (error) {
          if (error.code !== "ER_DUP_ENTRY") {
            throw error;
          }

          const [usersExistentes] = await db.query(
            `SELECT util_id, nome, email, telefone, role, google_id
             FROM utilizadores
             WHERE google_id = ? OR email = ?`,
            [googleId, email],
          );

          if (
            usersExistentes.length !== 1 ||
            (usersExistentes[0].google_id &&
              usersExistentes[0].google_id !== googleId)
          ) {
            return res.status(409).json({
              sucesso: false,
              mensagem: "Não foi possível associar esta conta Google.",
            });
          }

          user = usersExistentes[0];

          if (!user.google_id) {
            if (!(await associarGoogle(user.util_id, googleId))) {
              return res.status(409).json({
                sucesso: false,
                mensagem: "Não foi possível associar esta conta Google.",
              });
            }

            user.google_id = googleId;
          }
        }
      }
    }

    return res.status(200).json({
      sucesso: true,
      mensagem: "Login com Google efetuado com sucesso.",
      token: gerarToken(user),
      user: {
        id: user.util_id,
        nome: user.nome,
        email: user.email,
        telefone: user.telefone,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Erro na autenticação Google:", error.message);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro interno do servidor.",
    });
  }
});
// esta rota serve para receber o user que esta atualmento logado na seessão
router.get("/me", authMiddleware, async (req, res) => {
  try {
    const [users] = await db.query(
      `SELECT util_id AS id, nome, email, telefone, role
       FROM utilizadores
       WHERE util_id = ?`,
      [req.user.util_id],
    );
    // verificar se algum user vem da db
    if (users.length === 0) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Utilizador não encontrado.",
      });
    }

    return res.status(200).json({
      sucesso: true,
      user: users[0],
    });
  } catch (error) {
    console.error("Erro ao obter perfil:", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro interno do servidor.",
    });
  }
});

router.put("/me", authMiddleware, async (req, res) => {
  try {
    const { nome, email, telefone } = req.body;

    if (!nome || !email) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Nome e email são obrigatórios.",
      });
    }

    const [usersExistentes] = await db.query(
      "SELECT util_id FROM utilizadores WHERE email = ? AND util_id != ?",
      [email, req.user.util_id],
    );

    if (usersExistentes.length > 0) {
      return res.status(409).json({
        sucesso: false,
        mensagem: "Este email já está associado a outra conta.",
      });
    }

    await db.query(
      `UPDATE utilizadores
       SET nome = ?, email = ?, telefone = ?
       WHERE util_id = ?`,
      [nome, email, telefone || null, req.user.util_id],
    );

    const [users] = await db.query(
      `SELECT util_id AS id, nome, email, telefone, role
       FROM utilizadores
       WHERE util_id = ?`,
      [req.user.util_id],
    );

    return res.status(200).json({
      sucesso: true,
      mensagem: "Perfil atualizado com sucesso.",
      user: users[0],
    });
  } catch (error) {
    console.error("Erro ao atualizar perfil:", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro interno do servidor.",
    });
  }
});
// atualizar password
router.put("/password", authMiddleware, async (req, res) => {
  try {
    const { passwordAtual, passwordNova } = req.body;

    if (
      typeof passwordAtual !== "string" ||
      !passwordAtual ||
      typeof passwordNova !== "string" ||
      !passwordNova
    ) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "A password atual e a nova password são obrigatórias.",
      });
    }

    if (passwordNova.length < 8) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "A nova password deve ter pelo menos 8 caracteres.",
      });
    }

    const [users] = await db.query("SELECT * FROM utilizadores WHERE util_id = ?", [
      req.user.util_id,
    ]);

    if (users.length === 0) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Utilizador não encontrado.",
      });
    }

    const user = users[0];

    if (!user.password) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Esta conta não tem password definida. Usa a recuperação de password.",
      });
    }

    const passwordValida = await bcrypt.compare(passwordAtual, user.password);

    if (!passwordValida) {
      return res.status(401).json({
        sucesso: false,
        mensagem: "A password atual está incorreta.",
      });
    }

    const passwordHash = await bcrypt.hash(passwordNova, 10);

    await db.query("UPDATE utilizadores SET password = ? WHERE util_id = ?", [
      passwordHash,
      req.user.util_id,
    ]);

    return res.status(200).json({
      sucesso: true,
      mensagem: "Password alterada com sucesso.",
    });
  } catch (error) {
    console.error("Erro ao alterar password:", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro interno do servidor.",
    });
  }
});
//esquecer pass email + html page
router.post("/forgot-password", async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const mensagem =
      "Se existir uma conta associada a este email, receberás instruções para recuperar a password.";

    if (!email) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Email obrigatório.",
      });
    }

    const [users] = await db.query(
      "SELECT util_id, email FROM utilizadores WHERE email = ?",
      [email],
    );

    if (users.length > 0) {
      const token = crypto.randomBytes(32).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
      const expiracao = new Date(Date.now() + 15 * 60 * 1000);

      await db.query(
        `UPDATE utilizadores
         SET reset_password_token = ?, reset_password_expira_em = ?
         WHERE util_id = ?`,
        [tokenHash, expiracao, users[0].util_id],
      );

      const frontendUrl = (process.env.FRONTEND_URL || "").split(",")[0].trim();
      const resetUrl = `${frontendUrl}/reset-password.html?token=${encodeURIComponent(token)}`;

      await enviarEmail({
        to: users[0].email,
        subject: "Recuperação de password - Pets & Companhia",
        html: `
          <h1>Recuperação de password</h1>
          <p>Recebemos um pedido para alterar a tua password.</p>
          <p><a href="${resetUrl}">Definir nova password</a></p>
          <p>Este link expira ao fim de 15 minutos.</p>
          <p>Se não fizeste este pedido, podes ignorar esta mensagem.</p>
        `,
      });
    }

    return res.status(200).json({
      sucesso: true,
      mensagem,
    });
  } catch (error) {
    console.error("Erro ao pedir recuperação de password:", error);
    return res.status(500).json({
      sucesso: false,
      mensagem: "Não foi possível processar o pedido.",
    });
  }
});

router.post("/reset-password/:token", async (req, res) => {
  try {
    const token = String(req.params.token || "");
    const password = req.body.password;

    if (!password || password.length < 8) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "A password deve ter pelo menos 8 caracteres.",
      });
    }

    if (!token) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Token inválido.",
      });
    }

    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const [users] = await db.query(
      `SELECT util_id
       FROM utilizadores
       WHERE reset_password_token = ?
         AND reset_password_expira_em > NOW()`,
      [tokenHash],
    );

    if (users.length === 0) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Token inválido ou expirado.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const [resultado] = await db.query(
      `UPDATE utilizadores
       SET password = ?,
           reset_password_token = NULL,
           reset_password_expira_em = NULL
       WHERE util_id = ?
         AND reset_password_token = ?
         AND reset_password_expira_em > NOW()`,
      [passwordHash, users[0].util_id, tokenHash],
    );

    if (resultado.affectedRows === 0) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Token inválido ou expirado.",
      });
    }

    return res.status(200).json({
      sucesso: true,
      mensagem: "Password atualizada com sucesso.",
    });
  } catch (error) {
    console.error("Erro ao redefinir password:", error);
    return res.status(500).json({
      sucesso: false,
      mensagem: "Não foi possível alterar a password.",
    });
  }
});

export default router;
