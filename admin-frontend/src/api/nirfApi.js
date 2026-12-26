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

export const errMsg = (e) => e?.response?.data?.message || e?.message || "Something went wrong";
