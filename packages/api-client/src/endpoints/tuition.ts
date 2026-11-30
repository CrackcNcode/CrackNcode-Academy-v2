import type {
  AdminTuitionPostDto,
  MyTuitionApplicationDto,
  MyTuitionPostDto,
  PreferredTutorGender,
  PublicTuitionPostDto,
  PublicTutorDto,
  TuitionApplicationStatus,
  TuitionPostStatus,
  TuitionStatsDto,
  TuitionTeachingMode,
} from "@open-lms/types";
import type { Helpers } from "./helpers";

export interface TuitionTutorQuery {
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

export interface TuitionPostQuery {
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

export interface CreateTuitionPostPayload {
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

export interface ApplyTuitionPayload {
  message: string;
  experience: string;
  expectedFee?: number | null;
  availability: string;
}

export function tuitionEndpoints(h: Helpers) {
  return {
    tuition: {
      tutors: (q: TuitionTutorQuery = {}) =>
        h.pub<{ items: PublicTutorDto[]; total: number }>("/tuition/tutors", h.pq(q)),
      tutor: (id: string) =>
        h.pub<PublicTutorDto>(`/tuition/tutors/${encodeURIComponent(id)}`),
      posts: (q: TuitionPostQuery = {}) =>
        h.pub<{ items: PublicTuitionPostDto[]; total: number }>("/tuition/posts", h.pq(q)),
      post: (id: string) =>
        h.pub<PublicTuitionPostDto>(`/tuition/posts/${encodeURIComponent(id)}`),
      createPost: (body: CreateTuitionPostPayload) =>
        h.post<PublicTuitionPostDto>("/tuition/posts", body),
      myPosts: () => h.get<MyTuitionPostDto[]>("/tuition/my/posts"),
      updateMyPostStatus: (id: string, status: "OPEN" | "CLOSED" | "CANCELLED") =>
        h.patch<PublicTuitionPostDto>(`/tuition/my/posts/${encodeURIComponent(id)}/status`, { status }),
      updateGuardianApp: (
        postId: string,
        appId: string,
        status: "SHORTLISTED" | "ACCEPTED" | "REJECTED",
      ) =>
        h.patch<{ ok: true; status: TuitionApplicationStatus }>(
          `/tuition/my/posts/${encodeURIComponent(postId)}/applications/${encodeURIComponent(appId)}`,
          { status },
        ),
      myTutorProfile: () => h.get<PublicTutorDto | null>("/tuition/my/tutor-profile"),
      updateMyTutorProfile: (body: {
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
      }) => h.patch<PublicTutorDto>("/tuition/my/tutor-profile", body),
      apply: (postId: string, body: ApplyTuitionPayload) =>
        h.post<MyTuitionApplicationDto>(`/tuition/posts/${encodeURIComponent(postId)}/apply`, body),
      myApplications: () => h.get<MyTuitionApplicationDto[]>("/tuition/my/applications"),
      withdrawApplication: (appId: string) =>
        h.post<{ ok: true }>(`/tuition/my/applications/${encodeURIComponent(appId)}/withdraw`, {}),
    },
    adminTuition: {
      stats: () => h.get<TuitionStatsDto>("/admin/tuition/stats"),
      posts: (q: { q?: string; status?: TuitionPostStatus; mode?: TuitionTeachingMode; limit?: number; offset?: number } = {}) =>
        h.get<{ items: AdminTuitionPostDto[]; total: number }>("/admin/tuition/posts", h.pq(q)),
      moderatePost: (id: string, status: TuitionPostStatus) =>
        h.patch<AdminTuitionPostDto>(`/admin/tuition/posts/${encodeURIComponent(id)}/status`, { status }),
      tutors: (q: { q?: string; verifiedOnly?: boolean; limit?: number; offset?: number } = {}) =>
        h.get<{ items: PublicTutorDto[]; total: number }>("/admin/tuition/tutors", h.pq(q)),
      updateTutor: (id: string, body: { isVerified?: boolean; status?: "ACTIVE" | "SUSPENDED" }) =>
        h.patch<PublicTutorDto>(`/admin/tuition/tutors/${encodeURIComponent(id)}`, body),
    },
  };
}
