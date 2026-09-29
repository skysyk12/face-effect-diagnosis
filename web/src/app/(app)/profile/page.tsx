import ProfileView from "@/features/profile/ProfileView";
import ModelSelector from "@/components/ui/ModelSelector";

export default function Page() {
  return (
    <div className="px-6 md:px-10 py-8 max-w-6xl space-y-6">
      <ProfileView />
      {/* 模型设置入口（阶段 4 起对话页 header 另有快捷入口） */}
      <div className="lumina-card p-5">
        <ModelSelector />
      </div>
    </div>
  );
}
