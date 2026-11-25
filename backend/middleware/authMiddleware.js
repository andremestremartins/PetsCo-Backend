
import jwt from "jsonwebtoken";

export function authMiddleware(req, res, next) {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).json({
                sucesso: false,
                mensagem: "Token não fornecido.",
            });
        }

        if (!process.env.JWT_SECRET) {
            return res.status(500).json({
                sucesso: false,
                mensagem: "Configuração de autenticação indisponível.",
            });
        }

        const token = authHeader.split(" ")[1];
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        if (!decoded.util_id) {
            return res.status(401).json({
                sucesso: false,
                mensagem: "Token inválido.",
            });
        }

        req.user = decoded;
        next();
    } catch (error) {
        return res.status(401).json({
            sucesso: false,
            mensagem: "Token inválido ou expirado.",
        });
    }
}

export function adminMiddleware(req, res, next) {
    if (!req.user || req.user.role !== "admin") {
        return res.status(403).json({
            sucesso: false,
            mensagem: "Acesso proibido. Apenas administradores.",
        });
    }

    next();
}
