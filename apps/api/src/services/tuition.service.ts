import crypto from "node:crypto";
import type {
  AdminTuitionPostDto,
  MyTuitionApplicationDto,
  MyTuitionPostDto,
  PreferredTutorGender,
  PublicTuitionPostDto,
  PublicTutorDto,
  TuitionApplicationForGuardianDto,
  TuitionApplicationStatus,
  TuitionPostStatus,
  TuitionStatsDto,
  TuitionTeachingMode,
  UserRole,
  UserSummary,
} from "@open-lms/types";
import { requireActive, requireArea, type Actor, type RequestMeta } from "../core/context";
import { conflict, forbidden, HttpError, notFound } from "../core/errors";
import { newId } from "../core/ids";
import { db } from "../db/kysely";
import { audit } from "./audit.service";

function parseJsonArray<T>(raw: unknown, fallback: T[] = []): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as T[]) : fallback;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function parseJsonObject(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  return {};
}

function normalizeMode(raw: string | null | undefined): TuitionTeachingMode {
  const upper = (raw ?? "").trim().toUpperCase();
  if (upper === "ONLINE") return "ONLINE";
  if (upper === "OFFLINE") return "OFFLINE";
  return "HYBRID";
}

function generatePostCode(): string {
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  const ym = new Date().toISOString().slice(2, 7).replace("-", "");
  return `CNC-T-${ym}-${rand}`;
}

function toUserSummary(u: {
  id: string;
  username: string;
  display_name: string;
  avatar_upload_id: string | null;
  headline: string | null;
  role: UserRole;
}): UserSummary {
  return {
    id: u.id,
    username: u.username,
    displayName: u.display_name,
    avatarUrl: u.avatar_upload_id ? `/api/media/${u.avatar_upload_id}/avatar` : null,
    headline: u.headline,
    role: u.role,
  };
}

function mapTutorRow(
  row: {
    id: string;
    user_id: string;
    is_verified: boolean;
    qualification: string | null;
    subjects: unknown;
    classes: unknown;
    curriculum: string | null;
    experience_years: string | null;
    teaching_mode: string | null;
    division: string | null;
    district: string | null;
    locations: unknown;
    availability: unknown;
    expected_rate: string | null;
    expected_fee_min: number | null;
    expected_fee_max: number | null;
    bio: string | null;
    status: string;
    approved_at: Date;
    username: string;
    display_name: string;
    avatar_upload_id: string | null;
    headline: string | null;
    role: UserRole;
  },
): PublicTutorDto {
  return {
    id: row.id,
    userId: row.user_id,
    user: toUserSummary({
      id: row.user_id,
      username: row.username,
      display_name: row.display_name,
      avatar_upload_id: row.avatar_upload_id,
      headline: row.headline,
      role: row.role,
    }),
    isVerified: Boolean(row.is_verified),
    qualification: row.qualification,
    subjects: parseJsonArray<string>(row.subjects),
    classes: parseJsonArray<string>(row.classes),
    curriculum: row.curriculum,
    experienceYears: row.experience_years,
    teachingMode: normalizeMode(row.teaching_mode),
    division: row.division,
    district: row.district,
    locations: parseJsonArray<string>(row.locations),
    availability: parseJsonObject(row.availability),
    expectedRate: row.expected_rate,
    expectedFeeMin: row.expected_fee_min,
    expectedFeeMax: row.expected_fee_max,
    bio: row.bio,
    status: row.status === "SUSPENDED" ? "SUSPENDED" : "ACTIVE",
    approvedAt: row.approved_at.toISOString(),
  };
}

function mapPublicPost(
  row: {
    id: string;
    post_code: string;
    user_id: string;
    title: string;
    academic_level: string;
    subjects: unknown;
    teaching_mode: string;
    division: string | null;
    district: string | null;
    area: string | null;
    preferred_gender: string;
    qualification_req: string | null;
    teaching_days: string | null;
    preferred_time: string | null;
    monthly_budget: number | null;
    instructions: string | null;
    status: string;
    created_at: Date;
  },
  counts: Map<string, number>,
  myApps: Map<string, TuitionApplicationStatus>,
  actor: Actor | null,
): PublicTuitionPostDto {
  const myStatus = myApps.get(row.id) ?? null;
  return {
    id: row.id,
    postCode: row.post_code,
    title: row.title,
    academicLevel: row.academic_level,
    subjects: parseJsonArray<string>(row.subjects),
    teachingMode: normalizeMode(row.teaching_mode),
    division: row.division,
    district: row.district,
    area: row.area,
    preferredGender: (row.preferred_gender as PreferredTutorGender) || "ANY",
    qualificationReq: row.qualification_req,
    teachingDays: row.teaching_days,
    preferredTime: row.preferred_time,
    monthlyBudget: row.monthly_budget,
    instructions: row.instructions,
    status: row.status as TuitionPostStatus,
    applicationCount: counts.get(row.id) ?? 0,
    hasApplied: myStatus !== null && myStatus !== "WITHDRAWN",
    myApplicationStatus: myStatus,
    isOwner: actor ? actor.id === row.user_id : false,
    createdAt: row.created_at.toISOString(),
  };
}

