import path from "node:path";
import { config as loadEnv } from "dotenv";
import type { NextConfig } from "next";

// Server-side model keys. The platform resets dotfiles between sessions, so the keys live in
// config/ai-keys.env. Real environment variables always win (dotenv never overrides them).
loadEnv({ path: path.join(process.cwd(), "config", "ai-keys.env"), quiet: true });

const nextConfig: NextConfig = {};

export default nextConfig;
