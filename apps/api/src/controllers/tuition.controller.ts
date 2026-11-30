import type { Request, Response } from "express";
import { z } from "zod";
import { optionalText, parse, text } from "../core/validate";
import { actorOf, meta } from "../middleware/http";
import * as svc from "../services/tuition.service";

const modeEnum = z.enum(["ONLINE", "OFFLINE", "HYBRID"]);
const genderEnum = z.enum(["ANY", "MALE", "FEMALE"]);
const postStatusEnum = z.enum(["PENDING_REVIEW", "OPEN", "IN_PROGRESS", "CLOSED", "CANCELLED", "REJECTED"]);

const createPostSchema = z.object({
  guardianName: text(120, 2),
  contactPhone: text(30, 6),
  contactEmail: optionalText(160).nullish(),
  title: text(160, 4),
  academicLevel: text(80, 1),
  subjects: z.array(text(60, 1)).min(1).max(15),
  teachingMode: modeEnum,
  division: optionalText(80).nullish(),
  district: optionalText(80).nullish(),
  area: optionalText(120).nullish(),
  preferredGender: genderEnum.optional(),
  qualificationReq: optionalText(200).nullish(),
  teachingDays: optionalText(80).nullish(),
  preferredTime: optionalText(80).nullish(),
  monthlyBudget: z.number().int().min(0).max(500_000).nullish(),
  instructions: optionalText(2000).nullish(),
});

const applySchema = z.object({
  message: text(2000, 10),
  experience: text(300, 2),
  expectedFee: z.number().int().min(0).max(500_000).nullable().optional(),
  availability: text(200, 2),
});

const updateTutorProfileSchema = z.object({
  qualification: optionalText(200).nullable(),
  experienceYears: optionalText(80).nullable(),
  teachingMode: modeEnum.optional(),
  division: optionalText(80).nullable(),
  district: optionalText(80).nullable(),
  locations: z.array(text(100, 1)).max(20).optional(),
  subjects: z.array(text(80, 1)).max(20).optional(),
  classes: z.array(text(80, 1)).max(20).optional(),
  expectedRate: optionalText(80).nullable(),
  expectedFeeMin: z.number().int().min(0).max(500_000).nullable().optional(),
  expectedFeeMax: z.number().int().min(0).max(500_000).nullable().optional(),
  bio: optionalText(2000).nullable(),
  availability: z.record(z.string(), z.unknown()).optional(),
});

