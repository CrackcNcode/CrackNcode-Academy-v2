"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, Film, ImageUp, Lock, ShieldAlert, ShieldCheck, Trash2, Users } from "lucide-react";
import { isApiError, validateUpload } from "@open-lms/api-client";
import {
  Button, Checkbox, EmptyState, Field, Input, Select, Skeleton, Switch, toast,
} from "@open-lms/ui";
import {
  VIDEO_PROVIDERS, type SessionLimitPolicy, type VideoAccessSeverity, type VideoProvider,
  type VideoSecuritySettings, type WatermarkSize, type WatermarkTimestampFormat,
} from "@open-lms/types";
import { api } from "@/lib/api";
import { shortDate } from "@/lib/admin-ops";
import { errorMessage } from "@/lib/errors";
import { ErrorState } from "@/components/common/states";
import { DynamicWatermark } from "@/components/player";
import { AdminPage, AreaGate, useAdminSession } from "../shell";

const QUERY_KEY = ["admin", "video-security"] as const;

const PROVIDER_META: Record<VideoProvider, { label: string; note: string; keyFlag?: keyof NonNullable<VideoSecuritySettings["providersConfigured"]> }> = {
  EVS: { label: "Euron Video System (EVS)", note: "Signed playback sessions & HLS with viewer binding", keyFlag: "evs" },
  BUNNY: { label: "Bunny Stream", note: "Signed CDN HLS tokens + webhook verification", keyFlag: "bunny" },
  MUX: { label: "Mux Video", note: "RS256 signed JWT playback + storyboard thumbnails", keyFlag: "mux" },
  DRM: { label: "DRM Encrypted (Widevine / FairPlay)", note: "Encrypted EME playback with server license proxy", keyFlag: "drm" },
  HLS: { label: "HTTPS HLS (.m3u8)", note: "Direct tokenized playlist URLs" },
  MP4: { label: "HTTPS MP4", note: "Direct progressive video URLs" },
  YOUTUBE: { label: "YouTube Unlisted", note: "Initial testing & free previews (NO DRM support)" },
};

export function VideoSecurityPage() {
  return (
    <AreaGate area="videoSecurity">
      <VideoSecurityInner />
    </AreaGate>
  );
}

