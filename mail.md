Sistema de emails com Nodemailer
Notas para continuar amanhã no VS Code.
1. Objetivo
Implementar duas funcionalidades num projeto Node.js:
1. Newsletter
   - Inscrever um endereço de email.
   - Guardar os subscritores no MySQL.
   - Enviar uma newsletter aos subscritores.
2. Recuperação de password
   - O utilizador pede um email de recuperação.
   - O backend gera um token aleatório.
   - O Nodemailer envia um link para uma página HTML.
   - O utilizador introduz uma nova password.
   - O backend valida o token e atualiza a password no MySQL.
2. Tecnologias e convenções
- Node.js
- Express
- Nodemailer
- MySQL com db pool e queries SQL
- HTML, CSS e JavaScript no frontend
- CommonJS: require() e module.exports
- Sem Mongoose, sem ORM, sem TypeScript e sem ES Modules
Importante: adaptar os exemplos ao ficheiro db pool que já existe
no projeto. Os exemplos abaixo assumem que db.query() devolve
[rows, fields], como acontece com mysql2/promise.
3. Instalação
Na pasta do projeto:
npm install express nodemailer dotenv mysql2 bcrypt
Se o projeto já tiver express, dotenv, mysql2 ou bcrypt, não é
necessário instalá-los novamente.
4. Estrutura sugerida
project/
│
├── config/
│   └── mailer.js
│
├── controllers/
│   ├── newsletterController.js
│   └── authController.js
│
├── routes/
│   ├── newsletterRoutes.js
│   └── authRoutes.js
│
├── database/
│   └── db.js              # usar o pool que já existe no projeto
│
├── public/                # ou a pasta usada pelo frontend
│   ├── reset-password.html
│   └── js/
│       └── reset-password.js
│
├── .env
├── .gitignore
└── server.js
Não é obrigatório reorganizar o projeto se já tiver outra estrutura. O
importante é manter os caminhos dos require() corretos.
5. Variáveis de ambiente
Exemplo de .env:
PORT=3000

EMAIL_USER=teuemail@gmail.com
EMAIL_PASS=app_password

FRONTEND_URL=http://localhost:5500
- EMAIL_USER: endereço que envia os emails.
- EMAIL_PASS: credencial de envio. Com Gmail, usar uma App Password,
  quando disponível, e não a password normal da conta.
- FRONTEND_URL: endereço onde a página HTML está a ser servida.
Adicionar .env ao .gitignore:
node_modules
.env
Nunca publicar credenciais no GitHub.
6. Configurar o Nodemailer
Ficheiro config/mailer.js:
const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

module.exports = transporter;
O transporter pode ser importado nos controllers:
const transporter = require("../config/mailer");
É possível verificar a configuração durante o desenvolvimento com
transporter.verify(), depois de carregar as variáveis de ambiente.
7. MySQL: tabelas e colunas
A tabela de newsletter pode ser criada assim:
CREATE TABLE newsletter (
    id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
A tabela de utilizadores já existe no projeto. Confirmar os nomes reais
das colunas antes de executar alterações:
DESCRIBE users;
Se a tabela se chamar users, a coluna de email email e a coluna de
password password, podem ser adicionadas as colunas de recuperação:
ALTER TABLE users
ADD COLUMN resetPasswordToken VARCHAR(64) NULL,
ADD COLUMN resetPasswordExpires DATETIME NULL;
Se os nomes forem diferentes, adaptar as queries. Não criar uma segunda
tabela de utilizadores.
8. Como funcionam as queries com pool
Exemplo com mysql2/promise:
const [rows] = await db.query(
    "SELECT id, email FROM users WHERE email = ?",
    [email]
);
- db.query() executa a query.
- ? é um placeholder para valores.
- O valor é passado no array seguinte, evitando concatenar diretamente
  dados recebidos do utilizador.
- rows contém os resultados.
Este formato depende de o pool ser compatível com Promises. Se o projeto
usar callbacks ou outro pacote, adaptar ao código existente.
9. Newsletter
9.1. Inscrever um email
A lógica do controller:
1. Receber email de req.body.
2. Validar o formato do email.
3. Verificar se já existe na tabela newsletter.
4. Inserir o email se ainda não estiver inscrito.
5. Responder ao frontend.
Query para verificar:
SELECT id FROM newsletter WHERE email = ?;
Query para inserir:
INSERT INTO newsletter (email) VALUES (?);
Exemplo simplificado de controllers/newsletterController.js:
const db = require("../database/db");

// Subscrever newsletter
exports.subscribe = async (req, res) => {
    try {
        const { email } = req.body;

        if (!email) {
            return res.status(400).json({
                message: "Email obrigatório"
            });
        }

        const [existing] = await db.query(
            "SELECT id FROM newsletter WHERE email = ?",
            [email]
        );

        if (existing.length > 0) {
            return res.status(409).json({
                message: "Email já inscrito"
            });
        }

        await db.query(
            "INSERT INTO newsletter (email) VALUES (?)",
            [email]
        );

        return res.status(201).json({
            message: "Inscrição realizada com sucesso!"
        });
    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: "Erro ao subscrever"
        });
    }
};
A restrição UNIQUE na base de dados continua a ser importante, mesmo
que o controller faça primeiro um SELECT, porque dois pedidos podem
acontecer ao mesmo tempo.
9.2. Enviar a newsletter
A ideia é ir buscar os subscritores e enviar a mensagem:
const db = require("../database/db");
const transporter = require("../config/mailer");

