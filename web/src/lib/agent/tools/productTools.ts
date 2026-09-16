import { z } from "zod";
import { listProducts } from "@/lib/db/products";
import { defineTool } from "./registry";

/** Product read tool — the chat agent can look up the user's skincare shelf. */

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
