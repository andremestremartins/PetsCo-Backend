
import Stripe from "stripe";
import dotenv from "dotenv";

dotenv.config();

if (!process.env.STRIPE_SECRET_KEY) {
    throw new Error("STRIPE_SECRET_KEY não está definida no ficheiro .env");
}

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

export default stripe;
