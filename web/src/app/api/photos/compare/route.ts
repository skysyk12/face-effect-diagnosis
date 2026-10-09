import { NextRequest, NextResponse } from "next/server";
import { getPhotoById, getPrimaryUserId } from "@/lib/db";
import { getComparison, listComparisons } from "@/lib/db/comparisons";
import { runPhotoComparison } from "@/lib/compare";
import { resolveProviderModel } from "@/lib/ai/models";

export const runtime = "nodejs";

function withPhotoMeta(c: ReturnType<typeof getComparison>) {
  if (!c) return null;
  const before = getPhotoById(c.before_photo_id);
  const after = getPhotoById(c.after_photo_id);
  return {
    ...c,
    before: { photo_id: c.before_photo_id, date: before?.log_date ?? null },
    after: { photo_id: c.after_photo_id, date: after?.log_date ?? null },
  };
}

/**
 * GET /api/photos/compare — 带 before/after 参数查缓存（未对比过返回
 * comparison:null，供"✨ AI 对比分析"按钮区分"查看/生成"）；无参数则列最近对比。
 */
export async function GET(req: NextRequest) {
  const userId = getPrimaryUserId();
  const before = Number(req.nextUrl.searchParams.get("before"));
  const after = Number(req.nextUrl.searchParams.get("after"));

  if (Number.isInteger(before) && before > 0 && Number.isInteger(after) && after > 0) {
    return NextResponse.json({ comparison: withPhotoMeta(getComparison(userId, before, after)) });
  }
  return NextResponse.json({
    comparisons: listComparisons(userId).map(withPhotoMeta),
  });
}

/**
 * POST /api/photos/compare — 非 agent loop 的一次性对比（复制
 * routine/suggestions 模式）。Body: { before_photo_id*, after_photo_id*,
 * refresh?, provider?, model? }。缓存命中直接返回。
 */
export async function POST(req: NextRequest) {
  const userId = getPrimaryUserId();

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const beforeId = Number(body.before_photo_id);
  const afterId = Number(body.after_photo_id);
  if (!Number.isInteger(beforeId) || beforeId <= 0 || !Number.isInteger(afterId) || afterId <= 0) {
    return NextResponse.json({ error: "before_photo_id / after_photo_id is invalid" }, { status: 400 });
  }

  const { provider, model } = resolveProviderModel(
    typeof body.provider === "string" ? body.provider : undefined,
    typeof body.model === "string" ? body.model : undefined,
  );

  const run = await runPhotoComparison({
    userId,
    beforePhotoId: beforeId,
    afterPhotoId: afterId,
    provider,
    model,
    refresh: body.refresh === true,
  });

  if (!run.ok) {
    return NextResponse.json(
      { error: run.error, visionUnsupported: run.visionUnsupported === true },
      { status: run.visionUnsupported ? 400 : 502 },
    );
  }
  return NextResponse.json({ comparison: withPhotoMeta(run.comparison), cached: run.cached });
}
