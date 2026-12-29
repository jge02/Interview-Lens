import "./shared/style.css";
export const metadata = {
  title: "Interview Lens · 面试洞察",
  description: "扫描简历、生成岗位问题、记录面试进展",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <head><link rel="stylesheet" href="/motion.css"/></head>
      <body>{children}</body>
    </html>
  );
}
import "./review/review.css";
import "./live/live.css";
