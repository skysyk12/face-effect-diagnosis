import { Info, Settings2 } from "lucide-react";
import ProfileView from "@/features/profile/ProfileView";
import ModelSelector from "@/components/ui/ModelSelector";
import { CardSection } from "@/components/ui/card";

export default function Page() {
  return (
    <div className="max-w-6xl space-y-6 px-6 py-8 md:px-10">
      <ProfileView />

      {/* 模型设置兜底入口（对话页 header 另有快捷入口） */}
      <CardSection
        title={
          <span className="inline-flex items-center gap-1.5">
            <Settings2 size={13} />
            模型设置
          </span>
        }
      >
        <ModelSelector />
      </CardSection>

      {/* 关于 */}
      <CardSection
        title={
          <span className="inline-flex items-center gap-1.5">
            <Info size={13} />
            关于
          </span>
        }
      >
        <div className="space-y-1.5 text-sm text-ink-2">
          <p>
            <span className="font-medium text-ink">Lumina</span> · 面部效果诊断
          </p>
          <p>AI 对话驱动的皮肤记录与洞察：对话记日志、照片追踪、流程打卡、产品管理。</p>
          <p className="text-ink-3">
            本地单用户应用 —— 数据保存在本机 SQLite（data/dermaguard.db）与 images/
            目录，不上传云端。
          </p>
        </div>
      </CardSection>
    </div>
  );
}