export interface TutorFilterQuery {
  q?: string;
  subject?: string;
  academicLevel?: string;
  mode?: TuitionTeachingMode;
  division?: string;
  district?: string;
  area?: string;
  budgetMin?: number;
  budgetMax?: number;
  experience?: string;
  verifiedOnly?: boolean;
  limit?: number;
  offset?: number;
}

export async function listPublicTutors(
  query: TutorFilterQuery = {},
): Promise<{ items: PublicTutorDto[]; total: number }> {
  const rows = await db
    .selectFrom("tutor_profiles as tp")
    .innerJoin("users as u", "u.id", "tp.user_id")
    .select([
      "tp.id",
      "tp.user_id",
      "tp.is_verified",
      "tp.qualification",
      "tp.subjects",
      "tp.classes",
      "tp.curriculum",
      "tp.experience_years",
      "tp.teaching_mode",
      "tp.division",
      "tp.district",
      "tp.locations",
      "tp.availability",
      "tp.expected_rate",
      "tp.expected_fee_min",
      "tp.expected_fee_max",
      "tp.bio",
      "tp.status",
      "tp.approved_at",
      "u.username",
      "u.display_name",
      "u.avatar_upload_id",
      "u.headline",
      "u.role",
    ])
    .where("tp.status", "=", "ACTIVE")
    .where("u.status", "=", "ACTIVE")
    .orderBy("tp.is_verified", "desc")
    .orderBy("tp.approved_at", "desc")
    .execute();

  let items = rows.map(mapTutorRow);

  const qLower = query.q?.trim().toLowerCase();
  if (qLower) {
    items = items.filter(
      (t) =>
        t.user.displayName.toLowerCase().includes(qLower) ||
        (t.qualification ?? "").toLowerCase().includes(qLower) ||
        t.subjects.some((s) => s.toLowerCase().includes(qLower)) ||
        t.classes.some((c) => c.toLowerCase().includes(qLower)) ||
        (t.district ?? "").toLowerCase().includes(qLower) ||
        t.locations.some((l) => l.toLowerCase().includes(qLower)),
    );
  }
  if (query.subject?.trim()) {
    const sLower = query.subject.trim().toLowerCase();
    items = items.filter((t) => t.subjects.some((s) => s.toLowerCase().includes(sLower)));
  }
  if (query.academicLevel?.trim()) {
    const cLower = query.academicLevel.trim().toLowerCase();
    items = items.filter((t) => t.classes.some((c) => c.toLowerCase().includes(cLower)));
  }
  if (query.mode) {
    items = items.filter(
      (t) => t.teachingMode === "HYBRID" || t.teachingMode === query.mode,
    );
  }
  if (query.division?.trim()) {
    const dLower = query.division.trim().toLowerCase();
    items = items.filter((t) => (t.division ?? "").toLowerCase().includes(dLower));
  }
  if (query.district?.trim()) {
    const dLower = query.district.trim().toLowerCase();
    items = items.filter(
      (t) =>
        (t.district ?? "").toLowerCase().includes(dLower) ||
        t.locations.some((l) => l.toLowerCase().includes(dLower)),
    );
  }
  if (query.area?.trim()) {
    const aLower = query.area.trim().toLowerCase();
    items = items.filter((t) => t.locations.some((l) => l.toLowerCase().includes(aLower)));
  }
  if (query.experience?.trim()) {
    const eLower = query.experience.trim().toLowerCase();
    items = items.filter((t) => (t.experienceYears ?? "").toLowerCase().includes(eLower));
  }
  if (query.budgetMax !== undefined) {
    items = items.filter(
      (t) => t.expectedFeeMin === null || t.expectedFeeMin <= query.budgetMax!,
    );
  }
  if (query.budgetMin !== undefined) {
    items = items.filter(
      (t) => t.expectedFeeMax === null || t.expectedFeeMax >= query.budgetMin!,
    );
  }
  if (query.verifiedOnly) {
    items = items.filter((t) => t.isVerified);
  }

  const total = items.length;
  const offset = Math.max(0, query.offset ?? 0);
  const limit = Math.min(50, Math.max(1, query.limit ?? 12));
  return { items: items.slice(offset, offset + limit), total };
}

export async function getPublicTutor(idOrUserId: string): Promise<PublicTutorDto> {
  const row = await db
    .selectFrom("tutor_profiles as tp")
    .innerJoin("users as u", "u.id", "tp.user_id")
    .select([
      "tp.id",
      "tp.user_id",
      "tp.is_verified",
      "tp.qualification",
      "tp.subjects",
      "tp.classes",
      "tp.curriculum",
      "tp.experience_years",
      "tp.teaching_mode",
      "tp.division",
      "tp.district",
      "tp.locations",
      "tp.availability",
      "tp.expected_rate",
      "tp.expected_fee_min",
      "tp.expected_fee_max",
      "tp.bio",
      "tp.status",
      "tp.approved_at",
      "u.username",
      "u.display_name",
      "u.avatar_upload_id",
      "u.headline",
      "u.role",
    ])
    .where((eb) => eb.or([eb("tp.id", "=", idOrUserId), eb("tp.user_id", "=", idOrUserId)]))
    .where("tp.status", "=", "ACTIVE")
    .where("u.status", "=", "ACTIVE")
    .executeTakeFirst();

  if (!row) throw notFound("Tutor profile not found.");
  return mapTutorRow(row);
}

