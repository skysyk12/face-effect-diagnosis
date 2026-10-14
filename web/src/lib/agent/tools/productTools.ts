import { z } from "zod";
import { createProduct, listProducts, updateProduct } from "@/lib/db/products";
import { PRODUCT_CATEGORIES } from "@/lib/constants";
import { dateSchema, defineTool } from "./registry";

/** Product read/write tools — the chat agent manages the user's skincare shelf. */

export const listProductsTool = defineTool({
  name: "list_products",
  description:
    "查询用户的护肤产品清单（名称、品牌、类别、是否在用、开始使用日期）。用户问“我在用什么产品/有没有某类产品”时调用；推荐护肤建议前也应先了解在用产品。",
  inputSchema: z.object({
    active_only: z.boolean().optional().describe("只看正在使用的产品，默认全部"),
  }),
  execute: async (input, ctx) => {
    const products = listProducts(ctx.userId, { activeOnly: input.active_only ?? false });
    const active = products.filter((p) => p.is_active).length;
    return {
      result: {
        total: products.length,
        active,
        products: products.map((p) => ({
          name: p.name,
          brand: p.brand,
          category: p.category,
          is_active: p.is_active,
          date_started: p.date_started,
          notes: p.notes,
        })),
      },
      display: `已查看产品清单（共 ${products.length} 个，在用 ${active} 个）`,
    };
  },
});

export const saveProductTool = defineTool({
  name: "save_product",
  description:
    "把一件护肤产品录入产品库（或更新已有产品）。用户告诉你TA在用的产品（名称/品牌/类别/成分/备注）时调用。必须先 list_products 查重：已有同名产品且只是补充信息时传 product_id 更新，否则创建。类别必须用规范值之一。",
  inputSchema: z.object({
    product_id: z.number().int().positive().optional().describe("更新已有产品时传其 id（来自 list_products）；省略则新建"),
    name: z.string().min(1).optional().describe("产品全名（新建时必填）"),
    brand: z.string().optional().describe("品牌"),
    category: z.enum(PRODUCT_CATEGORIES).optional().describe("类别规范值（新建时必填）"),
    date_started: dateSchema.optional().describe("开始使用日期"),
    ingredients: z.string().optional().describe("成分表（用户提供的原文）"),
    notes: z.string().optional().describe("备注（用法/注意事项/医嘱等）"),
    is_active: z.boolean().optional().describe("是否在用，默认 true"),
  }),
  execute: async (input, ctx) => {
    if (input.product_id !== undefined) {
      const updated = updateProduct(ctx.userId, input.product_id, {
        name: input.name,
        brand: input.brand,
        category: input.category,
        date_started: input.date_started,
        ingredients: input.ingredients,
        notes: input.notes,
        is_active: input.is_active,
      });
      if (!updated) {
        return {
          result: { ok: false, error: `产品 #${input.product_id} 不存在` },
          display: `产品 #${input.product_id} 不存在`,
        };
      }
      return {
        result: { ok: true, action: "updated", product_id: updated.id, name: updated.name },
        display: `已更新产品「${updated.name}」`,
      };
    }

    if (!input.name || !input.category) {
      return {
        result: { ok: false, error: "新建产品时 name 和 category 必填" },
        display: "新建产品缺少名称或类别",
      };
    }

    // 服务端兜底去重：同名同品牌直接更新而非重复建行
    const existing = listProducts(ctx.userId).find(
      (p) => p.name === input.name && (p.brand ?? null) === (input.brand ?? null),
    );
    if (existing) {
      const updated = updateProduct(ctx.userId, existing.id, {
        category: input.category,
        date_started: input.date_started,
        ingredients: input.ingredients,
        notes: input.notes,
        is_active: input.is_active,
      });
      return {
        result: { ok: true, action: "updated", product_id: existing.id, name: existing.name, deduplicated: true },
        display: `产品「${existing.name}」已存在，已更新信息`,
      };
    }

    const product = createProduct(ctx.userId, {
      name: input.name,
      brand: input.brand ?? null,
      category: input.category,
      date_started: input.date_started ?? null,
      ingredients: input.ingredients ?? null,
      notes: input.notes ?? null,
      is_active: input.is_active,
    });
    return {
      result: { ok: true, action: "created", product_id: product.id, name: product.name, category: product.category },
      display: `已录入产品「${product.name}」（${product.category}）`,
    };
  },
});
