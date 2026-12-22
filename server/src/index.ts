import path from "path";
import dotenv from "dotenv";

// Load .env from monorepo root or server directory
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config();

import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { publicRouter } from "./routes/public";
import { authRouter } from "./routes/auth";
import { googleRouter } from "./routes/google";
import { adminRouter } from "./routes/admin";

const app = express();
app.set("trust proxy", 1);
const PORT = Number(process.env.PORT || 5000);
const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";

app.use(helmet());
app.use(
  cors({
    origin: FRONTEND_URL,
    credentials: true,
  })
);
app.use(express.json());
app.use(cookieParser());

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "trainify-interview-server" });
});

app.use("/api/public", publicRouter);
app.use("/api/auth", authRouter);
app.use("/api/google", googleRouter);
app.use("/api/admin", adminRouter);

app.listen(PORT, () => {
  console.log(`Trainify Interview Server running on http://localhost:${PORT}`);
});
