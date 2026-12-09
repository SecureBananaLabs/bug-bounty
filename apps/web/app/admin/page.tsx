import { AdminGuard } from "../../components/admin/AdminGuard";
import { AuditLog } from "../../components/admin/AuditLog";
import { DisputeQueue } from "../../components/admin/DisputeQueue";
import { MetricsDashboard } from "../../components/admin/MetricsDashboard";
import { ModerationQueue } from "../../components/admin/ModerationQueue";
import { PlatformControls } from "../../components/admin/PlatformControls";
import { UserManagement } from "../../components/admin/UserManagement";

export default function AdminPanelPage() {
  return (
    <AdminGuard>
      <h2>Admin Panel</h2>
      <MetricsDashboard />
      <UserManagement />
      <ModerationQueue />
      <DisputeQueue />
      <PlatformControls />
      <AuditLog />
    </AdminGuard>
  );
}
