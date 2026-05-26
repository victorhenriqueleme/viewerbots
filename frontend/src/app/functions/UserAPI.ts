import axios from "axios";
import { RegisterData, LoginData } from "../types/User";
import useSWR from "swr";

const URL = "";

const fetcher = async (url: string) => {
  const response = await axios.get(url, { withCredentials: true });
  return response.data;
};

// Auth APIs
export async function register(userData: RegisterData) {
  try {
    const response = await axios.post(`${URL}/auth/register`, userData, {
      withCredentials: true,
    });
    return response.data;
  } catch (error) {
    console.error("Register error:", error);
    throw error;
  }
}

export async function login(loginData: LoginData) {
  try {
    const response = await axios.post(`${URL}/auth/login`, loginData, {
      withCredentials: true,
      headers: {
        "Content-Type": "application/json",
      },
      // Ajoutez ces options
      xsrfCookieName: "csrf_access_token",
      xsrfHeaderName: "X-CSRF-TOKEN",
    });

    return response.data;
  } catch (error) {
    console.error("Login error:", error);
    throw error;
  }
}

export async function logout() {
  try {
    const response = await axios.post(
      `${URL}/auth/logout`,
      {},
      {
        withCredentials: true,
      }
    );
    return response.data;
  } catch (error) {
    console.error("Logout error:", error);
    throw error;
  }
}

// User APIs
export function useGetProfile() {
  return useSWR(`${URL}/users/profile`, fetcher);
}
