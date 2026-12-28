import type { EditingSourceRepoConfig } from '@/stores/uiTypes';

const GITHUB_CONFIG_KEY = 'pixuli-github-config';

/** 从本地存储加载旧版 GitHub 配置（legacy；新会话见 storageSession） */
export const loadGitHubConfig = (): EditingSourceRepoConfig | null => {
  try {
    const config = localStorage.getItem(GITHUB_CONFIG_KEY);
    return config ? (JSON.parse(config) as EditingSourceRepoConfig) : null;
  } catch (error) {
    console.error('Failed to load GitHub config:', error);
    return null;
  }
};

export const clearGitHubConfig = (): void => {
  try {
    localStorage.removeItem(GITHUB_CONFIG_KEY);
  } catch (error) {
    console.error('Failed to clear GitHub config:', error);
  }
};
