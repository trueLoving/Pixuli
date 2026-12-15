import './LanShareActivity.css';
import { SettingsLanSharePanel } from './SettingsLanSharePanel';

/**
 * Activity Bar 主界面：由插件贡献，壳只负责切换视图。
 */
export function LanShareActivityView({
  t,
}: {
  t: (key: string, params?: Record<string, string | number>) => string;
}) {
  return (
    <div className="lan-share-activity">
      <SettingsLanSharePanel t={t} />
    </div>
  );
}
