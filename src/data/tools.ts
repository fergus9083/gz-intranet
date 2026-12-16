// 入口页工具卡的唯一数据源。
// 规则见 docs/standards/base/tool-metadata.md：id 为 kebab-case 且唯一，
// title / desc 为中文，href 为同源绝对路径。

export type ToolStatus = 'available' | 'pending';

export interface Tool {
  id: string;
  title: string;
  desc: string;
  href: string;
  status?: ToolStatus;
}

export const tools: Tool[] = [
  {
    id: 'password-generator',
    title: '密码生成器',
    desc: '在本地生成可记忆的独立密码，输入不上传。',
    href: '/password-generator/',
  },
  {
    id: 'software-tracker',
    title: '软件追踪',
    desc: '追踪软件版本与发布状态，稳定版推送到手机。',
    href: '/software-tracker/',
  },
  {
    id: 'birthday',
    title: '生日提醒',
    desc: '记录亲友生日，按天推送提醒，支持演练。',
    href: '/birthday/',
  },
  {
    id: 'concert-tracker',
    title: '演唱会行程',
    desc: '按开售与演出双轴查看演唱会资讯并提醒。',
    href: '/concert-tracker/',
  },
  {
    id: 'go-quota',
    title: 'Go 额度',
    desc: '查看 Go 相关额度与用量状态。',
    href: '/go-quota/',
  },
  {
    id: 'ai-radar',
    title: 'AI 雷达',
    desc: '汇总 AI 领域动态与关注项。',
    href: '/ai-radar/',
  },
];
