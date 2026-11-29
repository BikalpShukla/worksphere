import express from "express";
import cors from "cors";
import helmet from "helmet";

import { env } from "./config/env";
import apiRoutes from "./routes";
import { notFoundMiddleware } from "./middlewares/notFound.middleware";
import { errorMiddleware } from "./middlewares/error.middleware";

const app = express();

// Disable Express framework identification
app.disable("x-powered-by");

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

// Versioned API routes
app.use("/api/v1", apiRoutes);

// Handle unmatched routes
app.use(notFoundMiddleware);

// Centralized error handling
app.use(errorMiddleware);

export default app;