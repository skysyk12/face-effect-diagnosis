import { redirect } from "next/navigation";

/** /products 已并入 /routine 的「产品库」tab（IA 收敛，阶段 3） */
export default function Page() {
  redirect("/routine?tab=products");
}
