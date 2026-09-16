import { NextRequest, NextResponse } from "next/server";
import { getLogStats, getPrimaryUserId, getUserArchive } from "@/lib/db";
import { listProducts } from "@/lib/db/products";
import { chatText } from "@/lib/ai/providers";
import { resolveProviderModel } from "@/lib/ai/models";

export const runtime = "nodejs";

const SKIN_TYPES = ["中性", "干性", "油性", "混合性", "敏感性"] as const;
const BUDGETS = ["经济实惠", "适中", "高端", "奢华"] as const;

/**
 * POST /api/routine/suggestions — one-shot expert prompt (not the agent
 * loop; no tools involved). Body: { skin_type*, concerns*: string[], current_products?, budget*, provider?, model? }
 * Unlike the legacy version, the prompt is enriched with the user's real
 * archive profile, active products and 30-day log stats from the DB.
 */
export async function POST(req: NextRequest) {
  const userId = getPrimaryUserId();

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const skinType = typeof body.skin_type === "string" ? body.skin_type : "";
  if (!skinType || !(SKIN_TYPES as readonly string[]).includes(skinType)) {
    return NextResponse.json({ error: "skin_type is invalid" }, { status: 400 });
  }

  const concerns = Array.isArray(body.concerns)
    ? body.concerns.filter((c): c is string => typeof c === "string" && c.trim() !== "")
    : [];
  if (concerns.length === 0) {
    return NextResponse.json({ error: "at least one concern is required" }, { status: 400 });
  }

  const budget = typeof body.budget === "string" ? body.budget : "";
  if (!budget || !(BUDGETS as readonly string[]).includes(budget)) {
    return NextResponse.json({ error: "budget is invalid" }, { status: 400 });
  }

  const userProducts = typeof body.current_products === "string" ? body.current_products.trim() : "";

  // Context from the DB: archive profile, active products, 30-day stats
  const archive = getUserArchive(userId);
  const activeProducts = listProducts(userId, { activeOnly: true });
  const stats = getLogStats(30, userId);

  const profileLines: string[] = [];
  for (const [key, value] of Object.entries(archive)) {
    if (value === null || value === "" || (Array.isArray(value) && value.length === 0)) continue;
    profileLines.push(`- ${key}: ${Array.isArray(value) ? value.join("、") : String(value)}`);
  }

  const productList = activeProducts
    .map((p) => `${p.name}${p.brand ? `（${p.brand}）` : ""} [${p.category}]`)
    .join("；");

  const statLines: string[] = [];
  if (stats.log_count > 0) {
    if (stats.avg_redness !== null) statLines.push(`- 近30天平均泛红评分: ${stats.avg_redness.toFixed(1)} / 10`);
    if (stats.avg_acne !== null) statLines.push(`- 近30天平均痘痘数: ${stats.avg_acne.toFixed(1)}`);
    if (stats.avg_sleep !== null) statLines.push(`- 近30天平均睡眠: ${stats.avg_sleep.toFixed(1)} 小时`);
  }

  const prompt = `作为护肤专家，请提供一份个性化的护肤流程建议。

**客户档案：**
- 肤质：${skinType}
- 主要困扰：${concerns.join("、")}
- 预算水平：${budget}
${userProducts ? `- 目前在用的产品（用户自述）：${userProducts}\n` : ""}${productList ? `- 数据库中的在用产品：${productList}\n` : ""}${profileLines.length ? `\n**跨会话档案记录：**\n${profileLines.join("\n")}\n` : ""}${statLines.length ? `\n**近30天皮肤数据：**\n${statLines.join("\n")}\n` : ""}
**请提供：**
1. **早间流程**（分步骤，含产品类型建议）
2. **晚间流程**（分步骤，含产品类型建议）
3. **值得关注的成分**（针对上述困扰）
4. **应避免的成分**
5. **专家建议**（针对该肤质的注意事项）

请用清晰的标题和要点排版。推荐成分类别而非具体品牌。如果数据库中的现有产品适合，可以建议保留；如与客户困扰冲突，请指出。`;

  const { provider, model } = resolveProviderModel(
    typeof body.provider === "string" ? body.provider : undefined,
    typeof body.model === "string" ? body.model : undefined,
  );

  const result = await chatText(
    provider,
    model,
    { messages: [{ role: "user", content: prompt }] },
    120_000,
  );
  if (!result.ok) {
    return NextResponse.json(
      { error: `AI 调用失败（${result.error.kind}）: ${result.error.message}` },
      { status: 502 },
    );
  }

  return NextResponse.json({ suggestion: result.content });
}
