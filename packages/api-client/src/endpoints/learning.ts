/** Learning endpoints: the classroom, playback, progress, notes, My Learning and certificates. See docs/api/rest-contract.md. */
import type { Certificate, Classroom, ItemContent, ItemKind, LearningEntry, LearningSummary, Note, OfflineDownload, OfflineValidation, Page, Playback, ProgressBeat, ProgressResult, CourseCard } from "@open-lms/types";
import { enc, type Helpers, type PageQuery } from "./helpers";

export interface BookmarkEntry {
  item: { id: string; title: string; kind: ItemKind };
  course: { slug: string; title: string };
  createdAt: string;
}

export function learningEndpoints(h: Helpers) {
  const { get, post, put, patch, del, pq, download } = h;

  const learn = {
    classroom: (courseSlug: string) => get<Classroom>(`/learn/${enc(courseSlug)}`),
    item: (itemId: string) => get<ItemContent>(`/learn/items/${enc(itemId)}`),
    /** Mint a playback session or get the tokenized URL/embed. 409 VIDEO_NOT_READY, 409 CONCURRENT_PLAYBACK_LIMIT. */
    playback: (itemId: string) => post<Playback>(`/learn/items/${enc(itemId)}/playback`, {}),
    /** Refresh / validate an active playback session token and detect suspicious drift. */
    playbackHeartbeat: (itemId: string, body: { sessionId: string; playbackToken: string }) =>
      post<{ active: boolean; expiresAt: string; playbackToken?: string; warning?: string | null }>(`/learn/items/${enc(itemId)}/playback/heartbeat`, body),
    /** Report client-side EME/DRM errors, capture warnings, or watermark tamper telemetry. */
    playbackEvent: (
      itemId: string,
      body: { sessionId?: string | null; eventType: string; severity?: "INFO" | "WARNING" | "HIGH"; details?: Record<string, unknown> },
      opts?: { keepalive?: boolean },
    ) => h.http.request<{ recorded: boolean }>("POST", `/learn/items/${enc(itemId)}/playback/event`, { body, keepalive: opts?.keepalive }),
    /** End a playback session cleanly on unmount or lesson switch. */
    playbackEnd: (itemId: string, body: { sessionId: string; playbackToken?: string }, opts?: { keepalive?: boolean }) =>
      h.http.request<void>("POST", `/learn/items/${enc(itemId)}/playback/end`, { body, keepalive: opts?.keepalive }),
    /** A licence to keep this video on this device (mobile app). 409 OFFLINE_DISABLED, DOWNLOADS_NOT_ALLOWED, DOWNLOAD_LIMIT_REACHED... */
    download: (itemId: string, deviceId: string) => post<OfflineDownload>(`/learn/items/${enc(itemId)}/downloads`, { deviceId }),
    /** `keepalive` for the final beat when the tab hides or the player unmounts (sendBeacon cannot carry the bearer token). */
    progress: (itemId: string, beat: ProgressBeat, opts?: { keepalive?: boolean }) =>
      h.http.request<ProgressResult>("POST", `/learn/items/${enc(itemId)}/progress`, { body: beat, keepalive: opts?.keepalive }),
    /** Articles and PDFs only (409 ITEM_COMPLETES_ITSELF otherwise). */
    complete: (itemId: string) => post<ProgressResult>(`/learn/items/${enc(itemId)}/complete`, {}),
    bookmark: (itemId: string) => put(`/learn/items/${enc(itemId)}/bookmark`),
    unbookmark: (itemId: string) => del(`/learn/items/${enc(itemId)}/bookmark`),
    notes: (courseSlug: string, q?: PageQuery & { itemId?: string }) => get<Page<Note>>(`/learn/${enc(courseSlug)}/notes`, pq(q)),
    addNote: (itemId: string, body: { body: string; atSeconds?: number | null }) => post<Note>(`/learn/items/${enc(itemId)}/notes`, body),
    editNote: (noteId: string, body: { body?: string; atSeconds?: number | null }) => patch<Note>(`/learn/notes/${enc(noteId)}`, body),
    deleteNote: (noteId: string) => del(`/learn/notes/${enc(noteId)}`),
  };

  const my = {
    learning: (q?: PageQuery & { status?: "in_progress" | "completed" | "all" }) => get<Page<LearningEntry>>("/my/learning", pq(q)),
    summary: () => get<LearningSummary>("/my/summary"),
    saved: (q?: PageQuery) => get<Page<CourseCard>>("/my/saved", pq(q)),
    bookmarks: (q?: PageQuery) => get<Page<BookmarkEntry>>("/my/bookmarks", pq(q)),
    certificates: () => get<Certificate[]>("/my/certificates"),
    /** Which saved videos may keep playing; delete the `revoked` copies. */
    validateDownloads: (deviceId: string, itemIds: string[]) => post<OfflineValidation>("/my/downloads/validate", { deviceId, itemIds }),
    removeDownload: (itemId: string, deviceId: string) => del(`/my/downloads/${enc(itemId)}`, { deviceId }),
  };

  const certificates = {
    /** Public verification; `pdfUrl` is set only for the owner. */
    verify: (serial: string) => get<Certificate>(`/certificates/${enc(serial)}`),
    /** The owner's PDF (follows the redirect to the signed URL). 409 CERTIFICATE_RENDERING while it is prepared. */
    downloadPdf: (serial: string) => download(`/certificates/${enc(serial)}/pdf`),
  };

  return { learn, my, certificates };
}