exports.sendNewsletter = async (req, res) => {
    try {
        const [subscribers] = await db.query(
            "SELECT email FROM newsletter"
        );

        if (subscribers.length === 0) {
            return res.status(400).json({
                message: "Não existem subscritores"
            });
        }

        const emails = subscribers.map(user => user.email);

        await transporter.sendMail({
            from: process.env.EMAIL_USER,
            bcc: emails,
            subject: "A nossa newsletter!",
            html: `
                <h1>Olá!</h1>
                <p>Temos novidades para ti!</p>
            `
        });

        return res.json({
            message: "Newsletter enviada!"
        });
    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: "Erro ao enviar newsletter"
        });
    }
};
bcc significa cópia oculta: os destinatários não veem os endereços uns
dos outros.

Para listas grandes, não enviar todos os destinatários num único email.
Usar envios em lotes ou um serviço/fila de email. A rota de envio deve
ser protegida para que apenas um administrador autorizado a possa
utilizar.

Também é necessário ter consentimento para enviar a newsletter e
disponibilizar uma forma de cancelar a subscrição.
9.3. Rotas da newsletter
Ficheiro routes/newsletterRoutes.js:
const express = require("express");
const router = express.Router();

const {
    subscribe,
    sendNewsletter
} = require("../controllers/newsletterController");

router.post("/subscribe", subscribe);

// Proteger esta rota com autenticação/autorização de administrador.
router.post("/send", sendNewsletter);

module.exports = router;
Endpoints:

  Método   Endpoint                      Objetivo
  POST     /api/newsletter/subscribe   Inscrever email
POST     /api/newsletter/send        Enviar newsletter (admin)
10. Recuperação de password
10.1. Fluxo geral
1. O utilizador introduz o email na página de recuperação.
2. O backend procura a conta.
3. Se existir, gera um token aleatório.
4. Guarda apenas o hash do token e a data de expiração no MySQL.
5. Envia um email com um link para a página HTML.
6. O utilizador abre o link e introduz uma nova password.
7. O frontend envia a password e o token ao backend.
8. O backend calcula novamente o hash do token e procura um registo
   válido.
9. O backend guarda a nova password com bcrypt e apaga o token.
A resposta ao pedido de recuperação deve ser genérica, para não revelar
se determinado email tem ou não conta.
10.2. Gerar o token e enviar o email
Exemplo de forgotPassword em controllers/authController.js:
const crypto = require("crypto");
const db = require("../database/db");
const transporter = require("../config/mailer");

exports.forgotPassword = async (req, res) => {
    try {
        const { email } = req.body;

        if (!email) {
            return res.status(400).json({
                message: "Email obrigatório"
            });
        }

        const [users] = await db.query(
            "SELECT id, email FROM users WHERE email = ?",
            [email]
        );

        const message =
            "Se a conta existir, receberás um email.";

        if (users.length === 0) {
            return res.json({ message });
        }

        const user = users[0];

        // Gerar token aleatório
        const token = crypto.randomBytes(32).toString("hex");

        // Guardar apenas o hash do token
        const hashedToken = crypto
            .createHash("sha256")
            .update(token)
            .digest("hex");

        // Validade de 15 minutos
        const expires = new Date(Date.now() + 15 * 60 * 1000);

        await db.query(
            `UPDATE users
             SET resetPasswordToken = ?,
                 resetPasswordExpires = ?
             WHERE id = ?`,
            [hashedToken, expires, user.id]
        );

        // Link para a página HTML do frontend
        const resetUrl =
            `${process.env.FRONTEND_URL}/reset-password.html?token=${token}`;

        await transporter.sendMail({
            from: process.env.EMAIL_USER,
            to: user.email,
            subject: "Recuperação de password",
            html: `
                <h1>Recuperar password</h1>
                <p>Recebemos um pedido para redefinir a tua password.</p>
                <p>
                    <a href="${resetUrl}">Redefinir password</a>
                </p>
                <p>Este link expira em 15 minutos.</p>
                <p>Se não fizeste este pedido, ignora este email.</p>
            `
        });

        return res.json({ message });
    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: "Erro ao processar o pedido"
        });
    }
};
Atenção: este exemplo pressupõe que a tabela se chama users e que
as colunas são id, email, resetPasswordToken e
resetPasswordExpires. Confirmar os nomes no projeto.
10.3. O que significa o link?
Esta linha:
const resetUrl =
    `${process.env.FRONTEND_URL}/reset-password.html?token=${token}`;
