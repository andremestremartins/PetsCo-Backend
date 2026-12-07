
import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";

import animaisRoutes from "./routes/animais.routes.js";
import authRoutes from "./routes/auth.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import servicosRoutes from "./routes/servicos.routes.js";
import denunciasRoutes from "./routes/denuncias.routes.js";
import marcacoesRoutes from "./routes/marcacoes.routes.js";
import notificacoesRoutes from "./routes/notificacoes.routes.js";
import avaliacoesRoutes from "./routes/avaliacoes.route.js";
import pagamentosRoutes from "./routes/pagamentos.routes.js";
import stripeWebhookRoutes from "./routes/stripeWebhook.routes.js";
import newsletterRoutes from "./routes/newsletter.routes.js";

const app = express();

app.use(helmet({
    crossOriginResourcePolicy: false,
}));

app.use(cors({
    origin: process.env.FRONTEND_URL?.split(",").map((value) => value.trim()),
    credentials: true,
}));

app.use(rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: "draft-7",
    legacyHeaders: false,
}));

app.use("/api/stripe/webhook", stripeWebhookRoutes);

app.use(express.json());

app.get("/", (req, res) => {
    res.status(200).json({
        success: true,
        name: "PetsCo",
        message: "API PetsCo em funcionamento."
    });
});

app.use("/api/animais", animaisRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/servicos", servicosRoutes);
app.use("/api/denuncias", denunciasRoutes);
app.use("/api/marcacoes", marcacoesRoutes);
app.use("/api/avaliacoes", avaliacoesRoutes);
app.use("/api/notificacoes", notificacoesRoutes);
app.use("/api/pagamentos", pagamentosRoutes);
app.use("/api/newsletter", newsletterRoutes);

app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "Rota não encontrada."
    });
});



const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Servidor PetsCo iniciado na porta ${PORT}`);
});