function numParam(v: unknown): number | undefined {
  if (typeof v !== "string" || !v.trim()) return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

export async function listTutors(req: Request, res: Response) {
  const modeRaw = typeof req.query.mode === "string" ? req.query.mode.toUpperCase() : undefined;
  const mode = modeRaw === "ONLINE" || modeRaw === "OFFLINE" || modeRaw === "HYBRID" ? modeRaw : undefined;
  res.json(
    await svc.listPublicTutors({
      q: typeof req.query.q === "string" ? req.query.q : undefined,
      subject: typeof req.query.subject === "string" ? req.query.subject : undefined,
      academicLevel: typeof req.query.academicLevel === "string" ? req.query.academicLevel : undefined,
      mode,
      division: typeof req.query.division === "string" ? req.query.division : undefined,
      district: typeof req.query.district === "string" ? req.query.district : undefined,
      area: typeof req.query.area === "string" ? req.query.area : undefined,
      experience: typeof req.query.experience === "string" ? req.query.experience : undefined,
      budgetMin: numParam(req.query.budgetMin),
      budgetMax: numParam(req.query.budgetMax),
      verifiedOnly: req.query.verifiedOnly === "true",
      limit: numParam(req.query.limit),
      offset: numParam(req.query.offset),
    }),
  );
}

export async function getTutor(req: Request, res: Response) {
  res.json(await svc.getPublicTutor(String(req.params.id)));
}

export async function listPosts(req: Request, res: Response) {
  const modeRaw = typeof req.query.mode === "string" ? req.query.mode.toUpperCase() : undefined;
  const mode = modeRaw === "ONLINE" || modeRaw === "OFFLINE" || modeRaw === "HYBRID" ? modeRaw : undefined;
  res.json(
    await svc.listPublicPosts(req.actor ?? null, {
      q: typeof req.query.q === "string" ? req.query.q : undefined,
      subject: typeof req.query.subject === "string" ? req.query.subject : undefined,
      academicLevel: typeof req.query.academicLevel === "string" ? req.query.academicLevel : undefined,
      mode,
      division: typeof req.query.division === "string" ? req.query.division : undefined,
      district: typeof req.query.district === "string" ? req.query.district : undefined,
      area: typeof req.query.area === "string" ? req.query.area : undefined,
      budgetMin: numParam(req.query.budgetMin),
      budgetMax: numParam(req.query.budgetMax),
      limit: numParam(req.query.limit),
      offset: numParam(req.query.offset),
    }),
  );
}

export async function getPost(req: Request, res: Response) {
  res.json(await svc.getPublicPost(req.actor ?? null, String(req.params.id)));
}

export async function createPost(req: Request, res: Response) {
  const body = parse(createPostSchema, req.body);
  const created = await svc.createTuitionPost(actorOf(req), body, meta(req));
  res.status(201).json(created);
}

export async function myPosts(req: Request, res: Response) {
  res.json(await svc.myTuitionPosts(actorOf(req)));
}

export async function updateMyPostStatus(req: Request, res: Response) {
  const body = parse(z.object({ status: z.enum(["OPEN", "CLOSED", "CANCELLED"]) }), req.body);
  res.json(await svc.updateMyPostStatus(actorOf(req), String(req.params.id), body.status));
}

export async function updateAppByGuardian(req: Request, res: Response) {
  const body = parse(z.object({ status: z.enum(["SHORTLISTED", "ACCEPTED", "REJECTED"]) }), req.body);
  res.json(
    await svc.updateApplicationByGuardian(
      actorOf(req),
      String(req.params.id),
      String(req.params.appId),
      body.status,
    ),
  );
}

export async function myTutorProfile(req: Request, res: Response) {
  res.json(await svc.getMyTutorProfile(actorOf(req)));
}

export async function updateMyTutorProfile(req: Request, res: Response) {
  const body = parse(updateTutorProfileSchema, req.body);
  res.json(await svc.updateMyTutorProfile(actorOf(req), body));
}

export async function applyToPost(req: Request, res: Response) {
  const body = parse(applySchema, req.body);
  const created = await svc.applyToTuitionPost(actorOf(req), String(req.params.id), body, meta(req));
  res.status(201).json(created);
}

export async function myApplications(req: Request, res: Response) {
  res.json(await svc.myTuitionApplications(actorOf(req)));
}

export async function withdrawApplication(req: Request, res: Response) {
  res.json(await svc.withdrawMyTuitionApplication(actorOf(req), String(req.params.appId)));
}

export async function adminStats(req: Request, res: Response) {
  res.json(await svc.adminTuitionStats(actorOf(req)));
}

export async function adminListPosts(req: Request, res: Response) {
  const statusRaw = typeof req.query.status === "string" ? req.query.status : undefined;
  const parsedStatus = statusRaw ? postStatusEnum.safeParse(statusRaw) : null;
  const modeRaw = typeof req.query.mode === "string" ? req.query.mode.toUpperCase() : undefined;
  const mode = modeRaw === "ONLINE" || modeRaw === "OFFLINE" || modeRaw === "HYBRID" ? modeRaw : undefined;
  res.json(
    await svc.adminListTuitionPosts(actorOf(req), {
      q: typeof req.query.q === "string" ? req.query.q : undefined,
      status: parsedStatus?.success ? parsedStatus.data : undefined,
      mode,
      limit: numParam(req.query.limit),
      offset: numParam(req.query.offset),
    }),
  );
}

export async function adminModeratePost(req: Request, res: Response) {
  const body = parse(z.object({ status: postStatusEnum }), req.body);
  res.json(await svc.adminModerateTuitionPost(actorOf(req), String(req.params.id), body.status, meta(req)));
}

export async function adminListTutors(req: Request, res: Response) {
  res.json(
    await svc.adminListTutors(actorOf(req), {
      q: typeof req.query.q === "string" ? req.query.q : undefined,
      verifiedOnly: req.query.verifiedOnly === "true",
      limit: numParam(req.query.limit),
      offset: numParam(req.query.offset),
    }),
  );
}

export async function adminUpdateTutor(req: Request, res: Response) {
  const body = parse(
    z.object({
      isVerified: z.boolean().optional(),
      status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
    }),
    req.body,
  );
  res.json(await svc.adminUpdateTutor(actorOf(req), String(req.params.id), body, meta(req)));
}
