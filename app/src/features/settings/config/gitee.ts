import type { EditingSourceRepoConfig } from '@/stores/uiTypes';

const GITEE_CONFIG_KEY = 'pixuli-gitee-config';

/** 从本地存储加载旧版 Gitee 配置（legacy；新会话见 storageSession） */
export const loadGiteeConfig = (): EditingSourceRepoConfig | null => {
  try {
    const config = localStorage.getItem(GITEE_CONFIG_KEY);
    return config ? (JSON.parse(config) as EditingSourceRepoConfig) : null;
  } catch (error) {
    console.error('Failed to load Gitee config:', error);
    return null;
  }
};

export const clearGiteeConfig = (): void => {
  try {
    localStorage.removeItem(GITEE_CONFIG_KEY);
  } catch (error) {
    console.error('Failed to clear Gitee config:', error);
  }
};
