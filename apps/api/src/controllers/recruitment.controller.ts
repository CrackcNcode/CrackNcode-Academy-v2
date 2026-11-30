import type { Request, Response } from "express";
import { z } from "zod";
import { APPLICATION_STATUSES, APPLICATION_TYPES } from "@open-lms/types";
import { parse, text, optionalText } from "../core/validate";
import { actorOf, meta } from "../middleware/http";
import * as svc from "../services/recruitment.service";

const typeEnum = z.enum(APPLICATION_TYPES);
const statusEnum = z.enum(APPLICATION_STATUSES);

const docItemSchema = z.object({
  fieldKey: text(64, 1),
  mediaUploadId: text(64, 1),
});

const submitSchema = z.object({
  type: typeEnum,
  fullName: text(120, 1),
  email: z.string().trim().email().max(254),
  phone: text(40, 3),
  formData: z.record(z.string(), z.unknown()).default({}),
  documents: z.array(docItemSchema).max(12).optional(),
  saveAsDraft: z.boolean().optional(),
});

const respondSchema = z.object({
  response: text(4000, 1),
  documents: z.array(docItemSchema).max(12).optional(),
});

const listQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  type: typeEnum.optional(),
  status: statusEnum.optional(),
  reviewerId: z.string().trim().max(64).optional(),
  from: z.string().trim().max(40).optional(),
  to: z.string().trim().max(40).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).default(0),
});

const statusUpdateSchema = z.object({
  status: statusEnum,
  applicantMessage: optionalText(2000),
  interviewAt: optionalText(64),
  interviewLink: optionalText(500),
  interviewNotes: optionalText(2000),
});

const assignSchema = z.object({
  reviewerId: z.string().trim().max(64).nullable(),
});

const noteSchema = z.object({
  note: text(4000, 1),
});

const typeConfigSchema = z.object({
  enabled: z.boolean(),
  requireInterview: z.boolean(),
  instructions: text(2000),
  instructionsBn: text(2000),
  confirmationMessage: text(2000),
  confirmationMessageBn: text(2000),
  requiredFields: z.array(text(64, 1)).max(50),
  defaultReviewerId: z.string().trim().max(64).nullable(),
});

const settingsSchema = z.object({
  applicationsOpen: z.boolean().optional(),
  maxFileSizeBytes: z.coerce.number().int().min(102400).max(52428800).optional(),
  acceptedFileTypes: z.array(text(120, 1)).min(1).max(30).optional(),
  notifyOnStatusChange: z.boolean().optional(),
  types: z.record(typeEnum, typeConfigSchema).optional(),
});

export async function publicConfig(_req: Request, res: Response) {
  res.json(await svc.getPublicConfig());
}

export async function saveOrSubmit(req: Request, res: Response) {
  const body = parse(submitSchema, req.body);
  res.status(body.saveAsDraft ? 200 : 201).json(await svc.saveOrSubmitApplication(actorOf(req), body, meta(req)));
}

export async function listMine(req: Request, res: Response) {
  res.json(await svc.listMyApplications(actorOf(req)));
}

export async function myProfiles(req: Request, res: Response) {
  res.json(await svc.getMyOnboardingProfiles(actorOf(req)));
}

export async function getMine(req: Request, res: Response) {
  res.json(await svc.getMyApplication(actorOf(req), String(req.params.id)));
}

export async function respond(req: Request, res: Response) {
  const body = parse(respondSchema, req.body);
  res.json(await svc.respondToInfoRequest(actorOf(req), String(req.params.id), body.response, body.documents, meta(req)));
}

export async function withdraw(req: Request, res: Response) {
  res.json(await svc.withdrawApplication(actorOf(req), String(req.params.id), meta(req)));
}

export async function downloadMyDoc(req: Request, res: Response) {
  res.json(await svc.getDocumentDownloadUrl(actorOf(req), String(req.params.id), String(req.params.docId), false));
}

// ─── Admin ───────────────────────────────────────────────────────────────────

export async function adminStats(req: Request, res: Response) {
  res.json(await svc.getRecruitmentStats(actorOf(req)));
}

export async function adminList(req: Request, res: Response) {
  const q = parse(listQuerySchema, req.query);
  res.json(await svc.listApplicationsAdmin(actorOf(req), q));
}

export async function adminExportCsv(req: Request, res: Response) {
  const q = parse(listQuerySchema, req.query);
  const csv = await svc.exportApplicationsCsv(actorOf(req), q);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="applications.csv"');
  res.send(csv);
}

export async function adminGet(req: Request, res: Response) {
  res.json(await svc.getApplicationAdmin(actorOf(req), String(req.params.id)));
}

export async function adminUpdateStatus(req: Request, res: Response) {
  const body = parse(statusUpdateSchema, req.body);
  res.json(await svc.updateApplicationStatusAdmin(actorOf(req), String(req.params.id), body, meta(req)));
}

export async function adminAssignReviewer(req: Request, res: Response) {
  const body = parse(assignSchema, req.body);
  res.json(await svc.assignReviewerAdmin(actorOf(req), String(req.params.id), body.reviewerId, meta(req)));
}

export async function adminAddNote(req: Request, res: Response) {
  const body = parse(noteSchema, req.body);
  res.json(await svc.addInternalNoteAdmin(actorOf(req), String(req.params.id), body.note, meta(req)));
}

export async function adminDownloadDoc(req: Request, res: Response) {
  res.json(await svc.getDocumentDownloadUrl(actorOf(req), String(req.params.id), String(req.params.docId), true));
}

export async function adminGetSettings(req: Request, res: Response) {
  res.json(await svc.getSettingsAdmin(actorOf(req)));
}

export async function adminUpdateSettings(req: Request, res: Response) {
  const body = parse(settingsSchema, req.body);
  res.json(await svc.updateSettingsAdmin(actorOf(req), body, meta(req)));
}
