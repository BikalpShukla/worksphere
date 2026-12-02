import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";

import { env } from "./config/env";
import apiRoutes from "./routes";
import { notFoundMiddleware } from "./middlewares/notFound.middleware";
import { errorMiddleware } from "./middlewares/error.middleware";

const app = express();

// Disable Express framework identification
app.disable("x-powered-by");

// Prevent caching of authentication responses
app.use("/api/v1/auth", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  next();
});

// Security headers
app.use(helmet());

// Cross-Origin Resource Sharing
app.use(
  cors({
    origin: env.CORS_ORIGIN,
    credentials: true,
  })
);

// Request body parsers
app.use(express.json({ limit: "1mb" }));

app.use(
  express.urlencoded({
    extended: false,
    limit: "1mb",
  })
);

// Cookie parser
app.use(cookieParser());

// Versioned API routes
app.use("/api/v1", apiRoutes);

// Handle unmatched routes
app.use(notFoundMiddleware);

// Centralized error handling
app.use(errorMiddleware);

export default app;