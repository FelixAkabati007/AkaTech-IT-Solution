import React from "react";
import { AdminLayout } from "../components/admin/AdminLayout";
import { ClientLayout } from "../components/client/ClientLayout";

export const Dashboard = ({ user, onLogout, onUserUpdate, initialTab }) => {
  const isStaff = [
    "admin",
    "super_admin",
    "project_manager",
    "finance",
  ].includes(user?.role);

  if (isStaff) {
    return (
      <AdminLayout
        user={user}
        onLogout={onLogout}
        onUserUpdate={onUserUpdate}
      />
    );
  }

  return (
    <ClientLayout
      user={user}
      onLogout={onLogout}
      onUserUpdate={onUserUpdate}
      initialTab={initialTab}
    />
  );
};
