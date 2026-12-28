import { requireGraphPluginApp } from '../pluginApp';
import { graphLocale } from '../locales/keys';
import './GraphActivity.css';

function GraphIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden
    >
      <circle cx="6" cy="7" r="2.2" />
      <circle cx="18" cy="7" r="2.2" />
      <circle cx="12" cy="17" r="2.2" />
      <path d="M8 8.2 10.4 15.2" />
      <path d="M16 8.2 13.6 15.2" />
      <path d="M8.2 7h7.6" />
    </svg>
  );
}

export function GraphActivityView({ t }: { t: (key: string) => string }) {
  const app = requireGraphPluginApp();
  const workspace = app.getWorkspaceSnapshot();
  const hasWorkspace = Boolean(
    workspace.workspaceLocalActive && workspace.workspaceRootPath,
  );

  return (
    <div className="graph-activity">
      <header className="graph-activity-head">
        <GraphIcon />
        <h1>{t(graphLocale('title'))}</h1>
      </header>
      <div className="graph-activity-body">
        {hasWorkspace ? (
          <>
            <p className="graph-activity-status">{t(graphLocale('empty'))}</p>
            <p className="graph-activity-status">{t(graphLocale('trial'))}</p>
          </>
        ) : (
          <p className="graph-activity-status">
            {t(graphLocale('unavailable'))}
          </p>
        )}
      </div>
    </div>
  );
}
