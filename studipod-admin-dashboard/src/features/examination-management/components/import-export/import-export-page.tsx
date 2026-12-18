'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { notify } from '@/components/ui/toast';
import { useDisplayedSession } from '@/features/authentication/session/displayed-session';

import { useRecentImports, useRunImport } from '../../api/import-queries';
import { loadImportsApi, type ImportRecord } from '../../api/imports';
import {
  useCountries,
  useExams,
  useLanguages,
  useProfessionGroups,
  useProfessions,
} from '../../api/queries';
import { downloadCsv, parseCsvInSlices, toCsv } from '../../lib/csv';
import { notifyCatalogueFailure } from '../../lib/errors';
import {
  FILE_TOO_LARGE,
  IMPORT_LIMITS,
  LIST_INFO,
  checkImportInSlices,
  countOf,
  exportRows,
  fileProblem,
  importableRows,
  skippedFileName,
  skippedRowsTable,
  type CatalogueSnapshot,
  type CheckedRow,
  type ExportFilter,
  type ImportCheck,
  type ImportListKey,
} from '../../lib/import-lists';
import { isPhoneScreen } from '../../lib/format';
import { useCataloguePermissions } from '../shared/catalogue-page';
import { NoAccess } from '../shared/states';
import { ExportCard, type ExportSummary } from './export-card';
import { ImportCard, type DropZoneState } from './import-card';
import { CheckImportDialog, ImportDetailsDialog, ImportingDialog } from './import-dialogs';
import { RecentImports } from './recent-imports';

/** How long the check takes at least, so the progress is readable rather than a flash. */
const MIN_CHECK_MS = 700;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The catalogue lists the check and the export read, once they have all loaded. */
function useCatalogueSnapshot(): CatalogueSnapshot | null {
  const exams = useExams();
  const countries = useCountries();
  const professions = useProfessions();
  const groups = useProfessionGroups();
  const languages = useLanguages();
  return useMemo(
    () =>
      exams.data && countries.data && professions.data && groups.data && languages.data
        ? {
            exams: exams.data,
            countries: countries.data,
            professions: professions.data,
            groups: groups.data,
            languages: languages.data,
          }
        : null,
    [exams.data, countries.data, professions.data, groups.data, languages.data],
  );
}

/** Why a chosen file can't be read at all, before its rows are looked at. */
function readProblem(file: File): string | null {
  if (!/\.csv$/i.test(file.name) && file.type !== 'text/csv')
    return 'It isn’t a CSV file. Save it as CSV (UTF-8) and choose it again.';
  if (file.size > IMPORT_LIMITS.bytes) return FILE_TOO_LARGE;
  return null;
}

