"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Eye, ImagePlus, Plus, Printer, Save, Sparkles, Star, Trash2, Type } from "lucide-react";
import { validateUpload } from "@open-lms/api-client";
import type {
  CertificateElement,
  CertificateFontFamily,
  CertificateImageRole,
  CertificatePreset,
  CertificateSizePreset,
  CertificateTemplateDesign,
  CertificateTemplateDto,
} from "@open-lms/types";
import { Badge, Button, Field, Input, Select, Switch, toast } from "@open-lms/ui";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import {
  CertificateCanvas,
  PLACEHOLDERS,
  createPresetDesign,
} from "@/components/certificates/certificate-canvas";

const TPL_KEY = ["admin", "certificate-templates"] as const;

export function TemplateBuilder() {
  const qc = useQueryClient();
  const listQ = useQuery({ queryKey: TPL_KEY, queryFn: () => api().admin.certificateTemplates() });
  const templates = listQ.data ?? [];

  const [activeId, setActiveId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [preset, setPreset] = useState<CertificatePreset>("MODERN");
  const [sizePreset, setSizePreset] = useState<CertificateSizePreset>("A4_LANDSCAPE");
  const [widthPt, setWidthPt] = useState(842);
  const [heightPt, setHeightPt] = useState(595);
  const [isDefault, setIsDefault] = useState(false);
  const [design, setDesign] = useState<CertificateTemplateDesign>(() => createPresetDesign("MODERN"));
  const [selectedElId, setSelectedElId] = useState<string | null>(null);
  const [livePreview, setLivePreview] = useState(true);
  const [uploadingRole, setUploadingRole] = useState<string | null>(null);
  const bgInputRef = useRef<HTMLInputElement>(null);
  const assetInputRef = useRef<HTMLInputElement>(null);
  const pendingAssetRole = useRef<CertificateImageRole>("LOGO");

  const loadTemplate = (t: CertificateTemplateDto) => {
    setActiveId(t.id);
    setName(t.name);
    setPreset(t.preset);
    setSizePreset(t.sizePreset);
    setWidthPt(t.widthPt);
    setHeightPt(t.heightPt);
    setIsDefault(t.isDefault);
    setDesign(t.design);
    setSelectedElId(null);
  };

  useEffect(() => {
    if (!activeId && templates.length > 0) {
      loadTemplate(templates[0]!);
    }
  }, [activeId, templates]);

  const refresh = () => void qc.invalidateQueries({ queryKey: TPL_KEY });

  const saveMut = useMutation({
    mutationFn: async () => {
      const payload = { name: name.trim() || "Untitled Template", preset, sizePreset, widthPt, heightPt, design, isDefault };
      return activeId
        ? api().admin.updateCertificateTemplate(activeId, payload)
        : api().admin.createCertificateTemplate(payload);
    },
    onSuccess: (saved) => {
      refresh();
      loadTemplate(saved);
      toast.success({ title: "Certificate template saved" });
    },
    onError: (e) => toast.error({ title: errorMessage(e) }),
  });

  const createNewMut = useMutation({
    mutationFn: () =>
      api().admin.createCertificateTemplate({
        name: `Custom Template ${templates.length + 1}`,
        preset: "MODERN",
        sizePreset: "A4_LANDSCAPE",
        widthPt: 842,
        heightPt: 595,
        design: createPresetDesign("MODERN"),
        isDefault: false,
      }),
    onSuccess: (created) => {
      refresh();
      loadTemplate(created);
      toast.success({ title: "New template created" });
    },
    onError: (e) => toast.error({ title: errorMessage(e) }),
  });

  const dupMut = useMutation({
    mutationFn: (id: string) => api().admin.duplicateCertificateTemplate(id),
    onSuccess: (dup) => {
      refresh();
      loadTemplate(dup);
      toast.success({ title: "Template duplicated" });
    },
    onError: (e) => toast.error({ title: errorMessage(e) }),
  });

  const delMut = useMutation({
    mutationFn: (id: string) => api().admin.deleteCertificateTemplate(id),
    onSuccess: () => {
      setActiveId(null);
      refresh();
      toast.success({ title: "Template deleted" });
    },
    onError: (e) => toast.error({ title: errorMessage(e) }),
  });

  const handleSizeChange = (next: CertificateSizePreset) => {
    setSizePreset(next);
    if (next === "A4_LANDSCAPE") {
      setWidthPt(842);
      setHeightPt(595);
    } else if (next === "A4_PORTRAIT") {
      setWidthPt(595);
      setHeightPt(842);
    }
  };

  const applyPreset = (p: CertificatePreset) => {
    setPreset(p);
    setDesign(createPresetDesign(p));
    setSelectedElId(null);
  };

  const addTextElement = (text = "{{student_name}}") => {
    const id = `el-${Date.now()}`;
    const el: CertificateElement = {
      id,
      kind: "text",
      x: Math.round(widthPt / 2 - 150),
      y: Math.round(heightPt / 2 - 16),
      width: 300,
      height: 32,
      text,
      fontFamily: "Helvetica",
      fontSize: 18,
      fontWeight: "bold",
      color: "#10131C",
      align: "center",
    };
    setDesign((d) => ({ ...d, elements: [...d.elements, el] }));
    setSelectedElId(id);
  };

  const uploadImage = async (file: File, target: "BG" | CertificateImageRole) => {
    const problem = validateUpload(file);
    if (problem) return toast.error({ title: problem });
    if (!file.type.startsWith("image/")) return toast.error({ title: "Please upload a PNG or JPG image." });
    setUploadingRole(target);
    try {
      const media = await api().media.upload({ purpose: "BRANDING", file });
      if (target === "BG") {
        setDesign((d) => ({ ...d, backgroundImageUploadId: media.id, backgroundImageUrl: media.url }));
      } else {
        const id = `img-${Date.now()}`;
        const el: CertificateElement = {
          id,
          kind: "image",
          x: target === "LOGO" ? 60 : target === "SEAL" ? widthPt - 150 : Math.round(widthPt / 2 - 60),
          y: target === "LOGO" ? 40 : heightPt - 150,
          width: target === "LOGO" ? 120 : target === "SEAL" ? 90 : 140,
          height: target === "LOGO" ? 54 : target === "SEAL" ? 90 : 56,
          imageRole: target,
          uploadId: media.id,
          imageUrl: media.url,
          opacity: 1,
        };
        setDesign((d) => ({ ...d, elements: [...d.elements, el] }));
        setSelectedElId(id);
      }
      toast.success({ title: "Image uploaded" });
    } catch (e) {
      toast.error({ title: errorMessage(e) });
    } finally {
      setUploadingRole(null);
    }
  };

  const selectedEl = design.elements.find((e) => e.id === selectedElId) ?? null;

  const updateSelected = (patch: Partial<CertificateElement>) => {
    if (!selectedElId) return;
    setDesign((d) => ({
      ...d,
      elements: d.elements.map((e) => (e.id === selectedElId ? { ...e, ...patch } : e)),
    }));
  };

  const [viewportW, setViewportW] = useState(1200);
  useEffect(() => {
    const sync = () => setViewportW(window.innerWidth);
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);
  const maxCanvasPx = Math.max(260, viewportW - (viewportW >= 1280 ? 480 : 64));
  const scale = Math.min(widthPt > 700 ? 0.72 : 0.62, maxCanvasPx / widthPt);

  return (
    <div className="space-y-5">
      {/* Top Template Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-60">
            <Select
              value={activeId ?? ""}
              onValueChange={(id) => {
                const found = templates.find((t) => t.id === id);
                if (found) loadTemplate(found);
              }}
              options={templates.map((t) => ({
                value: t.id,
                label: `${t.name}${t.isDefault ? " (Default)" : ""}`,
              }))}
              placeholder="Select template..."
            />
          </div>
          <Button size="sm" variant="outline" onClick={() => createNewMut.mutate()} loading={createNewMut.isPending}>
            <Plus className="mr-1 size-3.5" /> New
          </Button>
          {activeId ? (
            <>
              <Button size="sm" variant="outline" onClick={() => dupMut.mutate(activeId)} loading={dupMut.isPending}>
                <Copy className="mr-1 size-3.5" /> Duplicate
              </Button>
              <Button size="sm" variant="danger-ghost" onClick={() => delMut.mutate(activeId)} disabled={templates.length <= 1} loading={delMut.isPending}>
                <Trash2 className="mr-1 size-3.5" /> Delete
              </Button>
            </>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setLivePreview((v) => !v)}>
            <Eye className="mr-1 size-3.5" /> {livePreview ? "Preview: Sample Data" : "Preview: Placeholders"}
          </Button>
          <Button size="sm" variant="outline" onClick={() => window.print()}>
            <Printer className="mr-1 size-3.5" /> Print / PDF
          </Button>
          <Button size="sm" onClick={() => saveMut.mutate()} loading={saveMut.isPending}>
            <Save className="mr-1 size-3.5" /> Save Template
          </Button>
        </div>
      </div>

      {/* Main Split: Canvas + Inspector */}
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        {/* Canvas Area */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-ground-2/60 px-4 py-2.5 text-xs">
            <span className="font-medium text-muted-foreground">
              Drag any element on the canvas to position it · {widthPt} × {heightPt} pt ({sizePreset.replace("_", " ")})
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {(["MODERN", "MINIMAL", "PREMIUM", "CLASSIC"] as CertificatePreset[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    preset === p ? "bg-primary text-white" : "bg-card text-foreground border border-border hover:border-primary"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-center overflow-auto rounded-2xl border border-border bg-muted/40 p-6">
            <CertificateCanvas
              design={design}
              widthPt={widthPt}
              heightPt={heightPt}
              editable
              resolvePlaceholders={livePreview}
              selectedId={selectedElId}
              onSelect={setSelectedElId}
              onMoveElement={(id, x, y) =>
                setDesign((d) => ({
                  ...d,
                  elements: d.elements.map((el) => (el.id === id ? { ...el, x, y } : el)),
                }))
              }
              scale={scale}
            />
          </div>

          {/* Quick Add Bar */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-3">
            <Button size="sm" variant="outline" onClick={() => addTextElement("Custom Text")}>
              <Type className="mr-1 size-3.5" /> Add Text
            </Button>
            {PLACEHOLDERS.map((ph) => (
              <button
                key={ph.key}
                type="button"
                onClick={() => addTextElement(ph.key)}
                className="rounded-md border border-border bg-ground-2 px-2 py-1 font-mono text-[11px] hover:border-primary hover:text-primary"
              >
                + {ph.key}
              </button>
            ))}
          </div>
        </div>

        {/* Right Inspector */}
        <div className="space-y-4">
          {/* Template Settings */}
          <section className="space-y-3 rounded-xl border border-border bg-card p-4">
            <h3 className="font-display text-sm font-bold">Template Settings</h3>
            <Field label="Template Name" htmlFor="tpl-name">
              <Input id="tpl-name" value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Certificate Size" htmlFor="tpl-size">
              <Select
                id="tpl-size"
                value={sizePreset}
                onValueChange={(v) => handleSizeChange(v as CertificateSizePreset)}
                options={[
                  { value: "A4_LANDSCAPE", label: "A4 Landscape (842 × 595 pt)" },
                  { value: "A4_PORTRAIT", label: "A4 Portrait (595 × 842 pt)" },
                  { value: "CUSTOM", label: "Custom Size" },
                ]}
              />
            </Field>
            {sizePreset === "CUSTOM" ? (
              <div className="grid grid-cols-2 gap-2">
                <Field label="Width (pt)" htmlFor="tpl-w">
                  <Input id="tpl-w" type="number" min={300} max={2400} value={widthPt} onChange={(e) => setWidthPt(Number(e.target.value) || 842)} />
                </Field>
                <Field label="Height (pt)" htmlFor="tpl-h">
                  <Input id="tpl-h" type="number" min={300} max={2400} value={heightPt} onChange={(e) => setHeightPt(Number(e.target.value) || 595)} />
                </Field>
              </div>
            ) : null}
            <label className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs font-medium">
              <span className="inline-flex items-center gap-1.5">
                <Star className="size-3.5 text-primary" /> Global Default Template
              </span>
              <Switch checked={isDefault} onCheckedChange={setIsDefault} />
            </label>
          </section>

          {/* Background & Border */}
          <section className="space-y-3 rounded-xl border border-border bg-card p-4">
            <h3 className="font-display text-sm font-bold">Background & Border</h3>
            <div className="grid grid-cols-3 gap-2">
              <Field label="Background" htmlFor="bg-col">
                <input id="bg-col" type="color" value={design.backgroundColor} onChange={(e) => setDesign((d) => ({ ...d, backgroundColor: e.target.value }))} className="h-9 w-full cursor-pointer rounded border border-border" />
              </Field>
              <Field label="Border" htmlFor="bd-col">
                <input id="bd-col" type="color" value={design.borderColor} onChange={(e) => setDesign((d) => ({ ...d, borderColor: e.target.value }))} className="h-9 w-full cursor-pointer rounded border border-border" />
              </Field>
              <Field label="Accent" htmlFor="ac-col">
                <input id="ac-col" type="color" value={design.accentColor} onChange={(e) => setDesign((d) => ({ ...d, accentColor: e.target.value }))} className="h-9 w-full cursor-pointer rounded border border-border" />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Border Style" htmlFor="bd-style">
                <Select
                  id="bd-style"
                  value={design.borderStyle}
                  onValueChange={(v) => setDesign((d) => ({ ...d, borderStyle: v as "single" | "double" | "ornate" }))}
                  options={[
                    { value: "single", label: "Single" },
                    { value: "double", label: "Double" },
                    { value: "ornate", label: "Ornate Corners" },
                  ]}
                />
              </Field>
              <Field label="Border Width" htmlFor="bd-width">
                <Input id="bd-width" type="number" min={1} max={20} value={design.borderWidth} onChange={(e) => setDesign((d) => ({ ...d, borderWidth: Number(e.target.value) || 2 }))} />
              </Field>
            </div>
            <label className="flex items-center justify-between text-xs font-medium">
              <span>Show Border</span>
              <Switch checked={design.borderEnabled} onCheckedChange={(v) => setDesign((d) => ({ ...d, borderEnabled: v }))} />
            </label>
            <div className="flex items-center gap-2 pt-1">
              <input ref={bgInputRef} type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => e.target.files?.[0] && void uploadImage(e.target.files[0], "BG")} />
              <Button size="sm" variant="outline" onClick={() => bgInputRef.current?.click()} loading={uploadingRole === "BG"}>
                <ImagePlus className="mr-1 size-3.5" /> Background Image
              </Button>
              {design.backgroundImageUrl ? (
                <Button size="sm" variant="ghost" onClick={() => setDesign((d) => ({ ...d, backgroundImageUploadId: null, backgroundImageUrl: null }))}>
                  Remove
                </Button>
              ) : null}
            </div>
          </section>

          {/* Upload Brand / Signature / Seal Assets */}
          <section className="space-y-2.5 rounded-xl border border-border bg-card p-4">
            <h3 className="font-display text-sm font-bold">Upload Logos, Signatures & Seal</h3>
            <input
              ref={assetInputRef}
              type="file"
              accept="image/png,image/jpeg"
              className="sr-only"
              onChange={(e) => e.target.files?.[0] && void uploadImage(e.target.files[0], pendingAssetRole.current)}
            />
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { role: "LOGO", label: "CrackNCode Logo" },
                  { role: "AUTH_SIGNATURE", label: "Auth Signature" },
                  { role: "INSTRUCTOR_SIGNATURE", label: "Instructor Sign" },
                  { role: "SEAL", label: "Seal / Stamp" },
                ] as { role: CertificateImageRole; label: string }[]
              ).map((item) => (
                <Button
                  key={item.role}
                  size="sm"
                  variant="outline"
                  loading={uploadingRole === item.role}
                  onClick={() => {
                    pendingAssetRole.current = item.role;
                    assetInputRef.current?.click();
                  }}
                >
                  <ImagePlus className="mr-1 size-3.5" /> {item.label}
                </Button>
              ))}
            </div>
          </section>

          {/* Selected Element Inspector */}
          {selectedEl ? (
            <section className="space-y-3 rounded-xl border border-primary/40 bg-card p-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-primary">
                  Selected {selectedEl.kind === "image" ? "Image" : "Text"}
                </h3>
                <Button
                  size="sm"
                  variant="danger-ghost"
                  onClick={() => {
                    setDesign((d) => ({ ...d, elements: d.elements.filter((el) => el.id !== selectedEl.id) }));
                    setSelectedElId(null);
                  }}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>

              {selectedEl.kind === "text" ? (
                <>
                  <Field label="Text / Placeholder" htmlFor="el-text">
                    <Input id="el-text" value={selectedEl.text ?? ""} onChange={(e) => updateSelected({ text: e.target.value })} />
                  </Field>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Font" htmlFor="el-font">
                      <Select
                        id="el-font"
                        value={selectedEl.fontFamily ?? "Helvetica"}
                        onValueChange={(v) => updateSelected({ fontFamily: v as CertificateFontFamily })}
                        options={[
                          { value: "Helvetica", label: "Sans (Helvetica)" },
                          { value: "Times-Roman", label: "Serif (Times)" },
                          { value: "Courier", label: "Mono (Courier)" },
                        ]}
                      />
                    </Field>
                    <Field label="Size (pt)" htmlFor="el-size">
                      <Input id="el-size" type="number" min={6} max={120} value={selectedEl.fontSize ?? 14} onChange={(e) => updateSelected({ fontSize: Number(e.target.value) || 14 })} />
                    </Field>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <Field label="Color" htmlFor="el-color">
                      <input id="el-color" type="color" value={selectedEl.color || "#10131C"} onChange={(e) => updateSelected({ color: e.target.value })} className="h-9 w-full cursor-pointer rounded border border-border" />
                    </Field>
                    <Field label="Align" htmlFor="el-align">
                      <Select
                        id="el-align"
                        value={selectedEl.align ?? "left"}
                        onValueChange={(v) => updateSelected({ align: v as "left" | "center" | "right" })}
                        options={[
                          { value: "left", label: "Left" },
                          { value: "center", label: "Center" },
                          { value: "right", label: "Right" },
                        ]}
                      />
                    </Field>
                    <Field label="Weight" htmlFor="el-weight">
                      <Select
                        id="el-weight"
                        value={selectedEl.fontWeight ?? "normal"}
                        onValueChange={(v) => updateSelected({ fontWeight: v as "normal" | "bold" })}
                        options={[
                          { value: "normal", label: "Normal" },
                          { value: "bold", label: "Bold" },
                        ]}
                      />
                    </Field>
                  </div>
                </>
              ) : (
                <Badge tone="neutral">Role: {selectedEl.imageRole ?? "CUSTOM"}</Badge>
              )}

              <div className="grid grid-cols-4 gap-2">
                <Field label="X" htmlFor="el-x">
                  <Input id="el-x" type="number" value={selectedEl.x} onChange={(e) => updateSelected({ x: Number(e.target.value) || 0 })} />
                </Field>
                <Field label="Y" htmlFor="el-y">
                  <Input id="el-y" type="number" value={selectedEl.y} onChange={(e) => updateSelected({ y: Number(e.target.value) || 0 })} />
                </Field>
                <Field label="W" htmlFor="el-w">
                  <Input id="el-w" type="number" min={10} value={selectedEl.width} onChange={(e) => updateSelected({ width: Number(e.target.value) || 40 })} />
                </Field>
                <Field label="H" htmlFor="el-h">
                  <Input id="el-h" type="number" min={10} value={selectedEl.height} onChange={(e) => updateSelected({ height: Number(e.target.value) || 20 })} />
                </Field>
              </div>
            </section>
          ) : (
            <div className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
              <Sparkles className="mx-auto mb-1 size-4 text-primary" />
              Click any element on the canvas to edit its font, color, size, or position.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
