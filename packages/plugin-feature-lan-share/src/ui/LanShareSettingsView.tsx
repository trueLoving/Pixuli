import React, { useEffect, useState } from 'react';
import type { PluginApi } from '@pixuli/core/plugin-runtime';
import {
  isTransferImportStrategy,
  TRANSFER_IMPORT_STRATEGIES,
} from '../importStrategy';
import { lanLocale } from '../locales/keys';
import {
  IMPORT_STRATEGY_KEY,
  IMPORT_TARGET_FOLDER_KEY,
} from '../transferImportStore';
import './LanShareSettings.css';

type SettingsApi = Pick<PluginApi, 'app' | 'settings'>;

type Translate = (key: string) => string;

/**
 * 设置 → 局域网共享：导入偏好（工作区级，写 `.pixuli/settings.json`）。
 * 内容由插件自己渲染；App 只负责分区菜单与挂载。
 */
export function createLanShareSettingsView(api: SettingsApi) {
  return function LanShareSettingsView({ t }: { t: Translate }) {
    const [, setVersion] = useState(0);
    const [folders, setFolders] = useState<string[]>([]);
    const hasWorkspace = Boolean(
      api.app.getWorkspaceSnapshot().workspaceRootPath,
    );

    useEffect(() => {
      const bump = () => setVersion(v => v + 1);
      void api.settings.ready().then(bump);
      const offSettings = api.settings.subscribe(bump);
      const offWorkspace = api.app.subscribeWorkspace(bump);
      return () => {
        offSettings();
        offWorkspace();
      };
    }, []);

    useEffect(() => {
      let cancelled = false;
      if (!hasWorkspace) {
        setFolders([]);
        return;
      }
      void api.app
        .getVault()
        .listFolders()
        .then(list => {
          if (!cancelled) setFolders(list);
        })
        .catch(() => {
          if (!cancelled) setFolders([]);
        });
      return () => {
        cancelled = true;
      };
    }, [hasWorkspace]);

    const save = (key: string, value: string) => {
      api.settings.set(key, value).catch(error => {
        api.app.showError(
          error instanceof Error ? error.message : String(error),
        );
      });
    };

    const folder = api.settings.get<string>(IMPORT_TARGET_FOLDER_KEY) ?? '';
    const rawStrategy = api.settings.get<string>(IMPORT_STRATEGY_KEY);
    const strategy = isTransferImportStrategy(rawStrategy)
      ? rawStrategy
      : 'skip';
    const folderOptions = [...new Set(['', ...folders, folder])].sort((a, b) =>
      a.localeCompare(b),
    );

    return (
      <div className="lan-share-settings">
        <div className="lan-share-settings-head">
          <h3 className="lan-share-settings-title">
            {t(lanLocale('settingsImportTitle'))}
          </h3>
          <p className="lan-share-settings-lead">
            {t(lanLocale('settingsImportLead'))}
          </p>
          {hasWorkspace ? null : (
            <p className="lan-share-settings-notice" role="status">
              {t(lanLocale('settingsNeedsWorkspace'))}
            </p>
          )}
        </div>

        <section
          className="lan-share-settings-card"
          data-disabled={!hasWorkspace}
        >
          <label
            className="lan-share-settings-label"
            htmlFor="lan-share-import-folder"
          >
            {t(lanLocale('importTarget'))}
          </label>
          <select
            id="lan-share-import-folder"
            className="lan-share-settings-select"
            value={folder}
            disabled={!hasWorkspace}
            onChange={event =>
              save(IMPORT_TARGET_FOLDER_KEY, event.target.value)
            }
          >
            {folderOptions.map(option => (
              <option key={option || '/'} value={option}>
                {option || t(lanLocale('settingsRootFolder'))}
              </option>
            ))}
          </select>
        </section>

        <section
          className="lan-share-settings-card"
          data-disabled={!hasWorkspace}
          aria-labelledby="lan-share-import-strategy-label"
        >
          <p
            id="lan-share-import-strategy-label"
            className="lan-share-settings-label"
          >
            {t(lanLocale('importStrategy'))}
          </p>
          <div
            className="lan-share-settings-strategies"
            role="radiogroup"
            aria-labelledby="lan-share-import-strategy-label"
          >
            {TRANSFER_IMPORT_STRATEGIES.map(option => {
              const checked = strategy === option;
              return (
                <button
                  key={option}
                  id={
                    option === 'skip' ? 'lan-share-import-strategy' : undefined
                  }
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  className="lan-share-settings-strategy"
                  disabled={!hasWorkspace}
                  onClick={() => save(IMPORT_STRATEGY_KEY, option)}
                >
                  <span
                    className="lan-share-settings-strategy-mark"
                    aria-hidden
                  />
                  <span className="lan-share-settings-strategy-copy">
                    <span className="lan-share-settings-strategy-title">
                      {t(lanLocale(`importStrategy_${option}`))}
                    </span>
                    <span className="lan-share-settings-strategy-desc">
                      {t(lanLocale(`importStrategyHint_${option}`))}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    );
  };
}