/** Import & export: CSV imports into the catalogue lists, and CSV exports of them. */
export function ImportExportPage() {
  const { canView, canImport } = useCataloguePermissions();
  const administrator = useDisplayedSession().administrator;
  const snapshot = useCatalogueSnapshot();
  const recent = useRecentImports();
  const runImport = useRunImport();

  const [importList, setImportList] = useState<ImportListKey>('exams');
  const [zone, setZone] = useState<DropZoneState>({ kind: 'idle' });
  const [check, setCheck] = useState<ImportCheck | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [details, setDetails] = useState<ImportRecord | null>(null);
  /** The past import whose skipped rows are downloading, if any. */
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [exportFilter, setExportFilter] = useState<ExportFilter>({
    list: 'exams',
    scope: 'all',
    status: 'all',
  });
  // Each chosen file gets a number; a newer file or a cancel makes older checks stop.
  const checkRun = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const snapshotRef = useRef(snapshot);
  useEffect(() => {
    snapshotRef.current = snapshot;
  }, [snapshot]);

  const invalid = (fileName: string, detail: string) =>
    setZone({ kind: 'invalid', problem: { title: `${fileName} can’t be imported`, detail } });

  const handleFile = async (file: File) => {
    const run = ++checkRun.current;
    const cancelled = () => run !== checkRun.current;
    const problem = readProblem(file);
    if (problem) {
      invalid(file.name, problem);
      return;
    }
    const started = Date.now();
    let rows: number | null = null;
    const show = (progressValue: number) =>
      setZone({
        kind: 'checking',
        file: { name: file.name, bytes: file.size, rows, progress: progressValue },
      });
    show(5);
    const text = await file.text();
    if (cancelled()) return;
    if (text.includes('�')) {
      invalid(file.name, 'It isn’t saved as UTF-8. Save it as CSV (UTF-8) and choose it again.');
      return;
    }
    // Large files are read and checked a slice at a time so the page keeps responding.
    const table = await parseCsvInSlices(text, {
      isCancelled: cancelled,
      onProgress: (share) => show(5 + share * 25),
    });
    if (!table) return;
    const tableProblem = fileProblem(importList, file.name, table);
    if (tableProblem) {
      setZone({ kind: 'invalid', problem: tableProblem });
      return;
    }
    rows = table.rows.length;
    show(30);
    // The catalogue lists may still be loading on a slow connection.
    while (!snapshotRef.current) {
      await wait(150);
      if (cancelled()) return;
    }
    const result = await checkImportInSlices(importList, file.name, table, snapshotRef.current, {
      isCancelled: cancelled,
      onProgress: (share) => show(30 + share * 70),
    });
    if (!result) return;
    await wait(Math.max(0, MIN_CHECK_MS - (Date.now() - started)));
    if (cancelled()) return;
    show(100);
    await wait(250);
    if (run !== checkRun.current) return;
    setZone({ kind: 'idle' });
    setCheck(result);
  };

  const skippedDownloaded = (name: string, count: number) =>
    notify.success({
      id: 'skipped-rows',
      title: 'Skipped rows downloaded',
      description: `${name} has the ${count === 1 ? 'row' : `${count.toLocaleString('en-GB')} rows`} and why ${count === 1 ? 'it was' : 'each was'} skipped.`,
    });

  /** The rows the check skipped, from the file in the browser. */
  const downloadCheckedSkipped = (
    fileName: string,
    columns: ReadonlyArray<string>,
    rows: ReadonlyArray<Pick<CheckedRow, 'row' | 'values' | 'note'>>,
  ) => {
    const table = skippedRowsTable(columns, rows);
    const name = skippedFileName(fileName);
    downloadCsv(name, toCsv(table.header, table.rows));
    skippedDownloaded(name, rows.length);
  };

  /** A past import's skipped rows: the server sends the whole file, however many rows. */
  const downloadImportSkipped = async (record: ImportRecord) => {
    if (downloadingId) return;
    setDownloadingId(record.id);
    try {
      const csv = await (await loadImportsApi()).downloadSkipped(record.id);
      const name = skippedFileName(record.fileName);
      downloadCsv(name, csv);
      skippedDownloaded(name, record.skippedCount);
    } catch (error: unknown) {
      notifyCatalogueFailure(error);
    } finally {
      setDownloadingId(null);
    }
  };

  const startImport = async (current: ImportCheck) => {
    const rows = importableRows(current);
    const skipped = current.rows.filter((row) => row.outcome === 'skipped');
    setCheck(null);
    setProgress({ done: 0, total: rows.length });
    try {
      const record = await runImport.mutateAsync({
        list: current.list,
        fileName: current.fileName,
        columns: current.columns,
        changes: rows.flatMap((row) => (row.change ? [row.change] : [])),
        rows: current.rows.map(({ row, values }) => ({ row, values })),
        skipped: skipped.map(({ row, values, note, display }) => ({ row, values, note, display })),
        by: {
          name: administrator
            ? `${administrator.firstName} ${administrator.lastName}`.trim()
            : 'You',
        },
        onProgress: (done) => setProgress({ done, total: rows.length }),
      });
      const { many } = LIST_INFO[record.list];
      const changed = `${record.added.toLocaleString('en-GB')} ${many} added, ${record.updated.toLocaleString('en-GB')} updated.`;
      // The server checks the rows again, so its skipped rows are the ones that count.
      const { skippedCount } = record;
      notify.success({
        id: 'import-finished',
        title: 'Import finished',
        description:
          skippedCount === 0
            ? changed
            : isPhoneScreen()
              ? `${changed} ${skippedCount} skipped.`
              : `${changed} ${skippedCount} ${skippedCount === 1 ? 'row was' : 'rows were'} skipped. Download them from Recent imports.`,
      });
    } catch (error: unknown) {
      notifyCatalogueFailure(error);
    } finally {
      setProgress(null);
    }
  };

  const downloadTemplate = () => {
    const { columns, templateRows } = LIST_INFO[importList];
    downloadCsv(`${importList}-template.csv`, toCsv(columns, templateRows));
  };

  const exportedRows = snapshot ? exportRows(exportFilter, snapshot) : null;
  const exportSummary: ExportSummary = exportedRows
    ? {
        total: exportedRows.length,
        live: exportedRows.filter((row) => row.live).length,
        hidden: exportedRows.filter((row) => !row.live).length,
      }
    : null;

  const scopeOptions =
    exportFilter.list === 'exams'
      ? {
          label: 'Country',
          all: 'All countries',
          options: [...new Map((snapshot?.exams ?? []).map((e) => [e.countryCode, e.countryName]))]
            .sort((a, b) => a[1].localeCompare(b[1]))
            .map(([value, label]) => ({ value, label })),
        }
      : exportFilter.list === 'professions'
        ? {
            label: 'Group',
            all: 'All groups',
            options: (snapshot?.groups ?? []).map((g) => ({ value: g.id, label: g.name })),
          }
        : null;

  const downloadExport = () => {
    if (!exportedRows || exportedRows.length === 0 || !exportSummary) return;
    const suffix = [
      exportFilter.scope === 'all' ? null : exportFilter.scope.toLowerCase(),
      exportFilter.status === 'all' ? null : exportFilter.status,
    ].filter(Boolean);
    const fileName = `${[exportFilter.list, ...suffix].join('-')}.csv`;
    downloadCsv(
      fileName,
      toCsv(
        LIST_INFO[exportFilter.list].columns,
        exportedRows.map((row) => row.cells),
      ),
    );
    notify.success({
      id: 'export-downloaded',
      title: `${fileName} downloaded`,
      description:
        exportSummary.hidden > 0 && exportFilter.status === 'all'
          ? `${countOf(exportFilter.list, exportSummary.total)}, including ${exportSummary.hidden} hidden ${exportSummary.hidden === 1 ? 'one' : 'ones'}.`
          : `${countOf(exportFilter.list, exportSummary.total)}.`,
    });
  };

  return (
    <>
      <PageHeader
        title="Import & export"
        description={
          <>
            <span className="max-md:hidden">
              Add or update catalogue lists from a CSV file, or download them as a spreadsheet.
            </span>
            <span className="md:hidden">
              Add or update lists from a CSV file, or download them as a spreadsheet.
            </span>
          </>
        }
        breadcrumb={[
          { label: 'Examinations', href: '/examinations' },
          { label: 'Import & export' },
        ]}
      />
      {/*
        Phones: 16px between the header and the cards. Larger screens overlap the
        header like the other catalogue pages; this header has no stats row, so the
        cards start where they would below one.
      */}
      <PageContent className="pt-4 md:pt-[46px]">
        {canView ? (
          <div className="flex flex-col gap-4 sm:gap-6">
            <div className="grid gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
              <ImportCard
                canImport={canImport}
                fileInputRef={fileInputRef}
                list={importList}
                onListChange={(list) => {
                  checkRun.current += 1;
                  setImportList(list);
                  setZone({ kind: 'idle' });
                }}
                zone={zone}
                onFile={(file) => void handleFile(file)}
                onCancelCheck={() => {
                  checkRun.current += 1;
                  setZone({ kind: 'idle' });
                }}
                onDownloadTemplate={downloadTemplate}
              />
              <ExportCard
                filter={exportFilter}
                onFilterChange={setExportFilter}
                scopeOptions={scopeOptions}
                summary={exportSummary}
                onDownload={downloadExport}
              />
            </div>
            <RecentImports
              imports={recent.data ?? []}
              isPending={recent.isPending}
              error={recent.isError ? recent.error : null}
              isRetrying={recent.isFetching}
              onRetry={() => void recent.refetch()}
              onViewDetails={setDetails}
              onDownloadSkipped={(record) => void downloadImportSkipped(record)}
            />
          </div>
        ) : (
          <section className="rounded-2xl border border-line bg-surface">
            <NoAccess />
          </section>
        )}
      </PageContent>

      {check ? (
        <CheckImportDialog
          check={check}
          onClose={() => setCheck(null)}
          onImport={() => void startImport(check)}
          onDownloadSkipped={() =>
            downloadCheckedSkipped(
              check.fileName,
              check.columns,
              check.rows.filter((row) => row.outcome === 'skipped'),
            )
          }
          onChooseAnother={() => {
            setCheck(null);
            fileInputRef.current?.click();
          }}
        />
      ) : null}
      {progress ? <ImportingDialog total={progress.total} done={progress.done} /> : null}
      {details ? (
        <ImportDetailsDialog
          record={details}
          onClose={() => setDetails(null)}
          isDownloading={downloadingId === details.id}
          onDownloadSkipped={() => void downloadImportSkipped(details)}
        />
      ) : null}
    </>
  );
}
