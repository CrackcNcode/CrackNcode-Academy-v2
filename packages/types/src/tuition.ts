/** Tuition Marketplace shared domain types. */
import type { UserSummary } from "./index";

export type TuitionTeachingMode = "ONLINE" | "OFFLINE" | "HYBRID";
export type TuitionPostStatus =
  | "PENDING_REVIEW"
  | "OPEN"
  | "IN_PROGRESS"
  | "CLOSED"
  | "CANCELLED"
  | "REJECTED";
export type TuitionApplicationStatus =
  | "PENDING"
  | "SHORTLISTED"
  | "ACCEPTED"
  | "REJECTED"
  | "WITHDRAWN";
export type PreferredTutorGender = "ANY" | "MALE" | "FEMALE";

export interface PublicTutorDto {
  id: string;
  userId: string;
  user: UserSummary;
  isVerified: boolean;
  qualification: string | null;
  subjects: string[];
  classes: string[];
  curriculum: string | null;
  experienceYears: string | null;
  teachingMode: TuitionTeachingMode;
  division: string | null;
  district: string | null;
  locations: string[];
  availability: Record<string, unknown>;
  expectedRate: string | null;
  expectedFeeMin: number | null;
  expectedFeeMax: number | null;
  bio: string | null;
  status: "ACTIVE" | "SUSPENDED";
  approvedAt: string;
}

export interface PublicTuitionPostDto {
  id: string;
  postCode: string;
  title: string;
  academicLevel: string;
  subjects: string[];
  teachingMode: TuitionTeachingMode;
  division: string | null;
  district: string | null;
  area: string | null;
  preferredGender: PreferredTutorGender;
  qualificationReq: string | null;
  teachingDays: string | null;
  preferredTime: string | null;
  monthlyBudget: number | null;
  instructions: string | null;
  status: TuitionPostStatus;
  applicationCount: number;
  hasApplied: boolean;
  myApplicationStatus: TuitionApplicationStatus | null;
  isOwner: boolean;
  createdAt: string;
}

export interface MyTuitionPostDto extends PublicTuitionPostDto {
  guardianName: string;
  contactPhone: string;
  contactEmail: string | null;
  applications: TuitionApplicationForGuardianDto[];
}

export interface TuitionApplicationForGuardianDto {
  id: string;
  tuitionPostId: string;
  tutor: PublicTutorDto | null;
  tutorUser: UserSummary;
  message: string;
  experience: string;
  expectedFee: number | null;
  availability: string;
  status: TuitionApplicationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface MyTuitionApplicationDto {
  id: string;
  tuitionPostId: string;
  post: PublicTuitionPostDto;
  message: string;
  experience: string;
  expectedFee: number | null;
  availability: string;
  status: TuitionApplicationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AdminTuitionPostDto extends PublicTuitionPostDto {
  guardianName: string;
  contactPhone: string;
  contactEmail: string | null;
  user: UserSummary;
  moderatedAt: string | null;
}

export interface TuitionStatsDto {
  totalPosts: number;
  openPosts: number;
  pendingReviewPosts: number;
  totalApplications: number;
  activeTutors: number;
  verifiedTutors: number;
}
