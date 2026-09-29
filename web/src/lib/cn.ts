/** 极简 className 合并：过滤 falsy 后 join。 */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}
