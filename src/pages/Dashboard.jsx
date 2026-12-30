import React, { Suspense, lazy } from "react";

const AdminLayout = lazy(() =>
  import("../components/admin/AdminLayout").then((m) => ({
    default: m.AdminLayout,
  }))
);
const ClientLayout = lazy(() =>
  import("../components/client/ClientLayout").then((m) => ({
    default: m.ClientLayout,
  }))
);

const PortalShellFallback = () => (
  <div className="min-h-screen bg-gray-100 dark:bg-akatech-dark flex items-center justify-center">
    <div className="w-8 h-8 border-2 border-akatech-gold border-t-transparent rounded-full animate-spin" />
  </div>
);

export const Dashboard = ({ user, onLogout, onUserUpdate, initialTab }) => {
  const isStaff = [
    "admin",
    "super_admin",
    "project_manager",
    "finance",
  ].includes(user?.role);

  return (
    <Suspense fallback={<PortalShellFallback />}>
      {isStaff ? (
        <AdminLayout
          user={user}
          onLogout={onLogout}
          onUserUpdate={onUserUpdate}
        />
      ) : (
        <ClientLayout
          user={user}
          onLogout={onLogout}
          onUserUpdate={onUserUpdate}
          initialTab={initialTab}
        />
      )}
    </Suspense>
  );
};
