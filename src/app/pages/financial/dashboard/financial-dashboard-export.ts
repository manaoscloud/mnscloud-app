import { buildCsv } from '../../../shared/export/csv';
import {
  escapeHtml,
  printDocumentHtml,
  printKeyValueHtml,
  printListHtml,
  printTableHtml,
} from '../../../shared/print/print-html';

export interface DashboardExportRow {
  indicator: string;
  value: string;
}

export interface DashboardSeriesExportRow {
  bucket: string;
  received: string;
  paid: string;
  net: string;
}

export interface DashboardExportData {
  title: string;
  tenantName: string;
  periodLabel: string;
  generatedAt: string;
  lang: string;
  indicatorHeader: string;
  valueHeader: string;
  tenantLabel: string;
  periodHeaderLabel: string;
  generatedAtLabel: string;
  kpisTitle: string;
  kpis: readonly DashboardExportRow[];
  receivableAgingTitle: string;
  receivableAging: readonly DashboardExportRow[];
  payableAgingTitle: string;
  payableAging: readonly DashboardExportRow[];
  collectionTitle: string;
  collection: readonly DashboardExportRow[];
  seriesTitle: string;
  seriesHeaders: readonly [string, string, string, string];
  series: readonly DashboardSeriesExportRow[];
}

export function buildDashboardCsv(data: DashboardExportData): {
  csv: string;
  rowCount: number;
} {
  const rows: (readonly [string, string])[] = [
    ...data.kpis.map((item) => [item.indicator, item.value] as const),
  ];

  const pushSection = (sectionTitle: string, items: readonly DashboardExportRow[]) => {
    if (!items.length) return;
    rows.push(['', '']);
    rows.push([sectionTitle, '']);
    for (const item of items) {
      rows.push([item.indicator, item.value]);
    }
  };

  pushSection(data.receivableAgingTitle, data.receivableAging);
  pushSection(data.payableAgingTitle, data.payableAging);
  pushSection(data.collectionTitle, data.collection);

  if (data.series.length) {
    rows.push(['', '']);
    rows.push([data.seriesTitle, '']);
    rows.push([
      data.seriesHeaders[0],
      `${data.seriesHeaders[1]} / ${data.seriesHeaders[2]} / ${data.seriesHeaders[3]}`,
    ]);
    for (const point of data.series) {
      rows.push([point.bucket, `${point.received} / ${point.paid} / ${point.net}`]);
    }
  }

  return {
    csv: buildCsv([data.indicatorHeader, data.valueHeader], rows),
    rowCount: rows.length,
  };
}

export function buildDashboardPrintHtml(data: DashboardExportData): string {
  const parts: string[] = [
    `<h1>${escapeHtml(data.title)}</h1>`,
    printKeyValueHtml([
      [data.tenantLabel, data.tenantName || '—'],
      [data.periodHeaderLabel, data.periodLabel],
      [data.generatedAtLabel, data.generatedAt],
    ]),
  ];

  const addSection = (heading: string, items: readonly DashboardExportRow[]) => {
    if (!items.length) return;
    parts.push(`<h2>${escapeHtml(heading)}</h2>`);
    parts.push(
      printTableHtml({
        headers: [data.indicatorHeader, data.valueHeader],
        rows: items.map((item) => [item.indicator, item.value]),
        numericColumns: [1],
      }),
    );
  };

  addSection(data.kpisTitle, data.kpis);
  addSection(data.receivableAgingTitle, data.receivableAging);
  addSection(data.payableAgingTitle, data.payableAging);
  addSection(data.collectionTitle, data.collection);

  if (data.series.length) {
    parts.push(`<h2>${escapeHtml(data.seriesTitle)}</h2>`);
    parts.push(
      printTableHtml({
        headers: data.seriesHeaders,
        rows: data.series.map((point) => [point.bucket, point.received, point.paid, point.net]),
        numericColumns: [1, 2, 3],
      }),
    );
  }

  return printDocumentHtml(data.title, parts.join(''), data.lang);
}

export interface DreExportData {
  title: string;
  tenantName: string;
  periodLabel: string;
  regimeLabel: string;
  generatedAt: string;
  lang: string;
  headers: readonly [string, string];
  rows: readonly (readonly [string, string])[];
}

export function buildDreCsv(data: DreExportData): string {
  return buildCsv(data.headers, data.rows);
}

export function buildDrePrintHtml(data: DreExportData): string {
  return printListHtml({
    title: data.title,
    subtitle: `${data.tenantName ? `${data.tenantName} · ` : ''}${data.periodLabel} · ${data.regimeLabel}`,
    table: {
      headers: data.headers,
      rows: data.rows,
      numericColumns: [1],
    },
    footer: data.generatedAt,
    lang: data.lang,
  });
}
