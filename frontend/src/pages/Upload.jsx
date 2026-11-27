import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  BookMarked,
  CheckCircle2,
  CloudUpload,
  Eye,
  FileText,
  Flame,
  Layers,
  MessageSquareText,
  Play,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api';
import {
  GlassButton,
  GlassCard,
  GlassEmptyState,
  GlassModal,
  GlassProgressBar,
  GlassTooltip,
  TriageStatusDot,
} from '../components/glass';

const DOC_TYPE_OPTIONS = [
  { val: 'notes', label: 'Study Material', sub: 'Textbook, notes, or lecture PDF' },
  { val: 'syllabus', label: 'Syllabus', sub: 'Course outline or unit list' },
  { val: 'past_paper', label: 'Past Papers', sub: 'Previous exam questions' },
];

function splitFilename(filename) {
  const dotIdx = filename.lastIndexOf('.');
  if (dotIdx <= 0) return { stem: filename, ext: '' };
  return { stem: filename.slice(0, dotIdx), ext: filename.slice(dotIdx) };
}

export default function Upload({
  documents,
  topics,
  selectedDocIds = [],
  onChangeSelectedDocs,
  onRefreshAll,
  onNavigate,
  onAskTopic,
  onQuizTopic,
}) {
  const [docType, setDocType] = useState('notes');
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [buildingTopics, setBuildingTopics] = useState(false);
  const [convertingCategory, setConvertingCategory] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [chunkModalData, setChunkModalData] = useState(null);
  const fileInputRef = useRef(null);

  const acceptFiles = (fileList) => {
    const valid = Array.from(fileList || []).filter((f) =>
      /\.(pdf|txt|md)$/i.test(f.name)
    );
    if (valid.length === 0 && fileList?.length > 0) {
      setErrorMsg('Only .pdf, .txt, and .md files are supported.');
      return;
    }
    setErrorMsg('');
    setSelectedFiles(valid);
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!selectedFiles.length) return;
    setUploading(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await api.uploadDocuments(docType, selectedFiles);
      const count = res.uploaded?.length || 0;
      const topicCount = res.topics?.length || 0;
      setStatusMsg(
        `Indexed ${count} file(s) in ChromaDB and extracted ${topicCount} topic(s) into your Topic Map.`
      );
      setSelectedFiles([]);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await onRefreshAll();
    } catch (err) {
      setErrorMsg(err.message || 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleBuildTopics = async () => {
    setBuildingTopics(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await api.buildTopics(selectedDocIds.length > 0 ? selectedDocIds : null);
      setStatusMsg(
        `Topic Map rebuilt: ${res.topics.length} topic(s) mapped${
          selectedDocIds.length > 0 ? ` from ${selectedDocIds.length} selected PDF(s)` : ''
        }.`
      );
      await onRefreshAll();
    } catch (err) {
      setErrorMsg(err.message || 'Could not build Topic Map.');
    } finally {
      setBuildingTopics(false);
    }
  };

  const toggleDocSelection = (docId) => {
    if (!onChangeSelectedDocs) return;
    onChangeSelectedDocs((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const handleConvertSelectedCategory = async (targetDocType = 'notes') => {
    if (!selectedDocIds.length) return;
    setConvertingCategory(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await api.updateDocumentsCategory(selectedDocIds, targetDocType);
      const label =
        DOC_TYPE_OPTIONS.find((opt) => opt.val === targetDocType)?.label || targetDocType;
      setStatusMsg(
        `Converted ${res.updated_ids?.length || selectedDocIds.length} selected PDF(s) to ${label} and updated Topic Map (${res.topics?.length || 0} topic(s)).`
      );
      await onRefreshAll();
    } catch (err) {
      setErrorMsg(err.message || 'Could not convert document category.');
    } finally {
      setConvertingCategory(false);
    }
  };

  const handleClearWorkspace = async () => {
    setClearing(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      await api.resetWorkspace();
      setStatusMsg('Workspace cleared. Upload any PDF or text file to start fresh.');
      await onRefreshAll();
    } catch (err) {
      setErrorMsg(err.message || 'Could not clear workspace.');
    } finally {
      setClearing(false);
    }
  };

  const handleDeleteDoc = async (docId) => {
    setErrorMsg('');
    setStatusMsg('');
    try {
      await api.deleteDocument(docId);
      setStatusMsg('Document removed and Topic Map updated.');
      await onRefreshAll();
    } catch (err) {
      setErrorMsg(err.message || 'Could not delete document.');
    }
  };

  const handleInspectChunks = async (docId) => {
    try {
      const data = await api.getDocumentChunks(docId);
      setChunkModalData(data);
    } catch (err) {
      setErrorMsg(err.message || 'Could not load document chunks.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-[28px] sm:text-[32px] font-medium text-[var(--text-primary)] tracking-[-0.02em]">
              Upload Material &amp; Topic Map
            </h1>
            <GlassTooltip
              label="How ingestion and topic extraction work"
              text="PDFs are parsed page-by-page using PyMuPDF layout and heading detection, chunked with overlap, and indexed in ChromaDB for Stage A retrieval."
            />
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            Upload your syllabus, lecture notes, textbook PDFs, or past papers to build a cited topic map
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {documents.length > 0 && (
            <GlassButton
              variant="danger"
              onClick={handleClearWorkspace}
              disabled={clearing}
            >
              <RotateCcw className="size-4" strokeWidth={1.5} aria-hidden="true" />
              <span>{clearing ? 'Clearing...' : 'Reset workspace'}</span>
            </GlassButton>
          )}
          <GlassButton
            variant="primary"
            onClick={() => onNavigate('quiz')}
            disabled={topics.length === 0}
          >
            <Play className="size-4" strokeWidth={1.5} aria-hidden="true" />
            <span>Start diagnostic quiz</span>
          </GlassButton>
        </div>
      </div>

      {statusMsg && (
        <div
          role="status"
          className="glass-card px-4 py-3 text-sm font-medium text-[var(--accent-emerald)] flex items-center gap-2"
          style={{ background: 'var(--strong-bg)', borderColor: 'var(--strong-border)' }}
        >
          <CheckCircle2 className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="glass-card px-4 py-3 text-sm font-medium text-[var(--accent-rose)] flex items-center gap-2"
          style={{ background: 'var(--weak-bg)', borderColor: 'var(--weak-border)' }}
        >
          <AlertCircle className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Left: Sticky Upload Glass Panel */}
        <GlassCard
          elevated
          className="lg:col-span-5 lg:sticky lg:top-4 self-start p-5 sm:p-6 space-y-5 lg:max-h-[calc(100dvh-7.5rem)] lg:overflow-y-auto"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-medium text-[var(--text-primary)]">
              Upload study files
            </h2>
            <span className="text-xs font-mono-meta text-[var(--text-muted)]">.pdf · .txt · .md</span>
          </div>

          <form onSubmit={handleUpload} className="space-y-4">
            <fieldset className="space-y-2">
              <legend className="text-xs font-medium text-[var(--text-muted)] mb-1.5">
                Document category
              </legend>
              <div className="grid gap-2">
                {DOC_TYPE_OPTIONS.map((opt) => {
                  const selected = docType === opt.val;
                  return (
                    <label
                      key={opt.val}
                      className={`flex items-center gap-3 rounded-lg border px-3.5 py-2.5 text-sm cursor-pointer transition-colors ${
                        selected
                          ? 'border-[var(--brand-border)] text-[var(--text-primary)]'
                          : 'border-[var(--glass-border)] bg-[var(--glass-subtle)] text-[var(--text-secondary)] hover:border-[var(--glass-border-strong)]'
                      }`}
                      style={selected ? { background: 'var(--brand-bg)' } : undefined}
                    >
                      <input
                        type="radio"
                        name="doc_type"
                        value={opt.val}
                        checked={selected}
                        onChange={() => setDocType(opt.val)}
                      />
                      <div className="min-w-0">
                        <span className="font-medium block text-[13px]">{opt.label}</span>
                        <span className="text-xs text-[var(--text-muted)] block">
                          {opt.sub}
                        </span>
                      </div>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            {/* Drag-and-Drop Frosted Zone */}
            <div>
              <label htmlFor="material-file-input" className="visually-hidden">
                Select PDF or text files to upload
              </label>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  acceptFiles(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`rounded-xl border border-dashed p-6 text-center cursor-pointer transition-colors ${
                  isDragging
                    ? 'border-[var(--accent-blue)]'
                    : 'border-[var(--glass-border-strong)] hover:border-[var(--accent-blue)]'
                }`}
                style={{
                  background: isDragging ? 'var(--brand-bg)' : 'var(--glass-subtle)',
                }}
              >
                <div className="size-10 mx-auto rounded-lg grid place-items-center mb-3 border border-[var(--glass-border-strong)] bg-[var(--glass-base)]">
                  <CloudUpload
                    className="size-4 text-[var(--accent-blue)]"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                </div>
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  Drop PDF or text files here, or browse
                </p>
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  Multi-file upload · Preserves page and section metadata
                </p>
                <input
                  ref={fileInputRef}
                  id="material-file-input"
                  type="file"
                  multiple
                  accept=".pdf,.txt,.md"
                  onChange={(e) => acceptFiles(e.target.files)}
                  className="visually-hidden"
                />
              </div>

              {selectedFiles.length > 0 && (
                <ul className="mt-3 space-y-1.5">
                  {selectedFiles.map((f, idx) => (
                    <li
                      key={`${f.name}-${idx}`}
                      className="glass-subtle px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="truncate font-medium text-[var(--text-primary)]">
                        {f.name}{' '}
                        <span className="text-[var(--text-muted)]">
                          ({Math.max(1, Math.round(f.size / 1024))} KB)
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedFiles((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`Remove ${f.name}`}
                        className="text-[var(--text-muted)] hover:text-[var(--accent-rose)] p-0.5 cursor-pointer"
                      >
                        <X className="size-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {uploading && (
              <div className="space-y-1.5">
                <p className="text-xs text-[var(--accent-blue)] font-medium">
                  Parsing PDF pages, indexing vectors &amp; mapping topics...
                </p>
                <GlassProgressBar label="Uploading and indexing material" />
              </div>
            )}

            <GlassButton
              type="submit"
              variant="primary"
              disabled={uploading || selectedFiles.length === 0}
              className="w-full !py-2.5"
            >
              {uploading ? 'Processing Documents...' : 'Upload & Extract Topics'}
            </GlassButton>
          </form>

          {/* Uploaded Files List */}
          <div className="pt-5 border-t border-[var(--glass-border)] space-y-3">
            <h3 className="text-xs font-medium text-[var(--text-muted)]">
              Indexed documents ({documents.length})
            </h3>
            {documents.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">
                No documents indexed yet. Upload a file above to get started
              </p>
            ) : (
              <ul className="space-y-2">
                {documents.map((doc) => {
                  const { stem, ext } = splitFilename(doc.filename);
                  const isSelected = selectedDocIds.includes(doc.id);
                  return (
                    <li
                      key={doc.id}
                      className="glass-subtle p-3 flex items-center justify-between gap-2 transition-colors hover:border-[var(--glass-border-strong)]"
                      style={
                        isSelected
                          ? { background: 'var(--brand-bg)', borderColor: 'var(--brand-border)' }
                          : undefined
                      }
                    >
                      <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleDocSelection(doc.id)}
                          aria-label={`Select ${doc.filename} for topic map or quiz`}
                          className="shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-sm font-medium min-w-0 text-[var(--text-primary)]">
                            <FileText
                              className="size-4 shrink-0 text-[var(--accent-blue)]"
                              strokeWidth={1.5}
                              aria-hidden="true"
                            />
                            <span className="filename-trunc">
                              <span>{stem}</span>
                              {ext}
                            </span>
                          </div>
                          <p className="text-xs font-mono-meta text-[var(--text-muted)] mt-0.5">
                            {doc.doc_type} · {doc.page_count}p · {doc.chunk_count} chunks
                          </p>
                        </div>
                      </label>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleInspectChunks(doc.id)}
                          aria-label={`Inspect indexed chunks for ${doc.filename}`}
                          className="glass-btn glass-btn-secondary !min-block-size-8 !min-inline-size-8 !p-1.5"
                        >
                          <Eye className="size-4" strokeWidth={1.5} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDoc(doc.id)}
                          aria-label={`Delete ${doc.filename}`}
                          className="glass-btn glass-btn-danger !min-block-size-8 !min-inline-size-8 !p-1.5"
                        >
                          <Trash2 className="size-4" strokeWidth={1.5} aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {selectedDocIds.length > 0 && (
              <div
                className="rounded-xl border p-4 space-y-3"
                style={{
                  background: 'var(--brand-bg)',
                  borderColor: 'var(--brand-border)',
                }}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium font-mono-meta text-[var(--text-primary)]">
                    {selectedDocIds.length} PDF(s) selected
                  </span>
                  <button
                    type="button"
                    onClick={() => onChangeSelectedDocs?.([])}
                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)] underline cursor-pointer"
                  >
                    Clear
                  </button>
                </div>

                <div className="flex flex-col gap-2">
                  <GlassButton
                    type="button"
                    variant="primary"
                    onClick={() => handleConvertSelectedCategory('notes')}
                    disabled={convertingCategory}
                    className="w-full !min-block-size-9 !py-1.5 !text-xs"
                  >
                    <BookMarked className="size-4" strokeWidth={1.5} aria-hidden="true" />
                    <span>
                      {convertingCategory
                        ? 'Converting...'
                        : 'Convert to Study Material'}
                    </span>
                  </GlassButton>

                  {docType !== 'notes' && (
                    <GlassButton
                      type="button"
                      variant="secondary"
                      onClick={() => handleConvertSelectedCategory(docType)}
                      disabled={convertingCategory}
                      className="w-full !min-block-size-9 !py-1.5 !text-xs"
                    >
                      <span>
                        Convert to{' '}
                        {DOC_TYPE_OPTIONS.find((o) => o.val === docType)?.label}
                      </span>
                    </GlassButton>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <GlassButton
                      type="button"
                      variant="secondary"
                      onClick={handleBuildTopics}
                      disabled={buildingTopics}
                      className="!min-block-size-9 !py-1.5 !px-2.5 !text-xs"
                    >
                      <Layers className="size-4 text-[var(--accent-blue)]" strokeWidth={1.5} aria-hidden="true" />
                      <span>{buildingTopics ? 'Mapping...' : 'Map selected'}</span>
                    </GlassButton>
                    <GlassButton
                      type="button"
                      variant="secondary"
                      onClick={() => onNavigate('quiz')}
                      disabled={topics.length === 0}
                      className="!min-block-size-9 !py-1.5 !px-2.5 !text-xs"
                    >
                      <Play className="size-4 text-[var(--accent-blue)]" strokeWidth={1.5} aria-hidden="true" />
                      <span>Quiz selected</span>
                    </GlassButton>
                  </div>
                </div>
              </div>
            )}
          </div>
        </GlassCard>

        {/* Right / Middle: Extracted Topic Map */}
        <GlassCard elevated className="lg:col-span-7 p-5 sm:p-6 space-y-5 min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Layers className="size-4 text-[var(--accent-blue)] shrink-0" strokeWidth={1.5} aria-hidden="true" />
                <h2 className="text-base font-medium text-[var(--text-primary)]">
                  Extracted Topic Map &amp; Exam Weightage
                </h2>
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                Structured syllabus hierarchy cross-referenced with past-paper question frequency
              </p>
            </div>
            <GlassButton
              variant="secondary"
              onClick={handleBuildTopics}
              disabled={buildingTopics || documents.length === 0}
              className="shrink-0 !min-block-size-8 !py-1.5 !px-3.5 !text-xs"
            >
              <BookMarked className="size-4 text-[var(--accent-blue)]" strokeWidth={1.5} aria-hidden="true" />
              <span>
                {buildingTopics
                  ? 'Mapping...'
                  : selectedDocIds.length > 0
                  ? `Map selected (${selectedDocIds.length})`
                  : 'Rebuild topic map'}
              </span>
            </GlassButton>
          </div>

          {buildingTopics && <GlassProgressBar label="Rebuilding topic map" />}

          {topics.length === 0 ? (
            <GlassEmptyState
              icon={Layers}
              title="No topics extracted yet"
              description="Upload any PDF or text study material on the left to extract headings, key concepts, and subtopics"
            />
          ) : (
            <ol className="space-y-4">
              {topics.map((topic, idx) => (
                <li key={topic.id}>
                  <GlassCard interactive className="p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <h3 className="font-medium text-base text-[var(--text-primary)] leading-snug min-w-[180px] flex-1">
                        <span className="font-mono-meta text-[var(--text-muted)] mr-1.5">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        {topic.title}
                      </h3>

                      <span
                        className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-mono-meta shrink-0"
                        style={
                          topic.weight_tier === 'High'
                            ? {
                                background: 'var(--weak-bg)',
                                borderColor: 'var(--weak-border)',
                                color: 'var(--accent-rose)',
                              }
                            : topic.weight_tier === 'Medium'
                            ? {
                                background: 'var(--medium-bg)',
                                borderColor: 'var(--medium-border)',
                                color: 'var(--accent-amber)',
                              }
                            : {
                                background: 'var(--glass-subtle)',
                                borderColor: 'var(--glass-border)',
                                color: 'var(--text-secondary)',
                              }
                        }
                      >
                        <TriageStatusDot
                          status={
                            topic.weight_tier === 'High'
                              ? 'weak'
                              : topic.weight_tier === 'Medium'
                              ? 'medium'
                              : 'brand'
                          }
                        />
                        <span>
                          {topic.past_paper_frequency} past Qs · {topic.weight_tier}
                        </span>
                      </span>
                    </div>

                    <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">
                      {topic.description}
                    </p>

                    {topic.subtopics?.length > 0 && (
                      <ul className="flex flex-wrap gap-1.5">
                        {topic.subtopics.map((sub) => (
                          <li
                            key={sub}
                            className="rounded-md border border-[var(--glass-border)] bg-[var(--glass-subtle)] px-2.5 py-1 text-xs text-[var(--text-secondary)]"
                          >
                            {sub}
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-[var(--glass-border)]">
                      <div className="min-w-0 flex-1 text-xs text-[var(--text-muted)]">
                        {topic.matched_questions?.length > 0 ? (
                          <details>
                            <summary className="cursor-pointer font-medium text-[var(--accent-blue)] hover:underline">
                              View {topic.matched_questions.length} matched past-paper question(s)
                            </summary>
                            <ul className="mt-2 space-y-1.5 pl-3 border-l border-[var(--glass-border-strong)]">
                              {topic.matched_questions.map((mq, i) => (
                                <li key={i} className="text-[var(--text-secondary)]">
                                  <span className="font-mono-meta text-[var(--text-primary)]">
                                    [{mq.citation}]
                                  </span>{' '}
                                  {mq.question}
                                </li>
                              ))}
                            </ul>
                          </details>
                        ) : (
                          <span className="font-mono-meta">Indexed in vector store</span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0 ml-auto">
                        <GlassButton
                          variant="secondary"
                          onClick={() => onAskTopic(topic)}
                          className="!min-block-size-8 !py-1 !px-3 !text-xs"
                        >
                          <MessageSquareText
                            className="size-4 text-[var(--accent-blue)]"
                            strokeWidth={1.5}
                            aria-hidden="true"
                          />
                          <span>Explain</span>
                        </GlassButton>

                        <GlassButton
                          variant="primary"
                          onClick={() => onQuizTopic(topic.id)}
                          className="!min-block-size-8 !py-1 !px-3 !text-xs"
                        >
                          <Play className="size-4" strokeWidth={1.5} aria-hidden="true" />
                          <span>Quiz topic</span>
                        </GlassButton>
                      </div>
                    </div>
                  </GlassCard>
                </li>
              ))}
            </ol>
          )}
        </GlassCard>
      </div>

      {/* Indexed Chunks Inspector Modal */}
      <GlassModal
        isOpen={Boolean(chunkModalData)}
        onClose={() => setChunkModalData(null)}
        title={chunkModalData ? `Indexed Chunks: ${chunkModalData.document.filename}` : 'Chunks'}
      >
        {chunkModalData && (
          <div className="space-y-3">
            <p className="text-xs text-[var(--text-secondary)]">
              Stored in ChromaDB with immutable page and section heading metadata for Stage A citations.
            </p>
            {chunkModalData.chunks.map((c) => (
              <div key={c.id} className="glass-subtle p-3.5 text-sm space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-[var(--accent-blue)]">
                    Page {c.page_number} — {c.section_heading}
                  </span>
                  <span className="text-[var(--text-muted)] tabular-nums">
                    Chunk #{c.chunk_index + 1}
                  </span>
                </div>
                <p className="text-[13px] text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed">
                  {c.text}
                </p>
              </div>
            ))}
          </div>
        )}
      </GlassModal>
    </div>
  );
}
