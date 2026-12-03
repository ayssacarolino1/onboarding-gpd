import type { ReactNode } from "react";
import { Toaster } from "react-hot-toast";
import { Navigate, Route, Routes } from "react-router-dom";
import Login from "./pages/Login";
import Kanban from "./pages/Kanban";
import TaskPage from "./pages/Task";
import Users from "./pages/Users";
import { getToken, getUser } from "./lib/api";

function RequireAuth({ children }: { children: ReactNode }) {
  return getToken() ? <>{children}</> : <Navigate to="/login" replace />;
}

function RequireEditor({ children }: { children: ReactNode }) {
  return getUser()?.role === "EDITOR" ? <>{children}</> : <Navigate to="/" replace />;
}

export default function App() {
  return (
    <>
      <Toaster position="top-right" />
      <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        path="/"
        element={
          <RequireAuth>
            <Kanban />
          </RequireAuth>
        }
      />
            <Route
        path="/task/:id"
        element={
          <RequireAuth>
            <TaskPage />
          </RequireAuth>
        }
      />
            <Route
        path="/users"
        element={
          <RequireAuth>
            <RequireEditor>
              <Users />
            </RequireEditor>
          </RequireAuth>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </>
  );
}