export interface TuitionPostFilterQuery {
  q?: string;
  subject?: string;
  academicLevel?: string;
  mode?: TuitionTeachingMode;
  division?: string;
  district?: string;
  area?: string;
  budgetMin?: number;
  budgetMax?: number;
  limit?: number;
  offset?: number;
}

async function loadPostMaps(postIds: string[], actor: Actor | null) {
  const counts = new Map<string, number>();
  const myApps = new Map<string, TuitionApplicationStatus>();
  if (postIds.length === 0) return { counts, myApps };

  const apps = await db
    .selectFrom("tuition_applications")
    .select(["tuition_post_id", "tutor_user_id", "status"])
    .where("tuition_post_id", "in", postIds)
    .execute();

  for (const a of apps) {
    if (a.status !== "WITHDRAWN") {
      counts.set(a.tuition_post_id, (counts.get(a.tuition_post_id) ?? 0) + 1);
    }
    if (actor && a.tutor_user_id === actor.id) {
      myApps.set(a.tuition_post_id, a.status as TuitionApplicationStatus);
    }
  }
  return { counts, myApps };
}

export async function listPublicPosts(
  actor: Actor | null,
  query: TuitionPostFilterQuery = {},
): Promise<{ items: PublicTuitionPostDto[]; total: number }> {
  const rows = await db
    .selectFrom("tuition_posts")
    .select([
      "id",
      "post_code",
      "user_id",
      "title",
      "academic_level",
      "subjects",
      "teaching_mode",
      "division",
      "district",
      "area",
      "preferred_gender",
      "qualification_req",
      "teaching_days",
      "preferred_time",
      "monthly_budget",
      "instructions",
      "status",
      "created_at",
    ])
    .where("status", "=", "OPEN")
    .orderBy("created_at", "desc")
    .execute();

  const { counts, myApps } = await loadPostMaps(
    rows.map((r) => r.id),
    actor,
  );
  let items = rows.map((r) => mapPublicPost(r, counts, myApps, actor));

  const qLower = query.q?.trim().toLowerCase();
  if (qLower) {
    items = items.filter(
      (p) =>
        p.title.toLowerCase().includes(qLower) ||
        p.academicLevel.toLowerCase().includes(qLower) ||
        p.subjects.some((s) => s.toLowerCase().includes(qLower)) ||
        (p.district ?? "").toLowerCase().includes(qLower) ||
        (p.area ?? "").toLowerCase().includes(qLower),
    );
  }
  if (query.subject?.trim()) {
    const sLower = query.subject.trim().toLowerCase();
    items = items.filter((p) => p.subjects.some((s) => s.toLowerCase().includes(sLower)));
  }
  if (query.academicLevel?.trim()) {
    const cLower = query.academicLevel.trim().toLowerCase();
    items = items.filter((p) => p.academicLevel.toLowerCase().includes(cLower));
  }
  if (query.mode) {
    items = items.filter(
      (p) => p.teachingMode === "HYBRID" || p.teachingMode === query.mode,
    );
  }
  if (query.division?.trim()) {
    const dLower = query.division.trim().toLowerCase();
    items = items.filter((p) => (p.division ?? "").toLowerCase().includes(dLower));
  }
  if (query.district?.trim()) {
    const dLower = query.district.trim().toLowerCase();
    items = items.filter((p) => (p.district ?? "").toLowerCase().includes(dLower));
  }
  if (query.area?.trim()) {
    const aLower = query.area.trim().toLowerCase();
    items = items.filter((p) => (p.area ?? "").toLowerCase().includes(aLower));
  }
  if (query.budgetMin !== undefined) {
    items = items.filter(
      (p) => p.monthlyBudget !== null && p.monthlyBudget >= query.budgetMin!,
    );
  }
  if (query.budgetMax !== undefined) {
    items = items.filter(
      (p) => p.monthlyBudget !== null && p.monthlyBudget <= query.budgetMax!,
    );
  }

  const total = items.length;
  const offset = Math.max(0, query.offset ?? 0);
  const limit = Math.min(50, Math.max(1, query.limit ?? 12));
  return { items: items.slice(offset, offset + limit), total };
}

export async function getPublicPost(
  actor: Actor | null,
  id: string,
): Promise<PublicTuitionPostDto> {
  const row = await db
    .selectFrom("tuition_posts")
    .select([
      "id",
      "post_code",
      "user_id",
      "title",
      "academic_level",
      "subjects",
      "teaching_mode",
      "division",
      "district",
      "area",
      "preferred_gender",
      "qualification_req",
      "teaching_days",
      "preferred_time",
      "monthly_budget",
      "instructions",
      "status",
      "created_at",
    ])
    .where("id", "=", id)
    .executeTakeFirst();

  if (!row || (row.status !== "OPEN" && row.status !== "IN_PROGRESS" && actor?.id !== row.user_id)) {
    throw notFound("Tuition post not found.");
  }
  const { counts, myApps } = await loadPostMaps([row.id], actor);
  return mapPublicPost(row, counts, myApps, actor);
}

