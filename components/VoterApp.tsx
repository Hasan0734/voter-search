"use client";

/**
 * Main client app: state, upload queue, search, datasets.
 *
 * Data flow:
 *   PDF file -> lib/ec-parser (raw glyph parser) -> fallback PDF.js
 *            -> Dataset -> IndexedDB (lib/db) -> search (lib/search)
 *
 * To add a backend later (auth, cloud sync, payments), replace the
 * lib/db calls with API calls — component structure stays the same.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AdvancedSearch from "./AdvancedSearch";
import DatasetList from "./DatasetList";
import Header from "./Header";
import HeroSearch from "./HeroSearch";
import LandingSections from "./LandingSections";
import MobileBottomBar from "./MobileBottomBar";
import StatsBar from "./StatsBar";
import UploadDropzone, { type UploadState } from "./UploadDropzone";
import VoterCard from "./VoterCard";
import VoterDetailModal from "./VoterDetailModal";
import {
  clearAllDatasets,
  datasetKey,
  deleteDataset,
  loadDatasets,
  saveDataset,
} from "@/lib/db";
import { areaLabelFromMeta, parseEcPdf } from "@/lib/ec-parser";
import {
  datasetsToBackup,
  downloadTextFile,
  parseBackup,
  recordsToCsv,
} from "@/lib/export";
import { parsePdfWithPdfJs, parseTextList } from "@/lib/pdf-fallback";
import { sampleDataset } from "@/lib/sample-data";
import { searchRecords, toBanglaNumber } from "@/lib/search";
import {
  EMPTY_FILTERS,
  type Dataset,
  type ParseResult,
  type SearchFilters,
  type VoterRecord,
  type VoterStatus,
} from "@/lib/types";

const PAGE_SIZE = 60;
const STATUS_CHIPS: Array<{ value: VoterStatus | "all"; label: string }> = [
  { value: "all", label: "সব" },
  { value: "active", label: "সক্রিয়" },
  { value: "migrated", label: "মাইগ্রেট" },
  { value: "deleted", label: "কর্তন" },
];

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export default function VoterApp() {
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [filters, setFilters] = useState<SearchFilters>(EMPTY_FILTERS);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [selected, setSelected] = useState<VoterRecord | null>(null);
  const [uploads, setUploads] = useState<UploadState[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const pickerRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLElement>(null);
  const listsRef = useRef<HTMLElement>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3600);
  }, []);

  useEffect(() => {
    loadDatasets()
      .then(setDatasets)
      .catch(() => showToast("সংরক্ষিত ডেটা পড়া যায়নি"))
      .finally(() => setLoaded(true));
  }, [showToast]);

  const allRecords = useMemo(
    () => datasets.flatMap((d) => d.records),
    [datasets],
  );
  const stats = useMemo(
    () => ({
      total: allRecords.length,
      active: allRecords.filter((r) => r.status === "active").length,
      migrated: allRecords.filter((r) => r.status === "migrated").length,
      deleted: allRecords.filter((r) => r.status === "deleted").length,
      files: datasets.length,
    }),
    [allRecords, datasets.length],
  );
  const { results } = useMemo(
    () => searchRecords(allRecords, filters),
    [allRecords, filters],
  );
  const hasData = datasets.length > 0;

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [filters]);

  const scrollToResults = useCallback(() => {
    resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);
  const scrollToLists = useCallback(() => {
    listsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);
  const openPicker = useCallback(() => {
    scrollToLists();
    // Let the scroll start, then open the picker (also works from header).
    setTimeout(() => pickerRef.current?.click(), 250);
  }, [scrollToLists]);

  /** Stamp ids/area on parsed records and persist, replacing same-area data. */
  const storeParsed = useCallback(
    async (fileName: string, parsed: ParseResult): Promise<Dataset> => {
      const id = newId();
      const areaLabel = areaLabelFromMeta(parsed.meta);
      const dataset: Dataset = {
        id,
        fileName,
        uploadedAt: Date.now(),
        meta: parsed.meta,
        parser: parsed.parser,
        records: parsed.records.map((r) => ({
          ...r,
          id: `${id}:${r.serial}`,
          datasetId: id,
          areaLabel,
        })),
      };
      const key = datasetKey(dataset);
      setDatasets((prev) => {
        const replaced = prev.filter((d) => datasetKey(d) === key);
        replaced.forEach((d) => void deleteDataset(d.id));
        return [...prev.filter((d) => datasetKey(d) !== key), dataset];
      });
      await saveDataset(dataset);
      return dataset;
    },
    [],
  );

  const handleFiles = useCallback(
    async (files: File[]) => {
      const queue: UploadState[] = files.map((file) => ({
        id: newId(),
        name: file.name,
        status: "waiting",
        page: 0,
        totalPages: 0,
      }));
      setUploads((prev) => [...queue, ...prev].slice(0, 12));

      const update = (id: string, patch: Partial<UploadState>) =>
        setUploads((prev) =>
          prev.map((u) => (u.id === id ? { ...u, ...patch } : u)),
        );

      // Sequential queue: one bad file must not fail the batch.
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        const uploadId = queue[i].id;
        update(uploadId, { status: "parsing" });
        try {
          let parsed: ParseResult | null = null;
          if (/\.txt$/i.test(file.name)) {
            parsed = parseTextList(await file.text());
          } else {
            const buffer = await file.arrayBuffer();
            const onProgress = ({ page, totalPages }: { page: number; totalPages: number }) =>
              update(uploadId, { page, totalPages });
            parsed = await parseEcPdf(buffer, onProgress);
            if (!parsed) {
              parsed = await parsePdfWithPdfJs(buffer, onProgress);
            }
          }
          if (!parsed) {
            update(uploadId, {
              status: "error",
              message:
                "এই PDF থেকে ভোটারের তথ্য পড়া যায়নি। স্ক্যান করা ছবির PDF হলে টেক্সট PDF ব্যবহার করুন।",
            });
            continue;
          }
          const dataset = await storeParsed(file.name, parsed);
          update(uploadId, {
            status: "done",
            message: `${toBanglaNumber(dataset.records.length)} জন ভোটার পাওয়া গেছে — ${areaLabelFromMeta(dataset.meta)}`,
          });
          showToast(
            `${areaLabelFromMeta(dataset.meta)}: ${toBanglaNumber(dataset.records.length)} জন ভোটার যোগ হয়েছে`,
          );
        } catch {
          update(uploadId, {
            status: "error",
            message: "ফাইলটি পড়তে সমস্যা হয়েছে। অন্য PDF দিয়ে চেষ্টা করুন।",
          });
        }
      }
    },
    [showToast, storeParsed],
  );

  const handleSample = useCallback(async () => {
    const sample = sampleDataset();
    setDatasets((prev) => [...prev.filter((d) => d.id !== "sample"), sample]);
    await saveDataset(sample);
    showToast("নমুনা ডেটা যোগ হয়েছে — এখন খুঁজে দেখুন");
    scrollToResults();
  }, [scrollToResults, showToast]);

  const handleDeleteDataset = useCallback(
    async (id: string) => {
      setDatasets((prev) => prev.filter((d) => d.id !== id));
      await deleteDataset(id);
      showToast("তালিকা মুছে ফেলা হয়েছে");
    },
    [showToast],
  );

  const handleImportBackup = useCallback(
    async (file: File) => {
      try {
        const imported = parseBackup(await file.text());
        for (const dataset of imported) {
          await saveDataset({ ...dataset, parser: "import" });
        }
        setDatasets(await loadDatasets());
        showToast(`${toBanglaNumber(imported.length)}টি তালিকা ব্যাকআপ থেকে ফিরিয়ে আনা হয়েছে`);
      } catch {
        showToast("ব্যাকআপ ফাইলটি ঠিক নয়");
      }
    },
    [showToast],
  );

  return (
    <div id="top">
      <Header onUploadClick={openPicker} />

      <HeroSearch
        query={filters.query}
        onQueryChange={(query) => setFilters((f) => ({ ...f, query }))}
        onSubmit={scrollToResults}
        hasData={hasData}
        onUploadClick={openPicker}
        onSampleClick={handleSample}
      />

      {hasData && <StatsBar {...stats} />}

      {/* ---------- Results ---------- */}
      <section className="block" ref={resultsRef} aria-label="ভোটার তালিকা">
        <div className="container">
          <div className="section-head">
            <div>
              <h2>ভোটার তালিকা</h2>
              <p className="sub" style={{ marginBottom: 0 }}>
                কার্ডে ট্যাপ করলে পুরো তথ্য ও স্লিপ পাবেন।
              </p>
            </div>
            <button
              type="button"
              className="btn small secondary"
              onClick={() => setAdvancedOpen((open) => !open)}
              aria-expanded={advancedOpen}
            >
              বিস্তারিত খোঁজ {advancedOpen ? "▲" : "▼"}
            </button>
          </div>

          {hasData && (
            <div className="search-pill sticky-search" role="search">
              <input
                type="search"
                inputMode="search"
                enterKeyHint="search"
                value={filters.query}
                onChange={(e) => setFilters((f) => ({ ...f, query: e.target.value }))}
                placeholder="নাম, ভোটার নং, ক্রমিক নং, পিতা, জন্ম সাল…"
                aria-label="ভোটার খুঁজুন"
              />
              {filters.query && (
                <button
                  type="button"
                  className="btn small secondary"
                  onClick={() => setFilters((f) => ({ ...f, query: "" }))}
                >
                  মুছুন
                </button>
              )}
            </div>
          )}

          <div className="filter-row" aria-label="ফিল্টার">
            {STATUS_CHIPS.map((chip) => (
              <button
                key={chip.value}
                type="button"
                className={`chip${filters.status === chip.value ? " active" : ""}`}
                onClick={() => setFilters((f) => ({ ...f, status: chip.value }))}
              >
                {chip.label}
              </button>
            ))}
            {datasets.length > 1 && (
              <select
                className="input"
                aria-label="এলাকা বেছে নিন"
                value={filters.area}
                onChange={(e) => setFilters((f) => ({ ...f, area: e.target.value }))}
              >
                <option value="all">সব এলাকা</option>
                {datasets.map((d) => (
                  <option key={d.id} value={d.id}>
                    {areaLabelFromMeta(d.meta)}
                  </option>
                ))}
              </select>
            )}
          </div>

          {advancedOpen && (
            <AdvancedSearch filters={filters} onChange={setFilters} />
          )}

          {!loaded ? (
            <div className="empty">
              <div className="big">লোড হচ্ছে…</div>
              সংরক্ষিত তালিকা পড়া হচ্ছে।
            </div>
          ) : !hasData ? (
            <div className="empty">
              <div className="big">এখনো কোনো তালিকা নেই</div>
              <p>
                ভোটার তালিকার PDF আপলোড করলেই এখানে সব ভোটার দেখা যাবে,
                আর যেকোনো কিছু দিয়ে খুঁজতে পারবেন।
              </p>
              <div className="hero-actions">
                <button type="button" className="btn" onClick={openPicker}>
                  PDF আপলোড করুন
                </button>
                <button type="button" className="btn secondary" onClick={handleSample}>
                  নমুনা ডেটা দিয়ে দেখুন
                </button>
              </div>
            </div>
          ) : results.length === 0 ? (
            <div className="empty">
              <div className="big">কোনো ভোটার পাওয়া যায়নি</div>
              <p>বানান বা সংখ্যা বদলে আবার চেষ্টা করুন — বাংলা/ইংরেজি দুই সংখ্যাই চলবে।</p>
              <button
                type="button"
                className="btn secondary"
                onClick={() => setFilters(EMPTY_FILTERS)}
              >
                সব ফিল্টার মুছুন
              </button>
            </div>
          ) : (
            <>
              <p className="result-count">
                {toBanglaNumber(results.length)} জন ভোটার পাওয়া গেছে
              </p>
              <div className="results-grid">
                {results.slice(0, visibleCount).map((record) => (
                  <VoterCard
                    key={record.id}
                    record={record}
                    query={filters.query}
                    onSelect={setSelected}
                  />
                ))}
              </div>
              {visibleCount < results.length && (
                <div className="load-more">
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                  >
                    আরও দেখুন ({toBanglaNumber(results.length - visibleCount)} জন বাকি)
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* ---------- My lists / upload ---------- */}
      <section className="block" id="lists" ref={listsRef} aria-label="আমার তালিকা">
        <div className="container">
          <h2>আমার তালিকা</h2>
          <p className="sub">
            আপলোড করা প্রতিটি PDF আলাদা তালিকা হিসেবে এই ব্রাউজারে থাকে।
            একই এলাকার PDF আবার দিলে পুরনোটা বদলে যাবে, ডুপ্লিকেট হবে না।
          </p>
          <UploadDropzone uploads={uploads} onFiles={handleFiles} pickerRef={pickerRef} />
          <DatasetList datasets={datasets} onDelete={handleDeleteDataset} />

          {hasData && (
            <div className="actions-row">
              <button
                type="button"
                className="btn small secondary"
                onClick={() =>
                  downloadTextFile(
                    "voter-results.csv",
                    recordsToCsv(results),
                    "text/csv;charset=utf-8",
                  )
                }
              >
                ফলাফল CSV এক্সপোর্ট
              </button>
              <button
                type="button"
                className="btn small secondary"
                onClick={() =>
                  downloadTextFile(
                    "voter-list-backup.json",
                    datasetsToBackup(datasets),
                    "application/json",
                  )
                }
              >
                JSON ব্যাকআপ ডাউনলোড
              </button>
              <button
                type="button"
                className="btn small secondary"
                onClick={() => backupInputRef.current?.click()}
              >
                ব্যাকআপ ফিরিয়ে আনুন
              </button>
              <input
                ref={backupInputRef}
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleImportBackup(file);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                className="btn small secondary"
                onClick={async () => {
                  if (!window.confirm("সব তালিকা মুছে ফেলবেন?")) return;
                  setDatasets([]);
                  await clearAllDatasets();
                  showToast("সব তালিকা মুছে ফেলা হয়েছে");
                }}
              >
                সব ডেটা মুছুন
              </button>
            </div>
          )}
        </div>
      </section>

      <LandingSections />

      <footer className="site">
        <div className="container">
          <strong style={{ color: "var(--ink)" }}>ভোটার খুঁজুন</strong> — ভোটার
          তালিকার PDF থেকে সেকেন্ডেই ভোটার খুঁজুন। সব ডেটা আপনার ব্রাউজারেই থাকে।
        </div>
      </footer>

      <MobileBottomBar
        onSearch={() => {
          document
            .getElementById("search")
            ?.scrollIntoView({ behavior: "smooth" });
        }}
        onLists={scrollToLists}
        onUpload={openPicker}
      />

      {selected && (
        <VoterDetailModal
          record={selected}
          onClose={() => setSelected(null)}
          onToast={showToast}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
