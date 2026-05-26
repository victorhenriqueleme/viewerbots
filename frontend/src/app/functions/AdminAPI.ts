import axios from "axios";
import { RegisterData } from "../types/User";

const URL = "";

export interface AdminUser {
  id: number;
  username: string;
  email: string;
  TwitchUsername: string;
  role: "user" | "admin";
  created_at: string;
  updated_at: string;
}

export interface AdminSettings {
  proxy_source_urls: string;
  proxy_source_timeout_seconds: number;
}

export interface ProxyProvider {
  id: number;
  name: string;
  url: string;
  auth_type: "none" | "bearer" | "basic" | "header";
  auth_header_name: string;
  username: string;
  enabled: boolean;
  timeout_seconds: number;
  has_secret: boolean;
  created_at: string;
  updated_at: string;
}

export type ProxyProviderInput = Omit<
  ProxyProvider,
  "id" | "has_secret" | "created_at" | "updated_at"
> & {
  secret?: string | null;
};

export async function getAdminUsers() {
  const response = await axios.get<{ users: AdminUser[] }>(`${URL}/admin/users`, {
    withCredentials: true,
  });
  return response.data;
}

export async function createAdminUser(
  userData: RegisterData & { role: "user" | "admin" }
) {
  const response = await axios.post(`${URL}/admin/users`, userData, {
    withCredentials: true,
  });
  return response.data;
}

export async function getAdminSettings() {
  const response = await axios.get<AdminSettings>(`${URL}/admin/settings`, {
    withCredentials: true,
  });
  return response.data;
}

export async function updateAdminSettings(settings: AdminSettings) {
  const response = await axios.put<AdminSettings>(
    `${URL}/admin/settings`,
    settings,
    {
      withCredentials: true,
    }
  );
  return response.data;
}

export async function getProxyProviders() {
  const response = await axios.get<{ providers: ProxyProvider[] }>(
    `${URL}/admin/proxy-providers`,
    {
      withCredentials: true,
    }
  );
  return response.data;
}

export async function createProxyProvider(provider: ProxyProviderInput) {
  const response = await axios.post(`${URL}/admin/proxy-providers`, provider, {
    withCredentials: true,
  });
  return response.data;
}

export async function updateProxyProvider(
  providerId: number,
  provider: ProxyProviderInput
) {
  const response = await axios.put(
    `${URL}/admin/proxy-providers/${providerId}`,
    provider,
    {
      withCredentials: true,
    }
  );
  return response.data;
}

export async function deleteProxyProvider(providerId: number) {
  const response = await axios.delete(
    `${URL}/admin/proxy-providers/${providerId}`,
    {
      withCredentials: true,
    }
  );
  return response.data;
}
