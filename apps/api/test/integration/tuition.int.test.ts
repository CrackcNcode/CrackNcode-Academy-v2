import type {
  AdminTuitionPostDto,
  MyTuitionApplicationDto,
  MyTuitionPostDto,
  PublicTuitionPostDto,
  PublicTutorDto,
  TuitionStatsDto,
} from "@open-lms/types";
import { describe, expect, test } from "vitest";
import { newId } from "../../src/core/ids";
import { db } from "../../src/db/kysely";
import { anon, as, createUser } from "./harness";
import { operator } from "./ops-fixtures";

describe("Tuition Marketplace", () => {
  test("guardian posts tuition, public listing hides contact details, approved tutor applies with duplicate protection, and admin moderates/verifies", async () => {
    const guardian = await createUser({ displayName: "Guardian User" });
    const otherUser = await createUser({ displayName: "Other User" });
    const tutorUser = await createUser({ displayName: "Approved Tutor" });
    const admin = await operator("ADMIN");

    // Seed an active tutor_profiles row for tutorUser (as created when Join Our Team tutor application is approved)
    const tutorProfileId = newId();
    await db
      .insertInto("tutor_profiles")
      .values({
        id: tutorProfileId,
        user_id: tutorUser.id,
        subjects: JSON.stringify(["Mathematics", "Physics"]),
        classes: JSON.stringify(["HSC / Class 11–12"]),
        teaching_mode: "HYBRID",
        division: "Dhaka",
        district: "Dhaka",
        locations: JSON.stringify(["Uttara", "Dhanmondi"]),
        qualification: "BSc in CSE, BUET",
        experience_years: "4 years",
        expected_fee_min: 8000,
        expected_fee_max: 12000,
        status: "ACTIVE",
      })
      .execute();

    // Offline tuition without district/area must fail validation
    await as(guardian)
      .post("/api/tuition/posts")
      .send({
        guardianName: "Guardian User",
        contactPhone: "+8801700000001",
        title: "Need Offline Math Tutor",
        academicLevel: "HSC / Class 11–12",
        subjects: ["Mathematics"],
        teachingMode: "OFFLINE",
      })
      .expect(400);

    // Valid Offline tuition post
    const created = (
      await as(guardian)
        .post("/api/tuition/posts")
        .send({
          guardianName: "Guardian User",
          contactPhone: "+8801700000001",
          contactEmail: "guardian@example.com",
          title: "HSC Physics & Math Home Tutor",
          academicLevel: "HSC / Class 11–12",
          subjects: ["Mathematics", "Physics"],
          teachingMode: "OFFLINE",
          division: "Dhaka",
          district: "Dhaka",
          area: "Dhanmondi",
          monthlyBudget: 10000,
        })
        .expect(201)
    ).body as PublicTuitionPostDto;

    expect(created.postCode).toMatch(/^CNC-T-/);

    // Public listing MUST NOT expose guardianName, contactPhone, or contactEmail
    const publicList = (await anon().get("/api/tuition/posts?mode=OFFLINE").expect(200))
      .body as { items: Record<string, unknown>[]; total: number };
    const foundPublic = publicList.items.find((i) => i.id === created.id);
    expect(foundPublic).toBeDefined();
    expect("contactPhone" in foundPublic!).toBe(false);
    expect("contactEmail" in foundPublic!).toBe(false);
    expect("guardianName" in foundPublic!).toBe(false);

    // Non-tutor cannot apply
    await as(otherUser)
      .post(`/api/tuition/posts/${created.id}/apply`)
      .send({
        message: "I would like to teach this student.",
        experience: "1 year",
        availability: "Evenings",
      })
      .expect(403);

    // Approved tutor applies
    const app = (
      await as(tutorUser)
        .post(`/api/tuition/posts/${created.id}/apply`)
        .send({
          message: "I have 4 years of HSC Physics & Math teaching experience.",
          experience: "4 years",
          expectedFee: 10000,
          availability: "Sat-Wed 6 PM",
        })
        .expect(201)
    ).body as MyTuitionApplicationDto;
    expect(app.status).toBe("PENDING");

    // Duplicate application blocked (409)
    await as(tutorUser)
      .post(`/api/tuition/posts/${created.id}/apply`)
      .send({
        message: "Applying a second time should fail.",
        experience: "4 years",
        availability: "Sat-Wed 6 PM",
      })
      .expect(409);

    // IDOR: otherUser cannot accept applications on guardian's post
    await as(otherUser)
      .patch(`/api/tuition/my/posts/${created.id}/applications/${app.id}`)
      .send({ status: "ACCEPTED" })
      .expect(403);

    // Guardian views received applications and shortlists
    const myPosts = (await as(guardian).get("/api/tuition/my/posts").expect(200))
      .body as MyTuitionPostDto[];
    expect(myPosts.some((p) => p.id === created.id && p.applications.length === 1)).toBe(true);

    await as(guardian)
      .patch(`/api/tuition/my/posts/${created.id}/applications/${app.id}`)
      .send({ status: "SHORTLISTED" })
      .expect(200);

    // Non-admin cannot access admin tuition endpoints
    await as(guardian).get("/api/admin/tuition/stats").expect(403);

    // Admin verifies tutor and moderates post
    const verifiedTutor = (
      await as(admin)
        .patch(`/api/admin/tuition/tutors/${tutorProfileId}`)
        .send({ isVerified: true })
        .expect(200)
    ).body as PublicTutorDto;
    expect(verifiedTutor.isVerified).toBe(true);

    const moderated = (
      await as(admin)
        .patch(`/api/admin/tuition/posts/${created.id}/status`)
        .send({ status: "CLOSED" })
        .expect(200)
    ).body as AdminTuitionPostDto;
    expect(moderated.status).toBe("CLOSED");

    const stats = (await as(admin).get("/api/admin/tuition/stats").expect(200))
      .body as TuitionStatsDto;
    expect(stats.verifiedTutors).toBeGreaterThanOrEqual(1);
  });
});
