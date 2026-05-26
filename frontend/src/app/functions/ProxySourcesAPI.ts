const API_BASE_URL = "";

export interface ProxySourceSummary {
  name: string;
  url: string;
  status: string;
  http_status: number | null;
  latency_ms: number | null;
  total_lines: number;
  valid_entries: number;
  unique_entries: number;
  error: string | null;
}

export interface ProxySourcesResponse {
  configured_sources: number;
  healthy_sources: number;
  total_valid_entries: number;
  total_unique_entries: number;
  sources: ProxySourceSummary[];
}

export interface ProxyDiagnosticsResponse extends ProxySourcesResponse {
  tested_at: string;
  duration_ms: number;
  unhealthy_sources: number;
}

export const getProxySources = async (): Promise<ProxySourcesResponse> => {
  const response = await fetch(`${API_BASE_URL}/api/proxy-sources`, {
    credentials: "include",
    cache: "no-store",
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    throw new Error(errorBody?.detail || `HTTP error! status: ${response.status}`);
  }

  return response.json();
};

export const runProxyDiagnostics = async (): Promise<ProxyDiagnosticsResponse> => {
  const response = await fetch(`${API_BASE_URL}/api/proxy-diagnostics`, {
    credentials: "include",
    cache: "no-store",
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    throw new Error(errorBody?.detail || `HTTP error! status: ${response.status}`);
  }

  return response.json();
};