function VideoSecurityInner() {
  const { isSuperAdmin, canPerm } = useAdminSession();
  const canEdit = isSuperAdmin || canPerm("video.security.manage");
  const qc = useQueryClient();

  const settingsQ = useQuery({ queryKey: QUERY_KEY, queryFn: () => api().admin.videoSecurity() });
  const sessionsQ = useQuery({
    queryKey: ["admin", "video-sessions"],
    queryFn: () => api().admin.videoSessions({ activeOnly: false, limit: 50 }),
  });
  const [severity, setSeverity] = useState<VideoAccessSeverity | "ALL">("ALL");
  const logsQ = useQuery({
    queryKey: ["admin", "video-access-logs", severity],
    queryFn: () => api().admin.videoAccessLogs({ severity: severity === "ALL" ? undefined : severity, limit: 50 }),
  });

  const [form, setForm] = useState<VideoSecuritySettings | null>(null);
  const [domainsText, setDomainsText] = useState("");
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (settingsQ.data) {
      setForm(settingsQ.data);
      setDomainsText(settingsQ.data.playback.allowedDomains.join(", "));
      setLogoPreview(settingsQ.data.watermark.logoUrl ?? null);
    }
  }, [settingsQ.data]);

  const saveMut = useMutation({
    mutationFn: () => {
      if (!form) throw new Error("Not loaded");
      const allowedDomains = domainsText
        .split(/[\n,]+/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      return api().admin.updateVideoSecurity({
        watermark: {
          enabled: form.watermark.enabled,
          logoUploadId: form.watermark.logoUploadId,
          opacity: form.watermark.opacity,
          intervalSeconds: form.watermark.intervalSeconds,
          size: form.watermark.size,
          showLogo: form.watermark.showLogo,
          showStudentId: form.watermark.showStudentId,
          showMaskedEmail: form.watermark.showMaskedEmail,
          showFullEmail: !!form.watermark.showFullEmail,
          showTimestamp: form.watermark.showTimestamp,
          timestampFormat: form.watermark.timestampFormat ?? "UTC",
          customText: form.watermark.customText?.trim() || null,
        },
        playback: {
          maxConcurrentSessions: form.playback.maxConcurrentSessions,
          sessionLimitPolicy: form.playback.sessionLimitPolicy,
          tokenTtlSeconds: form.playback.tokenTtlSeconds,
          allowedProviders: form.playback.allowedProviders,
          allowYoutubeOnPaidCourses: form.playback.allowYoutubeOnPaidCourses,
          allowedDomains,
        },
        drm: {
          enabled: form.drm.enabled,
          widevineEnabled: form.drm.widevineEnabled,
          fairplayEnabled: form.drm.fairplayEnabled,
          widevineLicenseUrl: form.drm.widevineLicenseUrl?.trim() || null,
          fairplayLicenseUrl: form.drm.fairplayLicenseUrl?.trim() || null,
          fairplayCertificateUrl: form.drm.fairplayCertificateUrl?.trim() || null,
          blockUnencryptedOnDrmLessons: form.drm.blockUnencryptedOnDrmLessons,
        },
      });
    },
    onSuccess: (next) => {
      qc.setQueryData(QUERY_KEY, next);
      toast.success({ title: "Video security settings saved" });
    },
    onError: (e) => toast.error({ title: isApiError(e) && e.code === "VALIDATION_FAILED" ? e.message : errorMessage(e) }),
  });

  const revokeMut = useMutation({
    mutationFn: (id: string) => api().admin.revokeVideoSession(id, "Revoked from Super Admin Video Security"),
    onSuccess: () => {
      toast.success({ title: "Playback session revoked" });
      void qc.invalidateQueries({ queryKey: ["admin", "video-sessions"] });
      void qc.invalidateQueries({ queryKey: ["admin", "video-access-logs"] });
    },
    onError: (e) => toast.error({ title: isApiError(e) && e.code === "VALIDATION_FAILED" ? e.message : errorMessage(e) }),
  });

  const uploadLogo = async (file: File) => {
    const problem = validateUpload(file);
    if (problem) return toast.error({ title: problem });
    if (!file.type.startsWith("image/")) return toast.error({ title: "Watermark logo must be an image." });
    setUploading(true);
    try {
      const media = await api().media.upload({ purpose: "BRANDING", file });
      setLogoPreview(media.url);
      setForm((f) => (f ? { ...f, watermark: { ...f.watermark, logoUploadId: media.id, logoUrl: media.url } } : f));
    } catch (e) {
      toast.error({ title: errorMessage(e) });
    } finally {
      setUploading(false);
    }
  };

  if (settingsQ.isError) return <ErrorState error={settingsQ.error} onRetry={() => void settingsQ.refetch()} />;
  if (!form) {
    return (
      <AdminPage title="Video Security" description="Configure watermark policies, concurrent stream limits, providers, and DRM." testId="admin-video-security">
        <div className="space-y-4">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      </AdminPage>
    );
  }

  const wm = form.watermark;
  const pb = form.playback;
  const drm = form.drm;

  const toggleProvider = (provider: VideoProvider) => {
    setForm((f) => {
      if (!f) return f;
      const has = f.playback.allowedProviders.includes(provider);
      const next = has ? f.playback.allowedProviders.filter((p) => p !== provider) : [...f.playback.allowedProviders, provider];
      if (!next.length) return f;
      return { ...f, playback: { ...f.playback, allowedProviders: next } };
    });
  };

  return (
    <AdminPage
      title="Video Security & Anti-Piracy"
      description="Control dynamic student watermarks, short-lived playback tokens, concurrent stream limits, DRM license configuration, and access telemetry."
      testId="admin-video-security"
      actions={
        <Button onClick={() => saveMut.mutate()} loading={saveMut.isPending} disabled={!canEdit} data-testid="video-security-save">
          <ShieldCheck className="size-4" /> Save Policy
        </Button>
      }
    >
      <div className="grid gap-8 lg:grid-cols-12">
        {/* Left Column: Watermark Settings & Live Preview */}
        <div className="space-y-6 lg:col-span-6">
          <section className="rounded-card border border-border bg-card p-5">
            <div className="flex items-center justify-between gap-4 border-b border-border pb-4">
              <div>
                <h2 className="font-display text-[16px] font-semibold">Dynamic Student Watermark</h2>
                <p className="text-[12.5px] text-muted-foreground">
                  Overlays server-verified student identity across video & fullscreen playback.
                </p>
              </div>
              <Switch
                checked={wm.enabled}
                disabled={!canEdit}
                onCheckedChange={(v) => setForm({ ...form, watermark: { ...wm, enabled: v } })}
                aria-label="Enable dynamic watermark"
                data-testid="watermark-enabled"
              />
            </div>

            <div className="mt-4 space-y-4">
              {/* Live Watermark Simulation */}
              <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-border bg-gradient-to-br from-slate-950 via-slate-900 to-black text-white">
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center opacity-70">
                  <Film className="mb-2 size-8 text-brand" />
                  <p className="text-[12px] font-medium text-white/75">Live Watermark Overlay Preview</p>
                </div>
                <DynamicWatermark
                  policy={{
                    enabled: wm.enabled,
                    logoUrl: wm.showLogo ? logoPreview : null,
                    opacity: wm.opacity,
                    intervalSeconds: wm.intervalSeconds,
                    size: wm.size,
                    showLogo: wm.showLogo,
                    studentIdLabel: wm.showStudentId ? "CNC-8F4A2B1C" : null,
                    maskedEmail: wm.showMaskedEmail ? "st***@crackncode.com" : null,
                    showTimestamp: wm.showTimestamp,
                    text: "CrackNCode Academy",
                  }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border/80 bg-muted/30 p-3">
                <div className="flex size-12 items-center justify-center overflow-hidden rounded border border-border bg-black/80">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {logoPreview ? <img src={logoPreview} alt="Watermark logo" className="max-h-full max-w-full object-contain" /> : <ImageUp className="size-4 text-white/60" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium">CrackNCode Watermark Logo</p>
                  <p className="text-[12px] text-muted-foreground">Optional PNG/WebP mark rendered inside the moving watermark badge.</p>
                </div>
                <div className="flex gap-2">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void uploadLogo(f);
                      e.target.value = "";
                    }}
                  />
                  <Button type="button" variant="outline" size="sm" loading={uploading} disabled={!canEdit} onClick={() => fileRef.current?.click()}>
                    {wm.logoUploadId ? "Replace Logo" : "Upload Logo"}
                  </Button>
                  {wm.logoUploadId ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={!canEdit}
                      onClick={() => {
                        setLogoPreview(null);
                        setForm({ ...form, watermark: { ...wm, logoUploadId: null, logoUrl: null } });
                      }}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  ) : null}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <Field label={`Opacity (${Math.round(wm.opacity * 100)}%)`} htmlFor="wm-opacity">
                  <input
                    id="wm-opacity"
                    type="range"
                    min={0.08}
                    max={0.85}
                    step={0.05}
                    value={wm.opacity}
                    disabled={!canEdit}
                    onChange={(e) => setForm({ ...form, watermark: { ...wm, opacity: Number(e.target.value) } })}
                    className="h-9 w-full cursor-pointer accent-brand"
                  />
                </Field>
                <Field label="Move Interval (sec)" htmlFor="wm-interval" hint="5–30s">
                  <Input
                    id="wm-interval"
                    type="number"
                    min={5}
                    max={30}
                    value={wm.intervalSeconds}
                    disabled={!canEdit}
                    onChange={(e) => setForm({ ...form, watermark: { ...wm, intervalSeconds: Math.min(30, Math.max(5, Number(e.target.value) || 5)) } })}
                  />
                </Field>
                <Field label="Size" htmlFor="wm-size">
                  <Select
                    id="wm-size"
                    value={wm.size}
                    disabled={!canEdit}
                    onValueChange={(v) => setForm({ ...form, watermark: { ...wm, size: v as WatermarkSize } })}
                    options={[
                      { value: "SM", label: "Compact (SM)" },
                      { value: "MD", label: "Standard (MD)" },
                      { value: "LG", label: "Prominent (LG)" },
                    ]}
                  />
                </Field>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <label className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-[13px]">
                  <span>Show CrackNCode Logo</span>
                  <Switch checked={wm.showLogo} disabled={!canEdit} onCheckedChange={(v) => setForm({ ...form, watermark: { ...wm, showLogo: v } })} />
                </label>
                <label className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-[13px]">
                  <span>Show Student ID</span>
                  <Switch checked={wm.showStudentId} disabled={!canEdit} onCheckedChange={(v) => setForm({ ...form, watermark: { ...wm, showStudentId: v } })} />
                </label>
                <label className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-[13px]">
                  <span>Show Masked Email (ab***@...)</span>
                  <Switch checked={wm.showMaskedEmail && !wm.showFullEmail} disabled={!canEdit || !!wm.showFullEmail} onCheckedChange={(v) => setForm({ ...form, watermark: { ...wm, showMaskedEmail: v } })} />
                </label>
                <label className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-[13px]">
                  <span>Show Full Email</span>
                  <Switch checked={!!wm.showFullEmail} disabled={!canEdit} onCheckedChange={(v) => setForm({ ...form, watermark: { ...wm, showFullEmail: v } })} />
                </label>
                <label className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-[13px]">
                  <span>Show Timestamp</span>
                  <Switch checked={wm.showTimestamp} disabled={!canEdit} onCheckedChange={(v) => setForm({ ...form, watermark: { ...wm, showTimestamp: v } })} />
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Timestamp Format" htmlFor="wm-ts-format">
                  <Select
                    id="wm-ts-format"
                    value={wm.timestampFormat ?? "UTC"}
                    disabled={!canEdit || !wm.showTimestamp}
                    onValueChange={(v) => setForm({ ...form, watermark: { ...wm, timestampFormat: v as WatermarkTimestampFormat } })}
                    options={[
                      { value: "UTC", label: "UTC Time (HH:MM:SS UTC)" },
                      { value: "LOCAL", label: "Local Time (HH:MM:SS)" },
                      { value: "DATE_TIME", label: "Date & Local Time" },
                    ]}
                  />
                </Field>
                <Field label="Custom Watermark Text (optional)" htmlFor="wm-custom-text" hint="Shown alongside student info">
                  <Input
                    id="wm-custom-text"
                    value={wm.customText ?? ""}
                    maxLength={80}
                    disabled={!canEdit}
                    placeholder="e.g. CrackNCode Academy"
                    onChange={(e) => setForm({ ...form, watermark: { ...wm, customText: e.target.value || null } })}
                  />
                </Field>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Playback Sessions, Providers & DRM */}
        <div className="space-y-6 lg:col-span-6">
          <section className="rounded-card border border-border bg-card p-5">
            <div className="border-b border-border pb-3">
              <h2 className="font-display text-[16px] font-semibold">Playback Authorization & Concurrent Streams</h2>
              <p className="text-[12.5px] text-muted-foreground">Enforced server-side before streaming begins and on playback heartbeats.</p>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <Field label="Max Concurrent Streams" htmlFor="max-sessions">
                <Input
                  id="max-sessions"
                  type="number"
                  min={1}
                  max={10}
                  value={pb.maxConcurrentSessions}
                  disabled={!canEdit}
                  onChange={(e) => setForm({ ...form, playback: { ...pb, maxConcurrentSessions: Math.min(10, Math.max(1, Number(e.target.value) || 1)) } })}
                  data-testid="max-concurrent-sessions"
                />
              </Field>
              <Field label="When Limit Reached" htmlFor="limit-policy">
                <Select
                  id="limit-policy"
                  value={pb.sessionLimitPolicy}
                  disabled={!canEdit}
                  onValueChange={(v) => setForm({ ...form, playback: { ...pb, sessionLimitPolicy: v as SessionLimitPolicy } })}
                  options={[
                    { value: "REJECT_NEW", label: "Block new stream (409)" },
                    { value: "REVOKE_OLDEST", label: "Evict oldest stream" },
                  ]}
                />
              </Field>
              <Field label="Token TTL (seconds)" htmlFor="token-ttl" hint="60s – 3600s">
                <Input
                  id="token-ttl"
                  type="number"
                  min={60}
                  max={3600}
                  value={pb.tokenTtlSeconds}
                  disabled={!canEdit}
                  onChange={(e) => setForm({ ...form, playback: { ...pb, tokenTtlSeconds: Math.min(3600, Math.max(60, Number(e.target.value) || 60)) } })}
                />
              </Field>
            </div>

            <div className="mt-4">
              <p className="mb-2 text-[13px] font-medium">Allowed Video Providers</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {VIDEO_PROVIDERS.map((p) => {
                  const meta = PROVIDER_META[p];
                  const ready = meta.keyFlag ? form.providersConfigured?.[meta.keyFlag] : true;
                  return (
                    <label key={p} className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border p-2.5 text-[12.5px]">
                      <Checkbox
                        checked={pb.allowedProviders.includes(p)}
                        disabled={!canEdit}
                        onCheckedChange={() => toggleProvider(p)}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 font-medium">
                          <span>{meta.label}</span>
                          {meta.keyFlag ? (
                            <span className={ready ? "rounded bg-success-soft px-1.5 py-0.5 text-[10px] text-success-soft-foreground" : "rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground"}>
                              {ready ? "Connected" : "Env unset"}
                            </span>
                          ) : null}
                        </div>
                        <p className="text-[11.5px] text-muted-foreground">{meta.note}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 space-y-3">
              <label className="flex items-center justify-between rounded-lg border border-warning/40 bg-warning-soft/50 px-3 py-2.5 text-[13px]">
                <div>
                  <span className="font-medium">Allow YouTube Unlisted on Paid Courses</span>
                  <p className="text-[11.5px] text-muted-foreground">Disable in production once Bunny Stream, Mux, or EVS is active. YouTube offers no DRM.</p>
                </div>
                <Switch
                  checked={pb.allowYoutubeOnPaidCourses}
                  disabled={!canEdit}
                  onCheckedChange={(v) => setForm({ ...form, playback: { ...pb, allowYoutubeOnPaidCourses: v } })}
                />
              </label>

              <Field label="Allowed Playback Origins / Domains (comma-separated, empty = any)" htmlFor="allowed-domains">
                <Input
                  id="allowed-domains"
                  value={domainsText}
                  disabled={!canEdit}
                  placeholder="academy.crackncode.com, localhost"
                  onChange={(e) => setDomainsText(e.target.value)}
                />
              </Field>
            </div>
          </section>

          <section className="rounded-card border border-border bg-card p-5">
            <div className="flex items-center justify-between gap-4 border-b border-border pb-3">
              <div>
                <h2 className="font-display text-[16px] font-semibold">DRM & Encrypted Media (Widevine / FairPlay)</h2>
                <p className="text-[12.5px] text-muted-foreground">
                  Hardware-backed decryption mitigates OS screen capture where supported, though external cameras remain out of reach.
                </p>
              </div>
              <Switch
                checked={drm.enabled}
                disabled={!canEdit}
                onCheckedChange={(v) => setForm({ ...form, drm: { ...drm, enabled: v } })}
              />
            </div>

            <div className="mt-4 space-y-3">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <label className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-[13px]">
                  <span>Widevine (Chrome / Edge / Android)</span>
                  <Switch checked={drm.widevineEnabled} disabled={!canEdit} onCheckedChange={(v) => setForm({ ...form, drm: { ...drm, widevineEnabled: v } })} />
                </label>
                <label className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-[13px]">
                  <span>FairPlay (Safari / iOS)</span>
                  <Switch checked={drm.fairplayEnabled} disabled={!canEdit} onCheckedChange={(v) => setForm({ ...form, drm: { ...drm, fairplayEnabled: v } })} />
                </label>
              </div>
              <Field label="Widevine Upstream License URL (proxied via server)" htmlFor="wv-url">
                <Input
                  id="wv-url"
                  value={drm.widevineLicenseUrl ?? ""}
                  disabled={!canEdit}
                  placeholder="https://license.example.com/widevine"
                  onChange={(e) => setForm({ ...form, drm: { ...drm, widevineLicenseUrl: e.target.value || null } })}
                />
              </Field>
              <Field label="FairPlay Upstream License URL" htmlFor="fp-url">
                <Input
                  id="fp-url"
                  value={drm.fairplayLicenseUrl ?? ""}
                  disabled={!canEdit}
                  placeholder="https://license.example.com/fairplay"
                  onChange={(e) => setForm({ ...form, drm: { ...drm, fairplayLicenseUrl: e.target.value || null } })}
                />
              </Field>
              <Field label="FairPlay Certificate URL" htmlFor="fp-cert">
                <Input
                  id="fp-cert"
                  value={drm.fairplayCertificateUrl ?? ""}
                  disabled={!canEdit}
                  placeholder="https://license.example.com/fairplay.cer"
                  onChange={(e) => setForm({ ...form, drm: { ...drm, fairplayCertificateUrl: e.target.value || null } })}
                />
              </Field>
            </div>
          </section>
        </div>
      </div>

      {/* Bottom Row: Active Sessions & Video Access Telemetry */}
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="rounded-card border border-border bg-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-[15.5px] font-semibold">
              <Users className="size-4 text-primary" /> Playback Sessions
            </h2>
            <Button variant="outline" size="sm" onClick={() => void sessionsQ.refetch()}>Refresh</Button>
          </div>
          {!sessionsQ.data?.length ? (
            <EmptyState icon={<Lock />} title="No playback sessions yet" description="Active student video streams appear here." />
          ) : (
            <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
              {sessionsQ.data.map((s) => {
                const isActive = !s.revokedAt && new Date(s.expiresAt) > new Date();
                return (
                  <div key={s.id} className="flex items-start justify-between gap-3 rounded-lg border border-border p-3 text-[12.5px]">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{s.user?.displayName ?? "Unknown user"} · <span className="font-normal text-muted-foreground">{s.provider}</span></p>
                      <p className="truncate text-muted-foreground">{s.courseTitle} — {s.itemTitle}</p>
                      <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                        IP: {s.ip ?? "n/a"} · {s.deviceLabel ?? "Device"} · {shortDate(s.lastSeenAt)}
                      </p>
                      {s.revokedAt ? (
                        <p className="mt-0.5 text-[11.5px] text-danger">Revoked: {s.revokeReason}</p>
                      ) : null}
                    </div>
                    {isActive && canEdit ? (
                      <Button variant="outline" size="sm" onClick={() => revokeMut.mutate(s.id)} loading={revokeMut.isPending}>
                        Revoke
                      </Button>
                    ) : (
                      <span className={isActive ? "rounded bg-success-soft px-2 py-0.5 text-[11px] font-medium text-success-soft-foreground" : "rounded bg-muted px-2 py-0.5 text-[11px] text-muted-foreground"}>
                        {isActive ? "Active" : "Ended"}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-card border border-border bg-card p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-[15.5px] font-semibold">
              <Activity className="size-4 text-warning" /> Video Security & Access Logs
            </h2>
            <Select
              value={severity}
              onValueChange={(v) => setSeverity(v as VideoAccessSeverity | "ALL")}
              options={[
                { value: "ALL", label: "All Severities" },
                { value: "HIGH", label: "High Alerts" },
                { value: "WARNING", label: "Warnings" },
                { value: "INFO", label: "Info" },
              ]}
            />
          </div>
          {!logsQ.data?.length ? (
            <EmptyState icon={<ShieldAlert />} title="No video security events" description="Granted streams, concurrent limits, DRM alerts, and suspicious anomalies appear here." />
          ) : (
            <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
              {logsQ.data.map((log) => (
                <div key={log.id} className="rounded-lg border border-border p-3 text-[12.5px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold">{log.eventType}</span>
                    <span
                      className={
                        log.severity === "HIGH"
                          ? "rounded bg-danger-soft px-1.5 py-0.5 text-[11px] font-semibold text-danger-soft-foreground"
                          : log.severity === "WARNING"
                            ? "rounded bg-warning-soft px-1.5 py-0.5 text-[11px] font-semibold text-warning-soft-foreground"
                            : "rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground"
                      }
                    >
                      {log.severity}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                    {log.user?.displayName ?? "Preview/Anon"} · {log.provider ?? "N/A"} · IP: {log.ip ?? "n/a"} · {shortDate(log.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AdminPage>
  );
}
