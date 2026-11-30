import crypto from "node:crypto";
import type {
  AdminApplicationDetailDto,
  AdminApplicationRowDto,
  ApplicationDocumentDto,
  ApplicationDto,
  ApplicationHistoryDto,
  ApplicationInternalNoteDto,
  ApplicationNotificationDto,
  ApplicationStatus,
  ApplicationType,
  ApplicationTypeConfig,
  OnboardingProfilesDto,
  RecruitmentPublicConfig,
  RecruitmentSettingsAdmin,
  RecruitmentStatsDto,
} from "@open-lms/types";
import { APPLICATION_TYPES } from "@open-lms/types";
import { sql } from "kysely";
import { config } from "../core/config";
import { requireActive, requireActor, requireArea, type Actor, type RequestMeta } from "../core/context";
import { conflict, forbidden, HttpError, notFound } from "../core/errors";
import { newId } from "../core/ids";
import { db } from "../db/kysely";
import { sendMail } from "../integrations/mail/mailer";
import { applicationStatusEmail } from "../integrations/mail/recruitment-templates";
import { storage } from "../integrations/storage";
import { loadSummaries } from "../presenters/user.presenter";
import { audit } from "./audit.service";
import { academyName } from "./settings.service";

const TYPE_PREFIX: Record<ApplicationType, string> = {
  TUTOR: "TUT",
  INSTRUCTOR: "INS",
  AFFILIATE: "AFF",
  CAMPUS_AMBASSADOR: "CAM",
};

const ACTIVE_EXCLUDED_STATUSES = ["REJECTED", "WITHDRAWN"] as const;

function makeApplicationCode(type: ApplicationType): string {
  const year = new Date().getFullYear();
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `CNC-${TYPE_PREFIX[type]}-${year}-${rand}`;
}

