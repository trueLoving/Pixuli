import { vi } from 'vitest';

/** 配置 Modal 测试共用文案 */
export const commonConfigModalMessages: Record<string, string> = {
  'storage.configuration': '配置',
  'common.cancel': '取消',
  'messages.configSaved': '配置已成功保存！',
  'messages.configCleared': '配置已成功清除！',
  'messages.configExported': '配置已成功导出！',
  'messages.configImported': '配置已成功导入！',
  'messages.saveFailed': '保存配置失败',
  'messages.clearFailed': '清除配置失败',
  'messages.exportFailed': '导出配置失败',
  'messages.importFailed': '导入配置失败',
  'messages.invalidFormat': '配置文件格式不正确',
  'messages.noConfigToExport': '没有可导出的配置',
};

export const githubConfigModalTranslations: Record<string, string> = {
  ...commonConfigModalMessages,
  'plugin.github.config.title': 'GitHub 仓库配置',
  'plugin.github.config.username': 'GitHub 用户名',
  'plugin.github.config.repository': '仓库名称',
  'plugin.github.config.branch': '分支名称',
  'plugin.github.config.path': '图片存储路径',
  'plugin.github.config.token': 'GitHub Token',
  'plugin.github.config.import': '↑ 导入',
  'plugin.github.config.export': '导出',
  'plugin.github.config.clearConfig': '清除配置',
  'plugin.github.config.saveConfig': '保存配置',
  'plugin.github.config.usernamePlaceholder': '您的 GitHub 用户名或组织名',
  'plugin.github.config.repositoryPlaceholder': '用于存储图片的仓库名称',
  'plugin.github.config.branchPlaceholder': '通常为 main 或 master',
  'plugin.github.config.pathPlaceholder': '仓库中存储图片的文件夹路径',
  'plugin.github.config.tokenPlaceholder': 'ghp_xxxxxxxxxxxxxxxxxxxx',
  'plugin.github.config.tokenDescription':
    '需要 repo 权限的 Personal Access Token',
  'plugin.github.config.required': '*',
  'plugin.github.help.title': '配置帮助',
  'plugin.github.pat.authTitle': '授权',
  'plugin.github.pat.locationTitle': '选位置',
  'plugin.github.pat.createToken': '创建令牌',
  'plugin.github.pat.validateToken': '校验令牌',
  'plugin.github.pat.validating': '正在校验…',
  'plugin.github.pat.validatedAs': '已验证：{login}',
  'plugin.github.pat.validateFailed': '令牌无效，请检查后重试',
  'plugin.github.pat.scopeHint': '所需权限：{scopes}（读写仓库）',
  'plugin.github.pat.scopeMissing': '当前令牌可能缺少权限：{scopes}',
  'plugin.github.pat.pickRepo': '从列表选择仓库',
  'plugin.github.pat.privateRepo': '私有',
  'plugin.github.pat.loadingRepos': '正在加载仓库列表…',
  'plugin.github.pat.loadReposFailed': '无法加载仓库列表，请手动填写',
  'plugin.github.pat.pickBranch': '选择分支',
  'plugin.github.pat.advancedPath': '挂载路径（高级）',
  'plugin.github.pat.pathHint': '仓库内同步根目录，一般保持默认即可。',
  'messages.configSaved': 'GitHub 配置已成功保存！',
  'messages.configCleared': 'GitHub 配置已成功清除！',
  'messages.configExported': 'GitHub 配置已成功导出！',
  'messages.configImported': 'GitHub 配置已成功导入！',
};

export const giteeConfigModalTranslations: Record<string, string> = {
  ...commonConfigModalMessages,
  'plugin.gitee.config.title': 'Gitee 配置',
  'plugin.gitee.config.username': '用户名/组织名',
  'plugin.gitee.config.repository': '仓库名',
  'plugin.gitee.config.branch': '分支',
  'plugin.gitee.config.path': '路径',
  'plugin.gitee.config.token': '个人访问令牌',
  'plugin.gitee.config.import': '导入',
  'plugin.gitee.config.export': '导出',
  'plugin.gitee.config.clearConfig': '清除配置',
  'plugin.gitee.config.saveConfig': '保存配置',
  'plugin.gitee.config.close': '关闭',
  'plugin.gitee.config.required': '*',
  'plugin.gitee.config.usernamePlaceholder': '请输入 Gitee 用户名或组织名',
  'plugin.gitee.config.repositoryPlaceholder': '请输入仓库名',
  'plugin.gitee.config.branchPlaceholder': 'master',
  'plugin.gitee.config.pathPlaceholder': 'images',
  'plugin.gitee.config.tokenPlaceholder': '请输入 Gitee 个人访问令牌',
  'plugin.gitee.config.tokenDescription':
    'Token 用于访问 Gitee API，请妥善保管。',
  'plugin.gitee.help.title': '帮助信息',
  'plugin.gitee.pat.authTitle': '授权',
  'plugin.gitee.pat.locationTitle': '选位置',
  'plugin.gitee.pat.createToken': '创建令牌',
  'plugin.gitee.pat.validateToken': '校验令牌',
  'plugin.gitee.pat.validating': '正在校验…',
  'plugin.gitee.pat.validatedAs': '已验证：{login}',
  'plugin.gitee.pat.validateFailed': '令牌无效，请检查后重试',
  'plugin.gitee.pat.scopeHint': '所需权限：{scopes}（读写仓库）',
  'plugin.gitee.pat.scopeMissing': '当前令牌可能缺少权限：{scopes}',
  'plugin.gitee.pat.pickRepo': '从列表选择仓库',
  'plugin.gitee.pat.privateRepo': '私有',
  'plugin.gitee.pat.loadingRepos': '正在加载仓库列表…',
  'plugin.gitee.pat.loadReposFailed': '无法加载仓库列表，请手动填写',
  'plugin.gitee.pat.pickBranch': '选择分支',
  'plugin.gitee.pat.advancedPath': '挂载路径（高级）',
  'plugin.gitee.pat.pathHint': '仓库内同步根目录，一般保持默认即可。',
  'messages.configSaved': 'Gitee 配置已成功保存！',
  'messages.configCleared': 'Gitee 配置已成功清除！',
  'messages.configExported': 'Gitee 配置已成功导出！',
  'messages.configImported': 'Gitee 配置已成功导入！',
  'messages.unknownError': '未知错误',
  'messages.fileFormatError': '文件格式错误',
};

export function makeModalTranslate(translations: Record<string, string>) {
  return (key: string) => translations[key] || key;
}

export function createConfigModalDefaultProps() {
  return {
    isOpen: true,
    onClose: vi.fn(),
    onSaveConfig: vi.fn(),
    onClearConfig: vi.fn(),
  };
}

export function resetModalBodyOverflow() {
  document.body.style.overflow = '';
}
