import './App.css';
import { SearchProvider } from '@/features/library/SearchContext';
import { ThemeSync } from '@/features/theme/ThemeSync';
import { useAppOrchestration } from '@/hooks/useAppOrchestration';
import { MainLayout } from '@/layouts/MainLayout';
import { createAppPluginAppApi } from '@/plugins/createAppPluginAppApi';
import { setPluginAppApi } from '@/plugins/pluginAppApiHolder';
import { PluginOverlaysHost } from '@/plugins/PluginOverlaysHost';
import { startPluginRuntime } from '@/plugins/runtime';
import { AppRoutes } from '@/router/routes';

setPluginAppApi(createAppPluginAppApi());

function App() {
  const { mainLayoutProps, routesProps } = useAppOrchestration();
  startPluginRuntime();

  return (
    <SearchProvider>
      <ThemeSync />
      <PluginOverlaysHost />
      <MainLayout {...mainLayoutProps}>
        <AppRoutes {...routesProps} />
      </MainLayout>
    </SearchProvider>
  );
}

export default App;
