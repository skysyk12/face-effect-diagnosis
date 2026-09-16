import { NextResponse } from "next/server";
import { AVAILABLE_MODELS, DEFAULT_PROVIDER, getDefaultModel } from "@/lib/ai/models";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    models: AVAILABLE_MODELS,
    defaults: { provider: DEFAULT_PROVIDER, model: getDefaultModel() },
  });
}
