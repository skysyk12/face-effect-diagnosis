/** 产品表单的纯函数校验与装配（无 React 依赖，可单测）。 */

export interface ProductForm {
  name: string;
  brand: string;
  category: string;
  dateStarted: string;
  isActive: boolean;
  price: string;
  ingredients: string;
  notes: string;
}

/** 返回错误文案；null 表示通过。 */
export function validateProduct(f: ProductForm): string | null {
  if (!f.name.trim()) return "名称不能为空";
  if (f.price.trim() !== "") {
    const n = Number(f.price);
    if (Number.isNaN(n) || n < 0) return "价格需为不小于 0 的数字";
  }
  return null;
}

/** 表单 → API body（空串归一为 null）。 */
export function toProductPayload(f: ProductForm) {
  return {
    name: f.name.trim(),
    brand: f.brand.trim() || null,
    category: f.category,
    date_started: f.dateStarted || null,
    is_active: f.isActive,
    price: f.price.trim() === "" ? null : Number(f.price),
    ingredients: f.ingredients.trim() || null,
    notes: f.notes.trim() || null,
  };
}
