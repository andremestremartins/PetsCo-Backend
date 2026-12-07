# Email no Pets & Companhia

O backend usa Nodemailer para recuperar passwords e enviar a newsletter.

## Configuração

No ficheiro `backend/.env`, configura:

```env
PORT=3000
JWT_SECRET=uma_chave_longa
FRONTEND_URL=http://localhost:5500

DB_HOST=localhost
DB_USER=root
DB_PASSWORD=
DB_NAME=petsco

EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_SECURE=false
EMAIL_USER=o-teu-email@gmail.com
EMAIL_PASS=app-password
EMAIL_FROM=Pets & Companhia <o-teu-email@gmail.com>
```

Não uses a password normal da conta do Gmail. Cria uma App Password na conta Google.

Instalação:

```bash
cd backend
npm install
npm start
```

## Base de dados

Executa `backend/sql.sql`. Além das tabelas principais, o SQL cria:

- `newsletter`, com o email dos subscritores e o estado da inscrição;
- `reset_password_token` em `utilizadores`;
- `reset_password_expira_em` em `utilizadores`.

O token enviado por email não é guardado diretamente. O backend guarda apenas o respetivo hash SHA-256.

## Newsletter

Inscrever um email:

```text
POST /api/newsletter/subscribe
Content-Type: application/json

{
  "email": "cliente@example.com"
}
```

Cancelar a inscrição:

```text
POST /api/newsletter/unsubscribe
Content-Type: application/json

{
  "email": "cliente@example.com"
}
```

Enviar a newsletter como administrador:

```text
POST /api/newsletter/send
Authorization: Bearer <token-admin>
Content-Type: application/json

{
  "assunto": "Novidades da PetsCo",
  "mensagem": "<h1>Novidades</h1><p>Já disponível no nosso website.</p>"
}
```

Os destinatários são colocados em cópia oculta. Para listas grandes, o envio deve ser feito em lotes ou através de uma fila.

## Recuperação de password

Pedir recuperação:

```text
POST /api/auth/forgot-password
Content-Type: application/json

{
  "email": "cliente@example.com"
}
```

A resposta não confirma se o email existe na base de dados. Quando existe uma conta, o backend envia um link válido durante 15 minutos.

O link usa esta página do frontend:

```text
FRONTEND_URL/reset-password.html?token=TOKEN
```

O frontend deve ler o token do query string e enviá-lo ao backend:

```text
POST /api/auth/reset-password/TOKEN
Content-Type: application/json

{
  "password": "nova-password"
}
```

A password nova deve ter pelo menos 8 caracteres. Depois de usada, o token é invalidado.

## Segurança

- Não guardar credenciais no código nem no repositório.
- Mantener `.env` no `.gitignore`.
- Usar HTTPS em produção.
- Proteger as rotas administrativas.
- Validar os dados no backend.
- Não publicar tokens ou passwords nos logs.
