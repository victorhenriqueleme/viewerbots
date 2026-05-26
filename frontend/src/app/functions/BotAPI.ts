const API_BASE_URL = "/api/dashboard";

export const getBotStats = async () => {
  const response = await fetch(`${API_BASE_URL}/stats`, {
    credentials: "include",
  });
  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    throw new Error(errorBody?.detail || `HTTP error! status: ${response.status}`);
  }
  return response.json();
};
