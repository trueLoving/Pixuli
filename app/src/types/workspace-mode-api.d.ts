interface WorkspaceModeAPI {
  read: () => Promise<{ text: string | null; failed?: boolean }>;
  write: (text: string) => Promise<{ ok: boolean; error?: string }>;
}

interface Window {
  workspaceModeAPI?: WorkspaceModeAPI;
}
