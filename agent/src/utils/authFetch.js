import axios from 'axios';

// export function authFetch(url, options = {}) {
//   const token = localStorage.getItem("token");
//   return fetch(url, {
//     ...options,
//     headers: {
//       ...(options.headers || {}),
//       Authorization: `Bearer ${token}`,
//     },
//   });
// }

export async function authFetch(url, options = {}) {
  const token = localStorage.getItem("token");

  const response = await fetch(url, {
    ...options,
    headers: {
      ...(options.headers || {}),
      Authorization: token ? `Bearer ${token}` : "",
      "Content-Type": "application/json",
    },
  });

  if (response.status === 401 || response.status === 403) {
    // Token invalid or expired
    localStorage.removeItem("token");
    window.location.href = "/login"; // redirect to login page
  }

  return response;
}

// export function authAxios() {
//   const token = localStorage.getItem("token");
//   return axios.create({
//     headers: {
//       Authorization: `Bearer ${token}`,
//     },
//   });
// }

export function authAxios() {
  const token = localStorage.getItem("token");
  const instance = axios.create({
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  // Interceptor for 401 errors
  instance.interceptors.response.use(
    (response) => response,
    (error) => {
      if (error.response && error.response.status === 401) {
        localStorage.removeItem("token");
        window.location.href = "/login";
      }
      return Promise.reject(error);
    }
  );

  return instance;
}

