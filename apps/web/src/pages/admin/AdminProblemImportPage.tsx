import { Link } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@codecrush/ui';
import { AdminLayout } from '@/features/admin/components/AdminLayout';
import { ProblemImportWizard } from '@/features/admin/components/ProblemImportWizard';

export function AdminProblemImportPage() {
  return (
    <AdminLayout
      title="Bulk Problem Import"
      description="Upload CSV or JSON batches, inspect row validation and duplicate checks, dry-run commits, and export error diagnostics."
      actions={
        <Link to="/admin/problems">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Catalog</span>
          </Button>
        </Link>
      }
    >
      <ProblemImportWizard />
    </AdminLayout>
  );
}