function makeReferralCode(): string {
  return `CNC-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

function parseJsonObject<T>(val: unknown, fallback: T): T {
  if (val && typeof val === "object" && !Array.isArray(val)) return val as T;
  if (typeof val === "string") {
    try {
      return JSON.parse(val) as T;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function parseJsonArray<T>(val: unknown, fallback: T[]): T[] {
  if (Array.isArray(val)) return val as T[];
  if (typeof val === "string") {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? (parsed as T[]) : fallback;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

async function getSettingsRow() {
  let row = await db
    .selectFrom("recruitment_settings")
    .selectAll()
    .where("id", "=", "default")
    .executeTakeFirst();
  if (!row) {
    await db
      .insertInto("recruitment_settings")
      .values({ id: "default", applications_open: true })
      .onConflict((oc) => oc.column("id").doNothing())
      .execute();
    row = await db
      .selectFrom("recruitment_settings")
      .selectAll()
      .where("id", "=", "default")
      .executeTakeFirstOrThrow();
  }
  return row;
}

export async function getPublicConfig(): Promise<RecruitmentPublicConfig> {
  const row = await getSettingsRow();
  const rawTypes = parseJsonObject<Record<string, ApplicationTypeConfig>>(row.type_configs, {});
  const types = {} as RecruitmentPublicConfig["types"];
  for (const t of APPLICATION_TYPES) {
    const cfg = rawTypes[t];
    types[t] = {
      enabled: cfg?.enabled ?? true,
      requireInterview: cfg?.requireInterview ?? (t !== "AFFILIATE"),
      instructions: cfg?.instructions ?? "",
      instructionsBn: cfg?.instructionsBn ?? "",
      confirmationMessage: cfg?.confirmationMessage ?? "Thank you for applying!",
      confirmationMessageBn: cfg?.confirmationMessageBn ?? "আবেদন করার জন্য ধন্যবাদ!",
      requiredFields: Array.isArray(cfg?.requiredFields) ? cfg.requiredFields : [],
    };
  }
  return {
    applicationsOpen: row.applications_open,
    maxFileSizeBytes: Number(row.max_file_size_bytes),
    acceptedFileTypes: parseJsonArray<string>(row.accepted_file_types, ["application/pdf", "image/jpeg", "image/png"]),
    types,
  };
}

export async function getSettingsAdmin(actor: Actor): Promise<RecruitmentSettingsAdmin> {
  requireArea(actor, "recruitment");
  const row = await getSettingsRow();
  const rawTypes = parseJsonObject<Record<string, ApplicationTypeConfig>>(row.type_configs, {});
  const types = {} as Record<ApplicationType, ApplicationTypeConfig>;
  for (const t of APPLICATION_TYPES) {
    const cfg = rawTypes[t];
    types[t] = {
      enabled: cfg?.enabled ?? true,
      requireInterview: cfg?.requireInterview ?? (t !== "AFFILIATE"),
      instructions: cfg?.instructions ?? "",
      instructionsBn: cfg?.instructionsBn ?? "",
      confirmationMessage: cfg?.confirmationMessage ?? "",
      confirmationMessageBn: cfg?.confirmationMessageBn ?? "",
      requiredFields: Array.isArray(cfg?.requiredFields) ? cfg.requiredFields : [],
      defaultReviewerId: cfg?.defaultReviewerId ?? null,
    };
  }
  return {
    applicationsOpen: row.applications_open,
    maxFileSizeBytes: Number(row.max_file_size_bytes),
    acceptedFileTypes: parseJsonArray<string>(row.accepted_file_types, []),
    notifyOnStatusChange: row.notify_on_status_change,
    types,
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function updateSettingsAdmin(
  actor: Actor,
  input: Omit<Partial<Omit<RecruitmentSettingsAdmin, "updatedAt">>, "types"> & {
    types?: Partial<Record<ApplicationType, ApplicationTypeConfig>>;
  },
  meta: RequestMeta,
): Promise<RecruitmentSettingsAdmin> {
  requireArea(actor, "recruitment");
  const current = await getSettingsAdmin(actor);
  const nextTypes = input.types ? { ...current.types, ...input.types } : current.types;
  const nextOpen = input.applicationsOpen ?? current.applicationsOpen;
  const nextMaxSize = input.maxFileSizeBytes ?? current.maxFileSizeBytes;
  const nextAccepted = input.acceptedFileTypes ?? current.acceptedFileTypes;
  const nextNotify = input.notifyOnStatusChange ?? current.notifyOnStatusChange;

  await db.transaction().execute(async (trx) => {
    await trx
      .updateTable("recruitment_settings")
      .set({
        applications_open: nextOpen,
        type_configs: JSON.stringify(nextTypes),
        max_file_size_bytes: nextMaxSize,
        accepted_file_types: JSON.stringify(nextAccepted),
        notify_on_status_change: nextNotify,
        updated_by: actor.id,
        updated_at: new Date(),
      })
      .where("id", "=", "default")
      .execute();

    await audit(
      {
        actorId: actor.id,
        action: "recruitment.settings.update",
        module: "recruitment",
        entityType: "recruitment_settings",
        entityId: "default",
        ip: meta.ip,
        previousValue: current,
        newValue: { applicationsOpen: nextOpen, maxFileSizeBytes: nextMaxSize, notifyOnStatusChange: nextNotify },
      },
      trx,
    );
  });

  return getSettingsAdmin(actor);
}

async function hydrateApplication(id: string): Promise<ApplicationDto> {
  const row = await db.selectFrom("applications").selectAll().where("id", "=", id).executeTakeFirst();
  if (!row) throw notFound("NOT_FOUND", "Application not found.");

  const [docs, hist] = await Promise.all([
    db.selectFrom("application_documents").selectAll().where("application_id", "=", id).orderBy("created_at", "asc").execute(),
    db.selectFrom("application_status_history").selectAll().where("application_id", "=", id).orderBy("created_at", "asc").execute(),
  ]);

  const userIds = [row.assigned_reviewer_id, ...hist.map((h) => h.actor_id)].filter((x): x is string => !!x);
  const users = await loadSummaries(userIds);

  return {
    id: row.id,
    applicationCode: row.application_code,
    userId: row.user_id,
    type: row.type as ApplicationType,
    status: row.status as ApplicationStatus,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    formData: parseJsonObject<Record<string, unknown>>(row.form_data, {}),
    assignedReviewer: row.assigned_reviewer_id ? (users.get(row.assigned_reviewer_id) ?? null) : null,
    interviewAt: row.interview_at ? row.interview_at.toISOString() : null,
    interviewNotes: row.interview_notes ?? null,
    interviewLink: row.interview_link ?? null,
    applicantMessage: row.applicant_message ?? null,
    applicantResponse: row.applicant_response ?? null,
    submittedAt: row.submitted_at ? row.submitted_at.toISOString() : null,
    reviewedAt: row.reviewed_at ? row.reviewed_at.toISOString() : null,
    decidedAt: row.decided_at ? row.decided_at.toISOString() : null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    documents: docs.map((d): ApplicationDocumentDto => ({
      id: d.id,
      fieldKey: d.field_key,
      mediaUploadId: d.media_upload_id,
      fileName: d.file_name,
      mimeType: d.mime_type,
      sizeBytes: Number(d.size_bytes),
      createdAt: d.created_at.toISOString(),
    })),
    history: hist.map((h): ApplicationHistoryDto => ({
      id: h.id,
      fromStatus: (h.from_status as ApplicationStatus | null) ?? null,
      toStatus: h.to_status as ApplicationStatus,
      actor: h.actor_id ? (users.get(h.actor_id) ?? null) : null,
      applicantMessage: h.applicant_message ?? null,
      createdAt: h.created_at.toISOString(),
    })),
  };
}

async function sendAndRecordNotification(opts: {
  applicationId: string;
  applicationCode: string;
  recipientId: string;
  email: string;
  name: string;
  type: ApplicationType;
  status: ApplicationStatus;
  applicantMessage?: string | null;
  interviewAt?: string | null;
  interviewLink?: string | null;
  notifyEnabled: boolean;
}) {
  const academy = await academyName();
  const trackUrl = `${config.APP_WEB_URL.replace(/\/$/, "")}/join-our-team/my-applications`;
  const msg = applicationStatusEmail({
    academyName: academy,
    to: opts.email,
    name: opts.name,
    applicationCode: opts.applicationCode,
    type: opts.type,
    status: opts.status,
    trackUrl,
    applicantMessage: opts.applicantMessage,
    interviewAt: opts.interviewAt,
    interviewLink: opts.interviewLink,
  });

  let emailSent = false;
  let emailMode: string | null = null;
  if (opts.notifyEnabled) {
    const res = await sendMail(msg);
    emailSent = res.delivered;
    emailMode = res.mode;
  }

  await db
    .insertInto("application_notifications")
    .values({
      id: newId(),
      application_id: opts.applicationId,
      recipient_id: opts.recipientId,
      event_type: opts.status,
      subject: msg.subject,
      body: msg.text,
      email_sent: emailSent,
      email_mode: emailMode,
    })
    .execute();
}

export interface SaveApplicationInput {
  type: ApplicationType;
  fullName: string;
  email: string;
  phone: string;
  formData: Record<string, unknown>;
  documents?: { fieldKey: string; mediaUploadId: string }[];
  saveAsDraft?: boolean;
}

export async function saveOrSubmitApplication(
  actor: Actor,
  input: SaveApplicationInput,
  meta: RequestMeta,
): Promise<ApplicationDto> {
  requireActive(actor);
  const settingsRow = await getSettingsRow();
  const rawTypes = parseJsonObject<Record<string, ApplicationTypeConfig>>(settingsRow.type_configs, {});
  const typeCfg = rawTypes[input.type];

  if (!settingsRow.applications_open && !input.saveAsDraft) {
    throw new HttpError(400, "APPLICATIONS_CLOSED", "Applications are currently closed.");
  }
  if (typeCfg && !typeCfg.enabled && !input.saveAsDraft) {
    throw new HttpError(400, "APPLICATION_TYPE_DISABLED", "This application type is currently closed.");
  }

  const maxBytes = Number(settingsRow.max_file_size_bytes);
  const acceptedMimes = new Set(parseJsonArray<string>(settingsRow.accepted_file_types, []));

  const docInputs = input.documents ?? [];
  const verifiedDocs: { fieldKey: string; mediaUploadId: string; fileName: string; mimeType: string; sizeBytes: number }[] = [];
  if (docInputs.length > 0) {
    const uploadIds = [...new Set(docInputs.map((d) => d.mediaUploadId))];
    const uploads = await db
      .selectFrom("media_uploads")
      .select(["id", "owner_id", "purpose", "file_name", "mime_type", "size_bytes", "status"])
      .where("id", "in", uploadIds)
      .execute();
    const byId = new Map(uploads.map((u) => [u.id, u]));

    for (const d of docInputs) {
      const u = byId.get(d.mediaUploadId);
      if (!u || u.owner_id !== actor.id) {
        throw forbidden("FORBIDDEN", "You can only attach files you uploaded.");
      }
      if (u.status !== "READY") {
        throw new HttpError(400, "MEDIA_NOT_READY", "One of your uploaded files is still processing.");
      }
      if (Number(u.size_bytes) > maxBytes) {
        throw new HttpError(400, "PAYLOAD_TOO_LARGE", "An attached file exceeds the maximum allowed size.");
      }
      if (acceptedMimes.size > 0 && !acceptedMimes.has(u.mime_type.toLowerCase())) {
        throw new HttpError(400, "MEDIA_INVALID", `File type ${u.mime_type} is not accepted.`);
      }
      verifiedDocs.push({
        fieldKey: d.fieldKey,
        mediaUploadId: u.id,
        fileName: u.file_name,
        mimeType: u.mime_type,
        sizeBytes: Number(u.size_bytes),
      });
    }
  }

  const targetStatus: ApplicationStatus = input.saveAsDraft ? "DRAFT" : "SUBMITTED";
  let applicationId: string = "";
  let applicationCode: string = "";
  let shouldNotify = false;

  await db.transaction().execute(async (trx) => {
    const existing = await trx
      .selectFrom("applications")
      .select(["id", "application_code", "status"])
      .where("user_id", "=", actor.id)
      .where("type", "=", input.type)
      .where("status", "not in", [...ACTIVE_EXCLUDED_STATUSES])
      .executeTakeFirst();

    if (existing && existing.status !== "DRAFT") {
      throw conflict("APPLICATION_EXISTS", "You already have an active application for this role.");
    }

    const now = new Date();
    const defaultReviewerId = typeCfg?.defaultReviewerId ?? null;

    if (existing && existing.status === "DRAFT") {
      applicationId = existing.id;
      applicationCode = existing.application_code;
      await trx
        .updateTable("applications")
        .set({
          status: targetStatus,
          full_name: input.fullName.trim(),
          email: input.email.trim().toLowerCase(),
          phone: input.phone.trim(),
          form_data: JSON.stringify(input.formData ?? {}),
          assigned_reviewer_id: defaultReviewerId,
          submitted_at: targetStatus === "SUBMITTED" ? now : null,
          updated_at: now,
        })
        .where("id", "=", existing.id)
        .execute();

      if (docInputs.length > 0) {
        await trx.deleteFrom("application_documents").where("application_id", "=", existing.id).execute();
      }
      if (targetStatus === "SUBMITTED") {
        await trx
          .insertInto("application_status_history")
          .values({
            id: newId(),
            application_id: existing.id,
            from_status: "DRAFT",
            to_status: "SUBMITTED",
            actor_id: actor.id,
          })
          .execute();
        shouldNotify = true;
      }
    } else {
      applicationId = newId();
      applicationCode = makeApplicationCode(input.type);
      await trx
        .insertInto("applications")
        .values({
          id: applicationId,
          application_code: applicationCode,
          user_id: actor.id,
          type: input.type,
          status: targetStatus,
          full_name: input.fullName.trim(),
          email: input.email.trim().toLowerCase(),
          phone: input.phone.trim(),
          form_data: JSON.stringify(input.formData ?? {}),
          assigned_reviewer_id: defaultReviewerId,
          submitted_at: targetStatus === "SUBMITTED" ? now : null,
          created_at: now,
          updated_at: now,
        })
        .execute();

      await trx
        .insertInto("application_status_history")
        .values({
          id: newId(),
          application_id: applicationId,
          from_status: null,
          to_status: targetStatus,
          actor_id: actor.id,
        })
        .execute();

      shouldNotify = targetStatus === "SUBMITTED";
    }

    for (const d of verifiedDocs) {
      await trx
        .insertInto("application_documents")
        .values({
          id: newId(),
          application_id: applicationId,
          field_key: d.fieldKey,
          media_upload_id: d.mediaUploadId,
          file_name: d.fileName,
          mime_type: d.mimeType,
          size_bytes: d.sizeBytes,
        })
        .execute();
    }

    await audit(
      {
        actorId: actor.id,
        action: targetStatus === "SUBMITTED" ? "recruitment.application.submit" : "recruitment.application.draft",
        module: "recruitment",
        entityType: "application",
        entityId: applicationId,
        ip: meta.ip,
        newValue: { type: input.type, status: targetStatus, applicationCode },
      },
      trx,
    );
  });

  if (shouldNotify) {
    await sendAndRecordNotification({
      applicationId,
      applicationCode,
      recipientId: actor.id,
      email: input.email.trim().toLowerCase(),
      name: input.fullName.trim(),
      type: input.type,
      status: "SUBMITTED",
      notifyEnabled: settingsRow.notify_on_status_change,
    });
  }

  return hydrateApplication(applicationId);
}

export async function listMyApplications(actor: Actor): Promise<ApplicationDto[]> {
  requireActor(actor);
  const rows = await db
    .selectFrom("applications")
    .select("id")
    .where("user_id", "=", actor.id)
    .orderBy("updated_at", "desc")
    .execute();
  return Promise.all(rows.map((r) => hydrateApplication(r.id)));
}

export async function getMyApplication(actor: Actor, id: string): Promise<ApplicationDto> {
  requireActor(actor);
  const row = await db.selectFrom("applications").select(["id", "user_id"]).where("id", "=", id).executeTakeFirst();
  if (!row) throw notFound("NOT_FOUND", "Application not found.");
  if (row.user_id !== actor.id) throw forbidden("FORBIDDEN", "You cannot access this application.");
  return hydrateApplication(row.id);
}

export async function getMyOnboardingProfiles(actor: Actor): Promise<OnboardingProfilesDto> {
  requireActor(actor);
  const [tutor, affiliate, ambassador] = await Promise.all([
    db.selectFrom("tutor_profiles").selectAll().where("user_id", "=", actor.id).executeTakeFirst(),
    db.selectFrom("affiliate_profiles").selectAll().where("user_id", "=", actor.id).executeTakeFirst(),
    db.selectFrom("campus_ambassador_profiles").selectAll().where("user_id", "=", actor.id).executeTakeFirst(),
  ]);

  return {
    tutor: tutor
      ? {
          status: tutor.status,
          subjects: parseJsonArray<string>(tutor.subjects, []),
          approvedAt: tutor.approved_at.toISOString(),
        }
      : null,
    affiliate: affiliate
      ? {
          status: affiliate.status,
          referralCode: affiliate.referral_code,
          commissionRateBps: affiliate.commission_rate_bps,
          approvedAt: affiliate.approved_at.toISOString(),
        }
      : null,
    campusAmbassador: ambassador
      ? {
          status: ambassador.status,
          university: ambassador.university ?? null,
          approvedAt: ambassador.approved_at.toISOString(),
        }
      : null,
  };
}

export async function respondToInfoRequest(
  actor: Actor,
  id: string,
  responseText: string,
  documents: { fieldKey: string; mediaUploadId: string }[] | undefined,
  meta: RequestMeta,
): Promise<ApplicationDto> {
  requireActive(actor);
  const row = await db.selectFrom("applications").selectAll().where("id", "=", id).executeTakeFirst();
  if (!row) throw notFound("NOT_FOUND", "Application not found.");
  if (row.user_id !== actor.id) throw forbidden("FORBIDDEN", "You cannot modify this application.");
  if (row.status !== "INFO_REQUIRED") {
    throw new HttpError(400, "INVALID_STATUS", "This application is not awaiting additional information.");
  }

  const settingsRow = await getSettingsRow();
  const maxBytes = Number(settingsRow.max_file_size_bytes);
  const acceptedMimes = new Set(parseJsonArray<string>(settingsRow.accepted_file_types, []));

  const verifiedDocs: { fieldKey: string; mediaUploadId: string; fileName: string; mimeType: string; sizeBytes: number }[] = [];
  if (documents?.length) {
    const uploads = await db
      .selectFrom("media_uploads")
      .select(["id", "owner_id", "file_name", "mime_type", "size_bytes", "status"])
      .where("id", "in", documents.map((d) => d.mediaUploadId))
      .execute();
    const byId = new Map(uploads.map((u) => [u.id, u]));
    for (const d of documents) {
      const u = byId.get(d.mediaUploadId);
      if (!u || u.owner_id !== actor.id) throw forbidden("FORBIDDEN", "You can only attach files you uploaded.");
      if (u.status !== "READY") throw new HttpError(400, "MEDIA_NOT_READY", "Uploaded file is still processing.");
      if (Number(u.size_bytes) > maxBytes) throw new HttpError(400, "PAYLOAD_TOO_LARGE", "Attached file is too large.");
      if (acceptedMimes.size > 0 && !acceptedMimes.has(u.mime_type.toLowerCase())) {
        throw new HttpError(400, "MEDIA_INVALID", `File type ${u.mime_type} is not accepted.`);
      }
      verifiedDocs.push({
        fieldKey: d.fieldKey,
        mediaUploadId: u.id,
        fileName: u.file_name,
        mimeType: u.mime_type,
        sizeBytes: Number(u.size_bytes),
      });
    }
  }

  await db.transaction().execute(async (trx) => {
    const now = new Date();
    await trx
      .updateTable("applications")
      .set({
        status: "UNDER_REVIEW",
        applicant_response: responseText.trim(),
        updated_at: now,
      })
      .where("id", "=", id)
      .execute();

    for (const d of verifiedDocs) {
      await trx
        .insertInto("application_documents")
        .values({
          id: newId(),
          application_id: id,
          field_key: d.fieldKey,
          media_upload_id: d.mediaUploadId,
          file_name: d.fileName,
          mime_type: d.mimeType,
          size_bytes: d.sizeBytes,
        })
        .execute();
    }

    await trx
      .insertInto("application_status_history")
      .values({
        id: newId(),
        application_id: id,
        from_status: "INFO_REQUIRED",
        to_status: "UNDER_REVIEW",
        actor_id: actor.id,
        applicant_message: responseText.trim(),
      })
      .execute();

    await audit(
      {
        actorId: actor.id,
        action: "recruitment.application.respond",
        module: "recruitment",
        entityType: "application",
        entityId: id,
        ip: meta.ip,
      },
      trx,
    );
  });

  return hydrateApplication(id);
}

export async function withdrawApplication(actor: Actor, id: string, meta: RequestMeta): Promise<ApplicationDto> {
  requireActive(actor);
  const row = await db.selectFrom("applications").selectAll().where("id", "=", id).executeTakeFirst();
  if (!row) throw notFound("NOT_FOUND", "Application not found.");
  if (row.user_id !== actor.id) throw forbidden("FORBIDDEN", "You cannot withdraw this application.");
  if (row.status === "APPROVED" || row.status === "REJECTED" || row.status === "WITHDRAWN") {
    throw new HttpError(400, "INVALID_STATUS", "This application can no longer be withdrawn.");
  }

  await db.transaction().execute(async (trx) => {
    const now = new Date();
    await trx
      .updateTable("applications")
      .set({ status: "WITHDRAWN", decided_at: now, updated_at: now })
      .where("id", "=", id)
      .execute();

    await trx
      .insertInto("application_status_history")
      .values({
        id: newId(),
        application_id: id,
        from_status: row.status,
        to_status: "WITHDRAWN",
        actor_id: actor.id,
      })
      .execute();

    await audit(
      {
        actorId: actor.id,
        action: "recruitment.application.withdraw",
        module: "recruitment",
        entityType: "application",
        entityId: id,
        ip: meta.ip,
      },
      trx,
    );
  });

  return hydrateApplication(id);
}

export async function getDocumentDownloadUrl(
  actor: Actor,
  applicationId: string,
  docId: string,
  adminMode: boolean,
): Promise<{ url: string; fileName: string }> {
  requireActor(actor);
  if (adminMode) {
    requireArea(actor, "recruitment");
  }
  const app = await db.selectFrom("applications").select(["id", "user_id"]).where("id", "=", applicationId).executeTakeFirst();
  if (!app) throw notFound("NOT_FOUND", "Application not found.");
  if (!adminMode && app.user_id !== actor.id) {
    throw forbidden("FORBIDDEN", "You do not have access to this document.");
  }

  const doc = await db
    .selectFrom("application_documents as d")
    .innerJoin("media_uploads as m", "m.id", "d.media_upload_id")
    .select(["d.file_name", "m.storage_key"])
    .where("d.id", "=", docId)
    .where("d.application_id", "=", applicationId)
    .executeTakeFirst();
  if (!doc) throw notFound("NOT_FOUND", "Document not found.");

  const url = await storage().signedGetUrl(doc.storage_key, { downloadName: doc.file_name });
  return { url, fileName: doc.file_name };
}

// ─── Admin Operations ────────────────────────────────────────────────────────

export async function getRecruitmentStats(actor: Actor): Promise<RecruitmentStatsDto> {
  requireArea(actor, "recruitment");
  const rows = await db
    .selectFrom("applications")
    .select(["type", "status", sql<number>`count(*)::int`.as("cnt")])
    .where("status", "!=", "DRAFT")
    .groupBy(["type", "status"])
    .execute();

  const stats: RecruitmentStatsDto = {
    total: 0,
    submitted: 0,
    underReview: 0,
    shortlisted: 0,
    interviewScheduled: 0,
    infoRequired: 0,
    approved: 0,
    rejected: 0,
    byType: { TUTOR: 0, INSTRUCTOR: 0, AFFILIATE: 0, CAMPUS_AMBASSADOR: 0 },
  };

  for (const r of rows) {
    const c = Number(r.cnt);
    stats.total += c;
    const t = r.type as ApplicationType;
    if (t in stats.byType) stats.byType[t] += c;
    switch (r.status) {
      case "SUBMITTED":
        stats.submitted += c;
        break;
      case "UNDER_REVIEW":
        stats.underReview += c;
        break;
      case "SHORTLISTED":
        stats.shortlisted += c;
        break;
      case "INTERVIEW_SCHEDULED":
        stats.interviewScheduled += c;
        break;
      case "INFO_REQUIRED":
        stats.infoRequired += c;
        break;
      case "APPROVED":
        stats.approved += c;
        break;
      case "REJECTED":
        stats.rejected += c;
        break;
    }
  }
  return stats;
}

export interface ListApplicationsFilter {
  q?: string;
  type?: ApplicationType;
  status?: ApplicationStatus;
  reviewerId?: string;
  from?: string;
  to?: string;
  limit: number;
  offset: number;
}

export async function listApplicationsAdmin(
  actor: Actor,
  filter: ListApplicationsFilter,
): Promise<{ items: AdminApplicationRowDto[]; total: number }> {
  requireArea(actor, "recruitment");
  let base = db.selectFrom("applications").where("status", "!=", "DRAFT");

  if (filter.type) base = base.where("type", "=", filter.type);
  if (filter.status) base = base.where("status", "=", filter.status);
  if (filter.reviewerId) base = base.where("assigned_reviewer_id", "=", filter.reviewerId);
  if (filter.from) base = base.where("created_at", ">=", new Date(filter.from));
  if (filter.to) base = base.where("created_at", "<=", new Date(filter.to));
  if (filter.q?.trim()) {
    const pattern = `%${filter.q.trim()}%`;
    base = base.where((eb) =>
      eb.or([
        eb("full_name", "ilike", pattern),
        eb("email", "ilike", pattern),
        eb("application_code", "ilike", pattern),
      ]),
    );
  }

  const [countRow, rows] = await Promise.all([
    base.select(sql<number>`count(*)::int`.as("total")).executeTakeFirst(),
    base.selectAll().orderBy("updated_at", "desc").limit(filter.limit).offset(filter.offset).execute(),
  ]);

  const userIds = rows.flatMap((r) => [r.user_id, r.assigned_reviewer_id]).filter((x): x is string => !!x);
  const users = await loadSummaries(userIds);

  return {
    total: Number(countRow?.total ?? 0),
    items: rows.map((r): AdminApplicationRowDto => ({
      id: r.id,
      applicationCode: r.application_code,
      userId: r.user_id,
      applicant: users.get(r.user_id) ?? {
        id: r.user_id,
        username: "user",
        displayName: r.full_name,
        avatarUrl: null,
        headline: null,
        role: "LEARNER",
      },
      type: r.type as ApplicationType,
      status: r.status as ApplicationStatus,
      fullName: r.full_name,
      email: r.email,
      phone: r.phone,
      assignedReviewer: r.assigned_reviewer_id ? (users.get(r.assigned_reviewer_id) ?? null) : null,
      submittedAt: r.submitted_at ? r.submitted_at.toISOString() : null,
      updatedAt: r.updated_at.toISOString(),
      createdAt: r.created_at.toISOString(),
    })),
  };
}

export async function exportApplicationsCsv(actor: Actor, filter: Omit<ListApplicationsFilter, "limit" | "offset">): Promise<string> {
  const { items } = await listApplicationsAdmin(actor, { ...filter, limit: 2000, offset: 0 });
  const esc = (v: string | null | undefined) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const header = ["Application ID", "Type", "Status", "Applicant Name", "Email", "Phone", "Reviewer", "Submitted At"].join(",");
  const lines = items.map((r) =>
    [
      esc(r.applicationCode),
      esc(r.type),
      esc(r.status),
      esc(r.fullName),
      esc(r.email),
      esc(r.phone),
      esc(r.assignedReviewer?.displayName ?? ""),
      esc(r.submittedAt ?? r.createdAt),
    ].join(","),
  );
  return [header, ...lines].join("\n");
}

export async function getApplicationAdmin(actor: Actor, id: string): Promise<AdminApplicationDetailDto> {
  requireArea(actor, "recruitment");
  const dto = await hydrateApplication(id);
  const [notes, notifs] = await Promise.all([
    db.selectFrom("application_internal_notes").selectAll().where("application_id", "=", id).orderBy("created_at", "desc").execute(),
    db.selectFrom("application_notifications").selectAll().where("application_id", "=", id).orderBy("created_at", "desc").execute(),
  ]);

  const users = await loadSummaries([dto.userId, ...notes.map((n) => n.author_id)]);
  const applicant = users.get(dto.userId) ?? {
    id: dto.userId,
    username: "user",
    displayName: dto.fullName,
    avatarUrl: null,
    headline: null,
    role: "LEARNER",
  };

  return {
    ...dto,
    applicant,
    internalNotes: notes.map((n): ApplicationInternalNoteDto => ({
      id: n.id,
      author: users.get(n.author_id) ?? applicant,
      note: n.note,
      createdAt: n.created_at.toISOString(),
    })),
    notifications: notifs.map((n): ApplicationNotificationDto => ({
      id: n.id,
      eventType: n.event_type,
      subject: n.subject,
      body: n.body,
      emailSent: n.email_sent,
      emailMode: n.email_mode ?? null,
      createdAt: n.created_at.toISOString(),
    })),
  };
}

export async function assignReviewerAdmin(
  actor: Actor,
  id: string,
  reviewerId: string | null,
  meta: RequestMeta,
): Promise<AdminApplicationDetailDto> {
  requireArea(actor, "recruitment");
  const existing = await db.selectFrom("applications").select(["id", "assigned_reviewer_id"]).where("id", "=", id).executeTakeFirst();
  if (!existing) throw notFound("NOT_FOUND", "Application not found.");

  await db.transaction().execute(async (trx) => {
    await trx
      .updateTable("applications")
      .set({ assigned_reviewer_id: reviewerId, updated_at: new Date() })
      .where("id", "=", id)
      .execute();

    await audit(
      {
        actorId: actor.id,
        action: "recruitment.application.assign_reviewer",
        module: "recruitment",
        entityType: "application",
        entityId: id,
        ip: meta.ip,
        previousValue: { assignedReviewerId: existing.assigned_reviewer_id },
        newValue: { assignedReviewerId: reviewerId },
      },
      trx,
    );
  });

  return getApplicationAdmin(actor, id);
}

export async function addInternalNoteAdmin(
  actor: Actor,
  id: string,
  note: string,
  meta: RequestMeta,
): Promise<AdminApplicationDetailDto> {
  requireArea(actor, "recruitment");
  const existing = await db.selectFrom("applications").select("id").where("id", "=", id).executeTakeFirst();
  if (!existing) throw notFound("NOT_FOUND", "Application not found.");

  await db.transaction().execute(async (trx) => {
    await trx
      .insertInto("application_internal_notes")
      .values({
        id: newId(),
        application_id: id,
        author_id: actor.id,
        note: note.trim(),
      })
      .execute();

    await audit(
      {
        actorId: actor.id,
        action: "recruitment.application.internal_note",
        module: "recruitment",
        entityType: "application",
        entityId: id,
        ip: meta.ip,
      },
      trx,
    );
  });

  return getApplicationAdmin(actor, id);
}

export interface UpdateStatusInput {
  status: ApplicationStatus;
  applicantMessage?: string | null;
  interviewAt?: string | null;
  interviewLink?: string | null;
  interviewNotes?: string | null;
}

export async function updateApplicationStatusAdmin(
  actor: Actor,
  id: string,
  input: UpdateStatusInput,
  meta: RequestMeta,
): Promise<AdminApplicationDetailDto> {
  requireArea(actor, "recruitment");
  const row = await db.selectFrom("applications").selectAll().where("id", "=", id).executeTakeFirst();
  if (!row) throw notFound("NOT_FOUND", "Application not found.");

  const settingsRow = await getSettingsRow();
  const formData = parseJsonObject<Record<string, unknown>>(row.form_data, {});
  const now = new Date();

  await db.transaction().execute(async (trx) => {
    const isDecision = input.status === "APPROVED" || input.status === "REJECTED";
    await trx
      .updateTable("applications")
      .set({
        status: input.status,
        applicant_message: input.applicantMessage !== undefined ? (input.applicantMessage?.trim() || null) : row.applicant_message,
        interview_at: input.interviewAt ? new Date(input.interviewAt) : row.interview_at,
        interview_link: input.interviewLink !== undefined ? (input.interviewLink?.trim() || null) : row.interview_link,
        interview_notes: input.interviewNotes !== undefined ? (input.interviewNotes?.trim() || null) : row.interview_notes,
        reviewed_at: row.reviewed_at ?? now,
        decided_at: isDecision ? now : row.decided_at,
        decided_by: isDecision ? actor.id : row.decided_by,
        updated_at: now,
      })
      .where("id", "=", id)
      .execute();

    await trx
      .insertInto("application_status_history")
      .values({
        id: newId(),
        application_id: id,
        from_status: row.status,
        to_status: input.status,
        actor_id: actor.id,
        applicant_message: input.applicantMessage?.trim() || null,
      })
      .execute();

    // Idempotent onboarding when approved
    if (input.status === "APPROVED") {
      if (row.type === "TUTOR") {
        await trx
          .insertInto("tutor_profiles")
          .values({
            id: newId(),
            user_id: row.user_id,
            application_id: row.id,
            subjects: JSON.stringify(Array.isArray(formData.subjects) ? formData.subjects : typeof formData.subjects === "string" ? [formData.subjects] : []),
            classes: JSON.stringify(Array.isArray(formData.classes) ? formData.classes : typeof formData.classes === "string" ? [formData.classes] : []),
            curriculum: typeof formData.curriculum === "string" ? formData.curriculum : null,
            teaching_mode: typeof formData.teachingMode === "string" ? formData.teachingMode : null,
            locations: JSON.stringify(typeof formData.preferredLocation === "string" ? [formData.preferredLocation] : []),
            availability: JSON.stringify({
              days: formData.availableDays ?? null,
              time: formData.availableTime ?? null,
            }),
            expected_rate: typeof formData.expectedRate === "string" ? formData.expectedRate : null,
            status: "ACTIVE",
            approved_at: now,
            approved_by: actor.id,
            updated_at: now,
          })
          .onConflict((oc) =>
            oc.column("user_id").doUpdateSet({
              status: "ACTIVE",
              application_id: row.id,
              updated_at: now,
            }),
          )
          .execute();
      } else if (row.type === "INSTRUCTOR") {
        // Promote LEARNER -> INSTRUCTOR without downgrading existing staff/admin roles
        await trx
          .updateTable("users")
          .set({ role: "INSTRUCTOR", updated_at: now })
          .where("id", "=", row.user_id)
          .where("role", "=", "LEARNER")
          .execute();
      } else if (row.type === "AFFILIATE") {
        await trx
          .insertInto("affiliate_profiles")
          .values({
            id: newId(),
            user_id: row.user_id,
            application_id: row.id,
            referral_code: makeReferralCode(),
            affiliate_type: typeof formData.affiliateType === "string" ? formData.affiliateType : "INDIVIDUAL",
            commission_rate_bps: 1500,
            status: "ACTIVE",
            approved_at: now,
            approved_by: actor.id,
            updated_at: now,
          })
          .onConflict((oc) =>
            oc.column("user_id").doUpdateSet({
              status: "ACTIVE",
              application_id: row.id,
              updated_at: now,
            }),
          )
          .execute();
      } else if (row.type === "CAMPUS_AMBASSADOR") {
        await trx
          .insertInto("campus_ambassador_profiles")
          .values({
            id: newId(),
            user_id: row.user_id,
            application_id: row.id,
            university: typeof formData.university === "string" ? formData.university : null,
            department: typeof formData.department === "string" ? formData.department : null,
            campus_location: typeof formData.campusLocation === "string" ? formData.campusLocation : null,
            status: "ACTIVE",
            approved_at: now,
            approved_by: actor.id,
            updated_at: now,
          })
          .onConflict((oc) =>
            oc.column("user_id").doUpdateSet({
              status: "ACTIVE",
              application_id: row.id,
              updated_at: now,
            }),
          )
          .execute();
      }
    }

    await audit(
      {
        actorId: actor.id,
        action: `recruitment.application.status.${input.status.toLowerCase()}`,
        module: "recruitment",
        entityType: "application",
        entityId: id,
        ip: meta.ip,
        previousValue: { status: row.status },
        newValue: { status: input.status, applicantMessage: input.applicantMessage ?? null },
      },
      trx,
    );
  });

  if (row.status !== input.status) {
    await sendAndRecordNotification({
      applicationId: row.id,
      applicationCode: row.application_code,
      recipientId: row.user_id,
      email: row.email,
      name: row.full_name,
      type: row.type as ApplicationType,
      status: input.status,
      applicantMessage: input.applicantMessage ?? null,
      interviewAt: input.interviewAt ?? (row.interview_at ? row.interview_at.toISOString() : null),
      interviewLink: input.interviewLink ?? row.interview_link ?? null,
      notifyEnabled: settingsRow.notify_on_status_change,
    });
  }

  return getApplicationAdmin(actor, id);
}
