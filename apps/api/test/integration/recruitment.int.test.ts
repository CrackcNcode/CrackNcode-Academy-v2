import type {
  AdminApplicationDetailDto,
  ApplicationDto,
  OnboardingProfilesDto,
  RecruitmentPublicConfig,
  RecruitmentStatsDto,
} from "@open-lms/types";
import { describe, expect, test } from "vitest";
import { db } from "../../src/db/kysely";
import { anon, as, createUser } from "./harness";
import { operator } from "./ops-fixtures";

describe("Join Our Team / recruitment workflow", () => {
  test("public config is accessible without auth; applicant endpoints require auth", async () => {
    const cfg = (await anon().get("/api/recruitment/config").expect(200))
      .body as RecruitmentPublicConfig;
    expect(cfg.applicationsOpen).toBe(true);
    expect(cfg.types.TUTOR.enabled).toBe(true);
    expect(cfg.types.INSTRUCTOR.enabled).toBe(true);
    expect(cfg.types.AFFILIATE.enabled).toBe(true);
    expect(cfg.types.CAMPUS_AMBASSADOR.enabled).toBe(true);

    await anon().get("/api/recruitment/applications").expect(401);
  });

  test("applicant can save draft, submit, and cannot duplicate active application; IDOR & internal notes are protected", async () => {
    const applicant = await createUser({ displayName: "Applicant One" });
    const otherUser = await createUser({ displayName: "Other User" });
    const admin = await operator("ADMIN");

    // Save draft
    const draft = (
      await as(applicant)
        .post("/api/recruitment/applications")
        .send({
          type: "TUTOR",
          fullName: "Applicant One",
          email: applicant.email,
          phone: "+8801711000001",
          formData: {
            location: "Dhaka",
            education: "BSc in CSE",
            subjects: "Mathematics, Physics",
            preferredClasses: "HSC",
            experience: "2_4",
            tuitionMode: "Online",
            bio: "Passionate STEM tutor.",
          },
          saveAsDraft: true,
        })
        .expect(200)
    ).body as ApplicationDto;

    expect(draft.status).toBe("DRAFT");
    expect(draft.applicationCode).toMatch(/^CNC-/);

    // Submit application
    const submitted = (
      await as(applicant)
        .post("/api/recruitment/applications")
        .send({
          type: "TUTOR",
          fullName: "Applicant One",
          email: applicant.email,
          phone: "+8801711000001",
          formData: {
            location: "Dhaka",
            education: "BSc in CSE",
            subjects: "Mathematics, Physics",
            preferredClasses: "HSC",
            experience: "2_4",
            tuitionMode: "Online",
            bio: "Passionate STEM tutor.",
          },
          saveAsDraft: false,
        })
        .expect(201)
    ).body as ApplicationDto;

    expect(submitted.id).toBe(draft.id);
    expect(submitted.status).toBe("SUBMITTED");

    // Duplicate active submission blocked
    await as(applicant)
      .post("/api/recruitment/applications")
      .send({
        type: "TUTOR",
        fullName: "Applicant One",
        email: applicant.email,
        phone: "+8801711000001",
        formData: { subjects: "Math" },
        saveAsDraft: false,
      })
      .expect(409);

    // IDOR check: another user cannot read or withdraw this application
    await as(otherUser).get(`/api/recruitment/applications/${submitted.id}`).expect(403);
    await as(otherUser).post(`/api/recruitment/applications/${submitted.id}/withdraw`).send({}).expect(403);

    // Non-authorized roles cannot access admin recruitment endpoints
    const finance = await operator("FINANCE");
    await as(finance).get("/api/admin/recruitment/stats").expect(403);
    await as(applicant).get("/api/admin/recruitment/applications").expect(403);

    // Admin adds an internal note
    const withNote = (
      await as(admin)
        .post(`/api/admin/recruitment/applications/${submitted.id}/notes`)
        .send({ note: "Strong academic background, internal salary band A." })
        .expect(200)
    ).body as AdminApplicationDetailDto;
    expect(withNote.internalNotes).toHaveLength(1);

    // Applicant endpoint MUST NOT expose internalNotes
    const applicantView = (
      await as(applicant).get(`/api/recruitment/applications/${submitted.id}`).expect(200)
    ).body as Record<string, unknown>;
    expect("internalNotes" in applicantView).toBe(false);

    // Admin approves -> creates tutor_profiles idempotently
    const approved = (
      await as(admin)
        .patch(`/api/admin/recruitment/applications/${submitted.id}/status`)
        .send({
          status: "APPROVED",
          applicantMessage: "Welcome to CrackNCode Tutor Team!",
        })
        .expect(200)
    ).body as AdminApplicationDetailDto;
    expect(approved.status).toBe("APPROVED");

    // Re-approving is idempotent (does not fail or duplicate tutor_profiles)
    await as(admin)
      .patch(`/api/admin/recruitment/applications/${submitted.id}/status`)
      .send({ status: "APPROVED" })
      .expect(200);

    const profiles = (
      await as(applicant).get("/api/recruitment/my-profiles").expect(200)
    ).body as OnboardingProfilesDto;
    expect(profiles.tutor).not.toBeNull();
    expect(profiles.tutor?.subjects).toEqual(["Mathematics, Physics"]);

    const stats = (await as(admin).get("/api/admin/recruitment/stats").expect(200))
      .body as RecruitmentStatsDto;
    expect(stats.approved).toBeGreaterThanOrEqual(1);
  });

  test("approving INSTRUCTOR promotes user role and approving AFFILIATE generates referral code", async () => {
    const instructorApplicant = await createUser({ displayName: "Future Instructor" });
    const affiliateApplicant = await createUser({ displayName: "Future Affiliate" });
    const admin = await operator("ADMIN");

    const instApp = (
      await as(instructorApplicant)
        .post("/api/recruitment/applications")
        .send({
          type: "INSTRUCTOR",
          fullName: "Future Instructor",
          email: instructorApplicant.email,
          phone: "+8801711000002",
          formData: {
            expertise: "Full-Stack TypeScript",
            courseTitle: "Production Next.js",
            bio: "Senior engineer with 6 years experience.",
          },
          saveAsDraft: false,
        })
        .expect(201)
    ).body as ApplicationDto;

    await as(admin)
      .patch(`/api/admin/recruitment/applications/${instApp.id}/status`)
      .send({ status: "APPROVED" })
      .expect(200);

    const promoted = await db
      .selectFrom("users")
      .select(["role"])
      .where("id", "=", instructorApplicant.id)
      .executeTakeFirstOrThrow();
    expect(promoted.role).toBe("INSTRUCTOR");

    const affApp = (
      await as(affiliateApplicant)
        .post("/api/recruitment/applications")
        .send({
          type: "AFFILIATE",
          fullName: "Future Affiliate",
          email: affiliateApplicant.email,
          phone: "+8801711000003",
          formData: {
            channels: "YouTube, Facebook",
            audienceSize: "25,000+",
            bio: "Tech content creator.",
          },
          saveAsDraft: false,
        })
        .expect(201)
    ).body as ApplicationDto;

    await as(admin)
      .patch(`/api/admin/recruitment/applications/${affApp.id}/status`)
      .send({ status: "APPROVED" })
      .expect(200);

    const affProfiles = (
      await as(affiliateApplicant).get("/api/recruitment/my-profiles").expect(200)
    ).body as OnboardingProfilesDto;
    expect(affProfiles.affiliate?.referralCode).toMatch(/^CNC/);
  });
});
