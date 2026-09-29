import { redirect } from "next/navigation";

/** /timeline 已并入 /insights 的「照片」tab（IA 收敛，阶段 3） */
export default function Page() {
  redirect("/insights?tab=photos");
}
