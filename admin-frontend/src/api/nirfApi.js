import axios from "axios";

const api = axios.create({ baseURL: "/api/nirf" });

api.interceptors.request.use((cfg) => {
  const token = localStorage.getItem("admin_token");
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

api.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem("admin_token");
      window.location.href = "/login";
    }
    return Promise.reject(err);
  }
);

export const getMeta = (category) => api.get("/meta", { params: { category } }).then((r) => r.data);
export const getRecords = (params) => api.get("/records", { params }).then((r) => r.data.records);
export const createRecord = (data) => api.post("/records", data).then((r) => r.data.record);
export const updateRecord = (id, data) => api.put(`/records/${id}`, data).then((r) => r.data.record);
export const deleteRecord = (id) => api.delete(`/records/${id}`);
export const importRecords = (payload) => api.post("/records/import", payload).then((r) => r.data);
export const setHome = (key) => api.put("/home", { key });

export const getActions = () => api.get("/actions").then((r) => r.data.actions);
export const createAction = (data) => api.post("/actions", data).then((r) => r.data.action);
export const updateAction = (id, data) => api.put(`/actions/${id}`, data).then((r) => r.data.action);
export const deleteAction = (id) => api.delete(`/actions/${id}`);

// ---- AI Advisor ----
export const getAiReport = () => api.get("/ai/suggestions").then((r) => r.data);
export const generateAiReport = () => api.post("/ai/suggestions", {}, { timeout: 180000 }).then((r) => r.data.report);

// Streams the chatbot's answer; onText gets each new piece of text. Pass an AbortSignal to stop.
export async function streamAiChat(messages, onText, signal) {
  const res = await fetch("/api/nirf/ai/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("admin_token") || ""}` },
    body: JSON.stringify({ messages }),
    signal,
  });
  if (res.status === 401) {
    localStorage.removeItem("admin_token");
    window.location.href = "/login";
    return;
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `Request failed (${res.status})`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    onText(decoder.decode(value, { stream: true }));
  }
}

export const errMsg =(e) => e?.response?.data?.message || e?.message || "Something went wrong";