Monta o endereço da página que o utilizador vai abrir.

Se o .env tiver:
FRONTEND_URL=http://localhost:5500
O link será semelhante a:
http://localhost:5500/reset-password.html?token=TOKEN_GERADO
- http://localhost:5500: endereço do frontend.
- reset-password.html: página HTML que foi criada.
- ?token=...: token que permite ao backend identificar e validar o
  pedido.
O Nodemailer não cria a página. Apenas envia o link para a página
HTML existente.

O endereço do frontend não é necessariamente o endereço do backend
Express. O frontend e o backend podem correr em portas diferentes.
10.4. Criar a página HTML
Criar reset-password.html na pasta servida pelo frontend:
<!DOCTYPE html>
<html lang="pt">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Redefinir password</title>
</head>
<body>
    <h1>Redefinir password</h1>

    <form id="resetForm">
        <input
            type="password"
            id="password"
            placeholder="Nova password"
            required
            minlength="12"
        >

        <button type="submit">Alterar password</button>
    </form>

    <p id="message"></p>

    <script src="js/reset-password.js"></script>
</body>
</html>
Adicionar CSS à página como em qualquer outra página HTML do projeto.
10.5. Obter o token no JavaScript
Criar js/reset-password.js:
const form = document.getElementById("resetForm");
const message = document.getElementById("message");

// Ler o token da query string do URL
const params = new URLSearchParams(window.location.search);
const token = params.get("token");

form.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!token) {
        message.textContent = "Link inválido ou sem token.";
        return;
    }

    const password = document.getElementById("password").value;

    try {
        const response = await fetch(
            `http://localhost:3000/api/auth/reset-password/${encodeURIComponent(token)}`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ password })
            }
        );

        const data = await response.json();
        message.textContent = data.message;
    } catch (error) {
        console.error(error);
        message.textContent = "Erro ao comunicar com o servidor.";
    }
});
URLSearchParams lê os parâmetros depois do ?.

Por exemplo, num endereço:
reset-password.html?token=abc123
A expressão:
params.get("token");
devolve:
abc123
10.6. Porque é que precisamos do token?
O token prova que a pessoa que abriu o link tem acesso ao email de
recuperação. O backend valida o token antes de permitir a alteração da
password.

Não basta esconder a página ou mostrar o formulário. A validação tem
sempre de acontecer no backend.
10.7. Redefinir a password no backend
Adicionar ao mesmo controllers/authController.js:
const crypto = require("crypto");
const bcrypt = require("bcrypt");
const db = require("../database/db");

exports.resetPassword = async (req, res) => {
    try {
        const { token } = req.params;
        const { password } = req.body;

        if (!password || password.length < 12) {
            return res.status(400).json({
                message: "A password deve ter pelo menos 12 caracteres"
            });
        }

        const hashedToken = crypto
            .createHash("sha256")
            .update(token)
            .digest("hex");

        const [users] = await db.query(
            `SELECT id
             FROM users
             WHERE resetPasswordToken = ?
               AND resetPasswordExpires > NOW()`,
            [hashedToken]
        );

        if (users.length === 0) {
            return res.status(400).json({
                message: "Token inválido ou expirado"
            });
        }

        const user = users[0];

        // Criar hash da nova password
        const hashedPassword = await bcrypt.hash(password, 12);

        // Atualizar password e invalidar o token
        await db.query(
            `UPDATE users
             SET password = ?,
                 resetPasswordToken = NULL,
                 resetPasswordExpires = NULL
             WHERE id = ?`,
            [hashedPassword, user.id]
        );

        return res.json({
            message: "Password atualizada com sucesso!"
        });
    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: "Erro ao redefinir password"
        });
    }
};
Importante: confirmar que o sistema de login já compara passwords
com bcrypt. Se o projeto usa outro método de hash, é necessário manter
compatibilidade ou fazer uma migração adequada.

Para maior robustez, a validação do token e a atualização devem ser
feitas de forma atómica, por exemplo, numa transação ou num UPDATE
condicionado pelo hash e pela validade. Assim, dois pedidos simultâneos
não conseguem reutilizar o mesmo token.
11. Rotas de autenticação
Ficheiro routes/authRoutes.js:
const express = require("express");
const router = express.Router();

const {
    forgotPassword,
    resetPassword
} = require("../controllers/authController");