export interface CreateTuitionPostInput {
  guardianName: string;
  contactPhone: string;
  contactEmail?: string | null;
  title: string;
  academicLevel: string;
  subjects: string[];
  teachingMode: TuitionTeachingMode;
  division?: string | null;
  district?: string | null;
  area?: string | null;
  preferredGender?: PreferredTutorGender;
  qualificationReq?: string | null;
  teachingDays?: string | null;
  preferredTime?: string | null;
  monthlyBudget?: number | null;
  instructions?: string | null;
}

export async function createTuitionPost(
  actor: Actor,
  input: CreateTuitionPostInput,
  meta: RequestMeta,
): Promise<PublicTuitionPostDto> {
  requireActive(actor);
  if (input.teachingMode === "OFFLINE" && !input.district?.trim() && !input.area?.trim()) {
    throw new HttpError(
      400,
      "VALIDATION_FAILED",
      "District or area is required for Offline tuition.",
    );
  }
  if (input.subjects.length === 0) {
    throw new HttpError(400, "VALIDATION_FAILED", "Please specify at least one subject.");
  }

  const id = newId();
  const postCode = generatePostCode();
  const now = new Date();

  const row = await db
    .insertInto("tuition_posts")
    .values({
      id,
      post_code: postCode,
      user_id: actor.id,
      guardian_name: input.guardianName.trim(),
      contact_phone: input.contactPhone.trim(),
      contact_email: input.contactEmail?.trim() || null,
      title: input.title.trim(),
      academic_level: input.academicLevel.trim(),
      subjects: JSON.stringify(input.subjects),
      teaching_mode: input.teachingMode,
      division: input.division?.trim() || null,
      district: input.district?.trim() || null,
      area: input.area?.trim() || null,
      preferred_gender: input.preferredGender ?? "ANY",
      qualification_req: input.qualificationReq?.trim() || null,
      teaching_days: input.teachingDays?.trim() || null,
      preferred_time: input.preferredTime?.trim() || null,
      monthly_budget: input.monthlyBudget ?? null,
      instructions: input.instructions?.trim() || null,
      status: "OPEN",
      created_at: now,
      updated_at: now,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  await audit({
    actorId: actor.id,
    action: "tuition.post.created",
    entityType: "tuition_post",
    entityId: id,
    ip: meta.ip,
    data: { postCode, teachingMode: input.teachingMode },
  });

  return mapPublicPost(row, new Map(), new Map(), actor);
}

export async function myTuitionPosts(actor: Actor): Promise<MyTuitionPostDto[]> {
  requireActive(actor);
  const posts = await db
    .selectFrom("tuition_posts")
    .selectAll()
    .where("user_id", "=", actor.id)
    .orderBy("created_at", "desc")
    .execute();

  if (posts.length === 0) return [];
  const postIds = posts.map((p) => p.id);

  const apps = await db
    .selectFrom("tuition_applications as ta")
    .innerJoin("users as u", "u.id", "ta.tutor_user_id")
    .leftJoin("tutor_profiles as tp", "tp.user_id", "ta.tutor_user_id")
    .select([
      "ta.id as app_id",
      "ta.tuition_post_id",
      "ta.tutor_user_id",
      "ta.message",
      "ta.experience",
      "ta.expected_fee",
      "ta.availability",
      "ta.status as app_status",
      "ta.created_at as app_created_at",
      "ta.updated_at as app_updated_at",
      "u.username",
      "u.display_name",
      "u.avatar_upload_id",
      "u.headline",
      "u.role",
      "tp.id as tp_id",
      "tp.is_verified",
      "tp.qualification",
      "tp.subjects",
      "tp.classes",
      "tp.curriculum",
      "tp.experience_years",
      "tp.teaching_mode",
      "tp.division",
      "tp.district",
      "tp.locations",
      "tp.availability as tp_availability",
      "tp.expected_rate",
      "tp.expected_fee_min",
      "tp.expected_fee_max",
      "tp.bio",
      "tp.status as tp_status",
      "tp.approved_at",
    ])
    .where("ta.tuition_post_id", "in", postIds)
    .orderBy("ta.created_at", "desc")
    .execute();

  const appsByPost = new Map<string, TuitionApplicationForGuardianDto[]>();
  const counts = new Map<string, number>();

  for (const r of apps) {
    if (r.app_status !== "WITHDRAWN") {
      counts.set(r.tuition_post_id, (counts.get(r.tuition_post_id) ?? 0) + 1);
    }
    const tutorUser = toUserSummary({
      id: r.tutor_user_id,
      username: r.username,
      display_name: r.display_name,
      avatar_upload_id: r.avatar_upload_id,
      headline: r.headline,
      role: r.role,
    });
    const tutor = r.tp_id
      ? mapTutorRow({
          id: r.tp_id,
          user_id: r.tutor_user_id,
          is_verified: Boolean(r.is_verified),
          qualification: r.qualification,
          subjects: r.subjects,
          classes: r.classes,
          curriculum: r.curriculum,
          experience_years: r.experience_years,
          teaching_mode: r.teaching_mode,
          division: r.division,
          district: r.district,
          locations: r.locations,
          availability: r.tp_availability,
          expected_rate: r.expected_rate,
          expected_fee_min: r.expected_fee_min,
          expected_fee_max: r.expected_fee_max,
          bio: r.bio,
          status: r.tp_status ?? "ACTIVE",
          approved_at: r.approved_at ?? r.app_created_at,
          username: r.username,
          display_name: r.display_name,
          avatar_upload_id: r.avatar_upload_id,
          headline: r.headline,
          role: r.role,
        })
      : null;

    const list = appsByPost.get(r.tuition_post_id) ?? [];
    list.push({
      id: r.app_id,
      tuitionPostId: r.tuition_post_id,
      tutor,
      tutorUser,
      message: r.message,
      experience: r.experience,
      expectedFee: r.expected_fee,
      availability: r.availability,
      status: r.app_status as TuitionApplicationStatus,
      createdAt: r.app_created_at.toISOString(),
      updatedAt: r.app_updated_at.toISOString(),
    });
    appsByPost.set(r.tuition_post_id, list);
  }

  return posts.map((p) => ({
    ...mapPublicPost(p, counts, new Map(), actor),
    guardianName: p.guardian_name,
    contactPhone: p.contact_phone,
    contactEmail: p.contact_email,
    applications: appsByPost.get(p.id) ?? [],
  }));
}

export async function updateMyPostStatus(
  actor: Actor,
  postId: string,
  status: "OPEN" | "CLOSED" | "CANCELLED",
): Promise<PublicTuitionPostDto> {
  requireActive(actor);
  const post = await db
    .selectFrom("tuition_posts")
    .selectAll()
    .where("id", "=", postId)
    .executeTakeFirst();
  if (!post) throw notFound("Tuition post not found.");
  if (post.user_id !== actor.id) {
    throw forbidden("FORBIDDEN", "You can only manage your own tuition posts.");
  }
  if (post.status === "REJECTED") {
    throw forbidden("FORBIDDEN", "Rejected posts cannot be reopened.");
  }

  const updated = await db
    .updateTable("tuition_posts")
    .set({ status, updated_at: new Date() })
    .where("id", "=", postId)
    .returningAll()
    .executeTakeFirstOrThrow();

  const { counts, myApps } = await loadPostMaps([postId], actor);
  return mapPublicPost(updated, counts, myApps, actor);
}

export async function updateApplicationByGuardian(
  actor: Actor,
  postId: string,
  appId: string,
  status: "SHORTLISTED" | "ACCEPTED" | "REJECTED",
): Promise<{ ok: true; status: TuitionApplicationStatus }> {
  requireActive(actor);
  const post = await db
    .selectFrom("tuition_posts")
    .select(["id", "user_id"])
    .where("id", "=", postId)
    .executeTakeFirst();
  if (!post) throw notFound("Tuition post not found.");
  if (post.user_id !== actor.id) {
    throw forbidden("FORBIDDEN", "You can only manage applications for your own tuition post.");
  }

  const app = await db
    .selectFrom("tuition_applications")
    .select(["id", "tuition_post_id", "status"])
    .where("id", "=", appId)
    .where("tuition_post_id", "=", postId)
    .executeTakeFirst();
  if (!app) throw notFound("Application not found.");
  if (app.status === "WITHDRAWN") {
    throw new HttpError(400, "INVALID_STATE", "Cannot update a withdrawn application.");
  }

  await db.transaction().execute(async (trx) => {
    await trx
      .updateTable("tuition_applications")
      .set({ status, updated_at: new Date() })
      .where("id", "=", appId)
      .execute();

    if (status === "ACCEPTED") {
      await trx
        .updateTable("tuition_posts")
        .set({ status: "IN_PROGRESS", updated_at: new Date() })
        .where("id", "=", postId)
        .execute();
    }
  });

  return { ok: true, status };
}

export async function getMyTutorProfile(actor: Actor): Promise<PublicTutorDto | null> {
  requireActive(actor);
  const row = await db
    .selectFrom("tutor_profiles as tp")
    .innerJoin("users as u", "u.id", "tp.user_id")
    .select([
      "tp.id",
      "tp.user_id",
      "tp.is_verified",
      "tp.qualification",
      "tp.subjects",
      "tp.classes",
      "tp.curriculum",
      "tp.experience_years",
      "tp.teaching_mode",
      "tp.division",
      "tp.district",
      "tp.locations",
      "tp.availability",
      "tp.expected_rate",
      "tp.expected_fee_min",
      "tp.expected_fee_max",
      "tp.bio",
      "tp.status",
      "tp.approved_at",
      "u.username",
      "u.display_name",
      "u.avatar_upload_id",
      "u.headline",
      "u.role",
    ])
    .where("tp.user_id", "=", actor.id)
    .executeTakeFirst();

  return row ? mapTutorRow(row) : null;
}

export interface UpdateMyTutorProfileInput {
  qualification?: string | null;
  experienceYears?: string | null;
  teachingMode?: TuitionTeachingMode;
  division?: string | null;
  district?: string | null;
  locations?: string[];
  subjects?: string[];
  classes?: string[];
  expectedRate?: string | null;
  expectedFeeMin?: number | null;
  expectedFeeMax?: number | null;
  bio?: string | null;
  availability?: Record<string, unknown>;
}

export async function updateMyTutorProfile(
  actor: Actor,
  input: UpdateMyTutorProfileInput,
): Promise<PublicTutorDto> {
  requireActive(actor);
  const existing = await db
    .selectFrom("tutor_profiles")
    .select(["id"])
    .where("user_id", "=", actor.id)
    .executeTakeFirst();
  if (!existing) {
    throw forbidden(
      "TUTOR_REQUIRED",
      "You need an approved Tutor profile to edit tutor marketplace details.",
    );
  }

  await db
    .updateTable("tutor_profiles")
    .set({
      ...(input.qualification !== undefined ? { qualification: input.qualification } : {}),
      ...(input.experienceYears !== undefined ? { experience_years: input.experienceYears } : {}),
      ...(input.teachingMode !== undefined ? { teaching_mode: input.teachingMode } : {}),
      ...(input.division !== undefined ? { division: input.division } : {}),
      ...(input.district !== undefined ? { district: input.district } : {}),
      ...(input.locations !== undefined ? { locations: JSON.stringify(input.locations) } : {}),
      ...(input.subjects !== undefined ? { subjects: JSON.stringify(input.subjects) } : {}),
      ...(input.classes !== undefined ? { classes: JSON.stringify(input.classes) } : {}),
      ...(input.expectedRate !== undefined ? { expected_rate: input.expectedRate } : {}),
      ...(input.expectedFeeMin !== undefined ? { expected_fee_min: input.expectedFeeMin } : {}),
      ...(input.expectedFeeMax !== undefined ? { expected_fee_max: input.expectedFeeMax } : {}),
      ...(input.bio !== undefined ? { bio: input.bio } : {}),
      ...(input.availability !== undefined ? { availability: JSON.stringify(input.availability) } : {}),
      updated_at: new Date(),
    })
    .where("id", "=", existing.id)
    .execute();

  const updated = await getMyTutorProfile(actor);
  if (!updated) throw notFound("Tutor profile not found.");
  return updated;
}

export interface ApplyToTuitionInput {
  message: string;
  experience: string;
  expectedFee?: number | null;
  availability: string;
}

export async function applyToTuitionPost(
  actor: Actor,
  postId: string,
  input: ApplyToTuitionInput,
  meta: RequestMeta,
): Promise<MyTuitionApplicationDto> {
  requireActive(actor);

  const tutorProfile = await db
    .selectFrom("tutor_profiles")
    .select(["id", "status"])
    .where("user_id", "=", actor.id)
    .executeTakeFirst();
  if (!tutorProfile || tutorProfile.status !== "ACTIVE") {
    throw forbidden(
      "TUTOR_REQUIRED",
      "Only approved CrackNCode tutors can apply to tuition posts.",
    );
  }

  const post = await db
    .selectFrom("tuition_posts")
    .selectAll()
    .where("id", "=", postId)
    .executeTakeFirst();
  if (!post) throw notFound("Tuition post not found.");
  if (post.status !== "OPEN") {
    throw new HttpError(400, "POST_NOT_OPEN", "This tuition post is no longer accepting applications.");
  }
  if (post.user_id === actor.id) {
    throw forbidden("FORBIDDEN", "You cannot apply to your own tuition post.");
  }

  const existingApp = await db
    .selectFrom("tuition_applications")
    .select(["id", "status"])
    .where("tuition_post_id", "=", postId)
    .where("tutor_user_id", "=", actor.id)
    .executeTakeFirst();
  if (existingApp && existingApp.status !== "WITHDRAWN") {
    throw conflict("ALREADY_APPLIED", "You have already applied to this tuition post.");
  }

  const now = new Date();
  const appId = existingApp?.id ?? newId();
  if (existingApp) {
    await db
      .updateTable("tuition_applications")
      .set({
        tutor_profile_id: tutorProfile.id,
        message: input.message.trim(),
        experience: input.experience.trim(),
        expected_fee: input.expectedFee ?? null,
        availability: input.availability.trim(),
        status: "PENDING",
        updated_at: now,
      })
      .where("id", "=", existingApp.id)
      .execute();
  } else {
    await db
      .insertInto("tuition_applications")
      .values({
        id: appId,
        tuition_post_id: postId,
        tutor_user_id: actor.id,
        tutor_profile_id: tutorProfile.id,
        message: input.message.trim(),
        experience: input.experience.trim(),
        expected_fee: input.expectedFee ?? null,
        availability: input.availability.trim(),
        status: "PENDING",
        created_at: now,
        updated_at: now,
      })
      .execute();
  }

  await audit({
    actorId: actor.id,
    action: "tuition.application.submitted",
    entityType: "tuition_application",
    entityId: appId,
    ip: meta.ip,
    data: { tuitionPostId: postId },
  });

  const { counts, myApps } = await loadPostMaps([postId], actor);
  return {
    id: appId,
    tuitionPostId: postId,
    post: mapPublicPost(post, counts, myApps, actor),
    message: input.message.trim(),
    experience: input.experience.trim(),
    expectedFee: input.expectedFee ?? null,
    availability: input.availability.trim(),
    status: "PENDING",
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}

export async function myTuitionApplications(actor: Actor): Promise<MyTuitionApplicationDto[]> {
  requireActive(actor);
  const rows = await db
    .selectFrom("tuition_applications as ta")
    .innerJoin("tuition_posts as tp", "tp.id", "ta.tuition_post_id")
    .select([
      "ta.id as app_id",
      "ta.tuition_post_id",
      "ta.message",
      "ta.experience",
      "ta.expected_fee",
      "ta.availability",
      "ta.status as app_status",
      "ta.created_at as app_created_at",
      "ta.updated_at as app_updated_at",
      "tp.id",
      "tp.post_code",
      "tp.user_id",
      "tp.title",
      "tp.academic_level",
      "tp.subjects",
      "tp.teaching_mode",
      "tp.division",
      "tp.district",
      "tp.area",
      "tp.preferred_gender",
      "tp.qualification_req",
      "tp.teaching_days",
      "tp.preferred_time",
      "tp.monthly_budget",
      "tp.instructions",
      "tp.status",
      "tp.created_at",
    ])
    .where("ta.tutor_user_id", "=", actor.id)
    .orderBy("ta.created_at", "desc")
    .execute();

  const { counts, myApps } = await loadPostMaps(
    rows.map((r) => r.tuition_post_id),
    actor,
  );

  return rows.map((r) => ({
    id: r.app_id,
    tuitionPostId: r.tuition_post_id,
    post: mapPublicPost(r, counts, myApps, actor),
    message: r.message,
    experience: r.experience,
    expectedFee: r.expected_fee,
    availability: r.availability,
    status: r.app_status as TuitionApplicationStatus,
    createdAt: r.app_created_at.toISOString(),
    updatedAt: r.app_updated_at.toISOString(),
  }));
}

export async function withdrawMyTuitionApplication(
  actor: Actor,
  appId: string,
): Promise<{ ok: true }> {
  requireActive(actor);
  const app = await db
    .selectFrom("tuition_applications")
    .select(["id", "tutor_user_id"])
    .where("id", "=", appId)
    .executeTakeFirst();
  if (!app) throw notFound("Application not found.");
  if (app.tutor_user_id !== actor.id) {
    throw forbidden("FORBIDDEN", "You can only withdraw your own applications.");
  }

  await db
    .updateTable("tuition_applications")
    .set({ status: "WITHDRAWN", updated_at: new Date() })
    .where("id", "=", appId)
    .execute();

  return { ok: true };
}

// ─── Admin ──────────────────────────────────────────────────────────────────

export async function adminTuitionStats(actor: Actor): Promise<TuitionStatsDto> {
  requireArea(actor, "tuition");
  const [posts, apps, tutors] = await Promise.all([
    db.selectFrom("tuition_posts").select(["status"]).execute(),
    db.selectFrom("tuition_applications").select(["id"]).execute(),
    db.selectFrom("tutor_profiles").select(["status", "is_verified"]).execute(),
  ]);

  return {
    totalPosts: posts.length,
    openPosts: posts.filter((p) => p.status === "OPEN").length,
    pendingReviewPosts: posts.filter((p) => p.status === "PENDING_REVIEW").length,
    totalApplications: apps.length,
    activeTutors: tutors.filter((t) => t.status === "ACTIVE").length,
    verifiedTutors: tutors.filter((t) => t.status === "ACTIVE" && t.is_verified).length,
  };
}

export async function adminListTuitionPosts(
  actor: Actor,
  query: { q?: string; status?: TuitionPostStatus; mode?: TuitionTeachingMode; limit?: number; offset?: number } = {},
): Promise<{ items: AdminTuitionPostDto[]; total: number }> {
  requireArea(actor, "tuition");
  const rows = await db
    .selectFrom("tuition_posts as tp")
    .innerJoin("users as u", "u.id", "tp.user_id")
    .select([
      "tp.id",
      "tp.post_code",
      "tp.user_id",
      "tp.guardian_name",
      "tp.contact_phone",
      "tp.contact_email",
      "tp.title",
      "tp.academic_level",
      "tp.subjects",
      "tp.teaching_mode",
      "tp.division",
      "tp.district",
      "tp.area",
      "tp.preferred_gender",
      "tp.qualification_req",
      "tp.teaching_days",
      "tp.preferred_time",
      "tp.monthly_budget",
      "tp.instructions",
      "tp.status",
      "tp.moderated_at",
      "tp.created_at",
      "u.username",
      "u.display_name",
      "u.avatar_upload_id",
      "u.headline",
      "u.role",
    ])
    .orderBy("tp.created_at", "desc")
    .execute();

  const { counts, myApps } = await loadPostMaps(
    rows.map((r) => r.id),
    actor,
  );

  let items: AdminTuitionPostDto[] = rows.map((r) => ({
    ...mapPublicPost(r, counts, myApps, actor),
    guardianName: r.guardian_name,
    contactPhone: r.contact_phone,
    contactEmail: r.contact_email,
    user: toUserSummary({
      id: r.user_id,
      username: r.username,
      display_name: r.display_name,
      avatar_upload_id: r.avatar_upload_id,
      headline: r.headline,
      role: r.role,
    }),
    moderatedAt: r.moderated_at ? r.moderated_at.toISOString() : null,
  }));

  if (query.status) items = items.filter((p) => p.status === query.status);
  if (query.mode) items = items.filter((p) => p.teachingMode === query.mode);
  if (query.q?.trim()) {
    const qLower = query.q.trim().toLowerCase();
    items = items.filter(
      (p) =>
        p.title.toLowerCase().includes(qLower) ||
        p.postCode.toLowerCase().includes(qLower) ||
        p.guardianName.toLowerCase().includes(qLower) ||
        p.subjects.some((s) => s.toLowerCase().includes(qLower)),
    );
  }

  const total = items.length;
  const offset = Math.max(0, query.offset ?? 0);
  const limit = Math.min(50, Math.max(1, query.limit ?? 25));
  return { items: items.slice(offset, offset + limit), total };
}

export async function adminModerateTuitionPost(
  actor: Actor,
  postId: string,
  status: TuitionPostStatus,
  meta: RequestMeta,
): Promise<AdminTuitionPostDto> {
  requireArea(actor, "tuition");
  const existing = await db
    .selectFrom("tuition_posts")
    .select(["id"])
    .where("id", "=", postId)
    .executeTakeFirst();
  if (!existing) throw notFound("Tuition post not found.");

  await db
    .updateTable("tuition_posts")
    .set({
      status,
      moderated_by: actor.id,
      moderated_at: new Date(),
      updated_at: new Date(),
    })
    .where("id", "=", postId)
    .execute();

  await audit({
    actorId: actor.id,
    action: "admin.tuition.post_moderated",
    entityType: "tuition_post",
    entityId: postId,
    ip: meta.ip,
    data: { status },
  });

  const list = await adminListTuitionPosts(actor, { limit: 50, offset: 0 });
  const updated = list.items.find((i) => i.id === postId);
  if (!updated) throw notFound("Tuition post not found.");
  return updated;
}

export async function adminListTutors(
  actor: Actor,
  query: { q?: string; verifiedOnly?: boolean; limit?: number; offset?: number } = {},
): Promise<{ items: PublicTutorDto[]; total: number }> {
  requireArea(actor, "tuition");
  const rows = await db
    .selectFrom("tutor_profiles as tp")
    .innerJoin("users as u", "u.id", "tp.user_id")
    .select([
      "tp.id",
      "tp.user_id",
      "tp.is_verified",
      "tp.qualification",
      "tp.subjects",
      "tp.classes",
      "tp.curriculum",
      "tp.experience_years",
      "tp.teaching_mode",
      "tp.division",
      "tp.district",
      "tp.locations",
      "tp.availability",
      "tp.expected_rate",
      "tp.expected_fee_min",
      "tp.expected_fee_max",
      "tp.bio",
      "tp.status",
      "tp.approved_at",
      "u.username",
      "u.display_name",
      "u.avatar_upload_id",
      "u.headline",
      "u.role",
    ])
    .orderBy("tp.approved_at", "desc")
    .execute();

  let items = rows.map(mapTutorRow);
  if (query.verifiedOnly) items = items.filter((t) => t.isVerified);
  if (query.q?.trim()) {
    const qLower = query.q.trim().toLowerCase();
    items = items.filter(
      (t) =>
        t.user.displayName.toLowerCase().includes(qLower) ||
        t.subjects.some((s) => s.toLowerCase().includes(qLower)),
    );
  }
  const total = items.length;
  const offset = Math.max(0, query.offset ?? 0);
  const limit = Math.min(50, Math.max(1, query.limit ?? 25));
  return { items: items.slice(offset, offset + limit), total };
}

export async function adminUpdateTutor(
  actor: Actor,
  tutorId: string,
  input: { isVerified?: boolean; status?: "ACTIVE" | "SUSPENDED" },
  meta: RequestMeta,
): Promise<PublicTutorDto> {
  requireArea(actor, "tuition");
  const existing = await db
    .selectFrom("tutor_profiles")
    .select(["id"])
    .where("id", "=", tutorId)
    .executeTakeFirst();
  if (!existing) throw notFound("Tutor profile not found.");

  await db
    .updateTable("tutor_profiles")
    .set({
      ...(input.isVerified !== undefined ? { is_verified: input.isVerified } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      updated_at: new Date(),
    })
    .where("id", "=", tutorId)
    .execute();

  await audit({
    actorId: actor.id,
    action: "admin.tuition.tutor_updated",
    entityType: "tutor_profile",
    entityId: tutorId,
    ip: meta.ip,
    data: { ...input },
  });

  const list = await adminListTutors(actor, { limit: 50, offset: 0 });
  const updated = list.items.find((t) => t.id === tutorId);
  if (!updated) throw notFound("Tutor profile not found.");
  return updated;
}
