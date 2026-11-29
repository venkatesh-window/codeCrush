import * as React from 'react';
import {
  CheckCircle2,
  Download,
  FileCode2,
  FileSpreadsheet,
  FlaskConical,
  Upload,
} from 'lucide-react';
import {
  ImportSourceFormat,
  type ImportCommitResult,
  type ImportValidationSummary,
} from '@codecrush/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  SegmentedControl,
  Textarea,
} from '@codecrush/ui';
import { ApiError } from '@/lib/apiClient';
import { fetchImportErrorReportCsv } from '@/lib/api';
import {
  useCommitImportMutation,
  useValidateImportMutation,
} from '@/features/admin/hooks/useAdminQueries';
import { ImportPreviewTable } from './ImportPreviewTable';

const SAMPLE_CSV = [
  'platform,title,externalProblemKey,problemUrl,difficulty,topics,platformRating,description',
  'LEETCODE,Two Sum,two-sum,https://leetcode.com/problems/two-sum/,EASY,"Arrays|Hash Table",,Warmup hash map lookup',
  'CODEFORCES,Watermelon,4:A,https://codeforces.com/problemset/problem/4/A,EASY,Math|Implementation,800,Even parity split',
].join('\n');

const SAMPLE_JSON = JSON.stringify(
  [
    {
      platform: 'LEETCODE',
      title: 'Two Sum',
      externalProblemKey: 'two-sum',
      problemUrl: 'https://leetcode.com/problems/two-sum/',
      difficulty: 'EASY',
      topics: ['Arrays', 'Hash Table'],
      description: 'Warmup hash map lookup',
    },
    {
      platform: 'CODEFORCES',
      title: 'Watermelon',
      externalProblemKey: '4:A',
      problemUrl: 'https://codeforces.com/problemset/problem/4/A',
      difficulty: 'EASY',
      topics: ['Math', 'Implementation'],
      platformRating: 800,
    },
  ],
  null,
  2,
);

const MAX_FILE_BYTES = 2 * 1024 * 1024;

function triggerTextDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function ProblemImportWizard() {
  const [format, setFormat] = React.useState<ImportSourceFormat>(ImportSourceFormat.CSV);
  const [fileName, setFileName] = React.useState('problems-import.csv');
  const [content, setContent] = React.useState('');
  const [validation, setValidation] = React.useState<ImportValidationSummary | null>(null);
  const [commitResult, setCommitResult] = React.useState<ImportCommitResult | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const validateMutation = useValidateImportMutation();
  const commitMutation = useCommitImportMutation();

  const handleFilePicked = async (file: File | null) => {
    if (!file) return;
    setErrorMessage(null);
    setCommitResult(null);

    if (file.size > MAX_FILE_BYTES) {
      setErrorMessage('File exceeds the 2 MB import limit.');
      return;
    }

    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.csv') && !lowerName.endsWith('.json')) {
      setErrorMessage('Only .csv and .json problem import files are supported.');
      return;
    }

    const detectedFormat = lowerName.endsWith('.json')
      ? ImportSourceFormat.JSON
      : ImportSourceFormat.CSV;
    const text = await file.text();
    setFormat(detectedFormat);
    setFileName(file.name);
    setContent(text);
    setValidation(null);
  };

  const handleLoadSample = (targetFormat: ImportSourceFormat) => {
    setFormat(targetFormat);
    setFileName(
      targetFormat === ImportSourceFormat.CSV ? 'sample-problems.csv' : 'sample-problems.json',
    );
    setContent(targetFormat === ImportSourceFormat.CSV ? SAMPLE_CSV : SAMPLE_JSON);
    setValidation(null);
    setCommitResult(null);
    setErrorMessage(null);
  };

  const handleValidate = async () => {
    setErrorMessage(null);
    setCommitResult(null);
    try {
      const summary = await validateMutation.mutateAsync({
        format,
        fileName,
        content,
      });
      setValidation(summary);
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Validation failed.');
    }
  };

  const handleCommit = async (dryRun: boolean) => {
    if (!validation) return;
    setErrorMessage(null);
    try {
      const result = await commitMutation.mutateAsync({
        batchId: validation.batchId,
        dryRun,
      });
      setCommitResult(result);
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Commit failed.');
    }
  };

  const handleDownloadErrors = async () => {
    if (!validation) return;
    try {
      const csv = await fetchImportErrorReportCsv(validation.batchId);
      triggerTextDownload(`${validation.fileName}-errors.csv`, csv, 'text/csv;charset=utf-8');
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Unable to download error report.');
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Step 1: Upload CSV or JSON Catalog File</CardTitle>
              <CardDescription>
                Validate external problem slugs, Codeforces keys, HTTPS links, and duplicates before
                writing to PostgreSQL.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  triggerTextDownload(
                    'codecrush-template.csv',
                    SAMPLE_CSV,
                    'text/csv;charset=utf-8',
                  )
                }
              >
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                <span>CSV Template</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  triggerTextDownload('codecrush-template.json', SAMPLE_JSON, 'application/json')
                }
              >
                <FileCode2 className="h-4 w-4" aria-hidden="true" />
                <span>JSON Template</span>
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {errorMessage ? (
            <div
              role="alert"
              className="rounded-[var(--radius-md)] border border-red-500/40 bg-[var(--action-destructive-tint)] px-4 py-3 text-sm font-semibold text-[var(--action-destructive)]"
            >
              {errorMessage}
            </div>
          ) : null}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <SegmentedControl
              ariaLabel="Import file format"
              value={format}
              onChange={(val) => {
                const nextFmt = val as ImportSourceFormat;
                setFormat(nextFmt);
                setFileName(
                  nextFmt === ImportSourceFormat.CSV
                    ? 'problems-import.csv'
                    : 'problems-import.json',
                );
              }}
              options={[
                { value: ImportSourceFormat.CSV, label: 'CSV Upload' },
                { value: ImportSourceFormat.JSON, label: 'JSON Upload' },
              ]}
            />

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => handleLoadSample(ImportSourceFormat.CSV)}
              >
                Load Sample CSV
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => handleLoadSample(ImportSourceFormat.JSON)}
              >
                Load Sample JSON
              </Button>
            </div>
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] bg-[var(--surface-elevated)] px-4 py-6 text-center transition-colors hover:bg-[var(--surface-muted)]">
            <Upload className="h-6 w-6 text-[var(--action-primary)]" aria-hidden="true" />
            <span className="text-sm font-bold text-[var(--text-primary)]">
              Choose a .csv or .json file (max 2 MB)
            </span>
            <span className="text-xs text-[var(--text-muted)]">Selected: {fileName}</span>
            <input
              type="file"
              accept=".csv,.json,text/csv,application/json"
              className="sr-only"
              onChange={(e) => void handleFilePicked(e.target.files?.[0] ?? null)}
            />
          </label>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              <span>Raw Import Payload Preview</span>
              <span>{content.length.toLocaleString()} chars</span>
            </div>
            <Textarea
              aria-label="Import file payload"
              rows={7}
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                setValidation(null);
              }}
              placeholder={
                format === ImportSourceFormat.CSV
                  ? 'Paste CSV rows with header: platform,title,externalProblemKey,problemUrl,difficulty,topics,platformRating,description'
                  : 'Paste a JSON array of problem objects'
              }
              className="font-mono-code text-xs"
            />
          </div>

          <div className="flex justify-end">
            <Button
              type="button"
              variant="primary"
              disabled={!content.trim()}
              isLoading={validateMutation.isPending}
              onClick={() => void handleValidate()}
            >
              Validate & Preview Import
            </Button>
          </div>
        </CardContent>
      </Card>

      {validation ? (
        <Card>
          <CardHeader>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Step 2: Validation Preview ({validation.fileName})</CardTitle>
                <CardDescription>
                  Review row status before inserting new catalog entries. Existing problems are
                  never overwritten.
                </CardDescription>
              </div>
              {validation.errors.length > 0 ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleDownloadErrors()}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Error Report (CSV)</span>
                </Button>
              ) : null}
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge variant="neutral">Total: {validation.totalRows}</Badge>
              <Badge variant="success">Valid: {validation.validRows}</Badge>
              <Badge variant="destructive">Invalid: {validation.invalidRows}</Badge>
              <Badge variant="warning">Duplicates Skipped: {validation.duplicateRows}</Badge>
              <Badge variant="info">Warnings: {validation.warningCount}</Badge>
            </div>

            <ImportPreviewTable rows={validation.previewRows} />

            {commitResult ? (
              <div
                role="status"
                className="flex items-start gap-3 rounded-[var(--radius-lg)] border border-emerald-500/40 bg-[var(--status-success-bg)] p-4"
              >
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0 text-[var(--status-success)]"
                  aria-hidden="true"
                />
                <div className="text-sm">
                  <p className="font-bold text-[var(--text-primary)]">
                    {commitResult.dryRun
                      ? 'Dry-Run Simulation Complete (No Database Changes)'
                      : 'Bulk Import Committed to Catalog'}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {commitResult.dryRun
                      ? `${commitResult.importedCount} problem(s) would be created and ${commitResult.skippedCount} row(s) would be skipped.`
                      : `Created ${commitResult.importedCount} new problem(s) and skipped ${commitResult.skippedCount} invalid or duplicate row(s).`}
                  </p>
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[var(--border-subtle)] pt-4">
              <Button
                type="button"
                variant="outline"
                disabled={validation.validRows === 0}
                isLoading={commitMutation.isPending}
                onClick={() => void handleCommit(true)}
              >
                <FlaskConical className="h-4 w-4" aria-hidden="true" />
                <span>Dry Run ({validation.validRows})</span>
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={validation.validRows === 0 || commitResult?.dryRun === false}
                isLoading={commitMutation.isPending}
                onClick={() => void handleCommit(false)}
              >
                <span>
                  Commit {validation.validRows} Valid Problem
                  {validation.validRows === 1 ? '' : 's'}
                </span>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
