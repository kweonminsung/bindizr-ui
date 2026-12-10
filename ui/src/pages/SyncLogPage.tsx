import SyncLogList from "@/components/SyncLogList";
import { PageHeader } from "@/components/PageHeader";

export default function SyncLogPage() {
  return (
    <div>
      <PageHeader title="Sync Log" />
      <SyncLogList />
    </div>
  );
}