router.post("/forgot-password", forgotPassword);
router.post("/reset-password/:token", resetPassword);

module.exports = router;
Endpoints:
  Método                  Endpoint                            Objetivo
  POST                    /api/auth/forgot-password         Pedir email de
recuperação
POST                    /api/auth/reset-password/:token   Validar token e alterar
password
12. Ligar as rotas ao Express
No server.js, depois de carregar o .env:
require("dotenv").config();

const express = require("express");
const app = express();

app.use(express.json());

app.use("/api/newsletter", require("./routes/newsletterRoutes"));
app.use("/api/auth", require("./routes/authRoutes"));

app.listen(process.env.PORT || 3000, () => {
    console.log("Servidor iniciado");
});
Se já existir um server.js, acrescentar apenas os app.use()
necessários. Não criar um segundo servidor.

Se o frontend estiver noutra origem/porta, configurar CORS no backend
para permitir apenas a origem do frontend.
13. Alternativa de routing sem query string
Também se pode colocar o token no caminho:
http://localhost:5500/reset-password/TOKEN
Nesse caso, o JavaScript pode obter o token com:
const token = window.location.pathname.split("/").pop();
E o link no backend seria:
const resetUrl =
    `${process.env.FRONTEND_URL}/reset-password/${token}`;
Para um projeto simples com ficheiros HTML estáticos, a opção com query
string é normalmente mais fácil:
reset-password.html?token=TOKEN
Não é obrigatório instalar uma biblioteca de routing no frontend para
usar esta opção.
14. Testar com Postman
Teste A --- Subscrever newsletter
POST http://localhost:3000/api/newsletter/subscribe
Content-Type: application/json
Body:
{
    "email": "teste@gmail.com"
}
Teste B --- Pedir recuperação
POST http://localhost:3000/api/auth/forgot-password
Content-Type: application/json
Body:
{
    "email": "utilizador-que-existe@gmail.com"
}
Se a conta existir, deve chegar um email com o link.
Teste C --- Redefinir password
Usar o token recebido no link:
POST http://localhost:3000/api/auth/reset-password/TOKEN
Content-Type: application/json
Body:
{
    "password": "UmaPasswordNova123!"
}
Teste D --- Enviar newsletter
POST http://localhost:3000/api/newsletter/send
Esta rota deve estar protegida por autenticação/autorização de
administrador antes de ser usada num ambiente real.
15. Segurança e detalhes a não esquecer
- Nunca guardar passwords em texto simples. Usar bcrypt ou o mecanismo
  seguro já adotado pelo projeto.
- Guardar na base de dados apenas o hash do token de recuperação.
- Fazer o token expirar e invalidá-lo depois de usado.
- Limitar a frequência dos pedidos de recuperação e de envio de
  emails.
- Responder de forma genérica ao pedido de recuperação, para não
  revelar se um email está registado.
- Proteger a rota que envia newsletters.
- Só enviar newsletters a pessoas que deram consentimento.
- Incluir uma forma de cancelar a subscrição.
- Usar HTTPS em produção.
- Não colocar credenciais no código nem no Git.
- Evitar registar tokens e passwords nos logs.
- Validar os dados no backend, mesmo que também sejam validados no
  frontend.
- Configurar CORS se frontend e backend estiverem em origens
  diferentes.
16. Plano para continuar amanhã
- [ ] Verificar o db pool existente e confirmar se usa
  mysql2/promise.
- [ ] Executar DESCRIBE users; e confirmar os nomes das colunas.
- [ ] Criar a tabela newsletter.
- [ ] Adicionar as colunas de recuperação à tabela de utilizadores, se
  ainda não existirem.
- [ ] Configurar as variáveis do Nodemailer no .env.
- [ ] Criar e testar config/mailer.js.
- [ ] Implementar a inscrição na newsletter.
- [ ] Testar a inscrição no Postman e confirmar o registo no MySQL.
- [ ] Implementar o envio da newsletter e protegê-lo.
- [ ] Implementar o pedido de recuperação.
- [ ] Criar reset-password.html e o respetivo JavaScript.
- [ ] Implementar a validação do token e a atualização da password.
- [ ] Testar o fluxo completo com um email de teste.
17. Informação que falta confirmar no projeto
Antes de copiar os exemplos, confirmar:
1. O caminho e o conteúdo do ficheiro onde está criado o db pool.
2. O nome real da tabela de utilizadores.
3. Os nomes reais das colunas de ID, email e password.
4. Se a password atual já é guardada com bcrypt.
5. O endereço/porta em que o frontend HTML está a correr.
6. O endereço/porta do backend Express.
Objetivo: adaptar os exemplos à estrutura que já existe, sem criar
uma arquitetura nova nem alterar desnecessariamente o projeto.