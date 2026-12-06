import axios from "axios";

const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
// API routes already include `/api/v1`; when deployments set `/api` as the
// public base, remove that duplicate path segment before joining the request.
const apiBaseURL = configuredApiUrl.replace(/\/api\/?$/, "") || undefined;

const apiClient = axios.create({
  baseURL: apiBaseURL,
  headers: {
    "Content-Type": "application/json",
  },
});

// Request Interceptor: Tự động chèn Authorization header
apiClient.interceptors.request.use(
  (config) => {
    if (typeof window !== "undefined") {
      const token = localStorage.getItem("access_token");
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: Xử lý lỗi 401 -> redirect login
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      error.response?.status === 401 &&
      typeof window !== "undefined" &&
      !window.location.pathname.startsWith("/login") &&
      !window.location.pathname.startsWith("/register")
    ) {
      localStorage.removeItem("access_token");
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = "/login";
    }
    return Promise.reject(error);
  }
);

export default apiClient;
