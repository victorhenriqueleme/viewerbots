import axios from "axios";
import { ProxyProvider, ProxyProviderInput } from "./AdminAPI";

const URL = "";

export async function getUserProxyProviders() {
  const response = await axios.get<{ providers: ProxyProvider[] }>(
    `${URL}/users/proxy-providers`,
    {
      withCredentials: true,
    }
  );
  return response.data;
}

export async function createUserProxyProvider(provider: ProxyProviderInput) {
  const response = await axios.post(`${URL}/users/proxy-providers`, provider, {
    withCredentials: true,
  });
  return response.data;
}

export async function deleteUserProxyProvider(providerId: number) {
  const response = await axios.delete(
    `${URL}/users/proxy-providers/${providerId}`,
    {
      withCredentials: true,
    }
  );
  return response.data;
}
