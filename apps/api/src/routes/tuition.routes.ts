import { Router } from "express";
import * as ctrl from "../controllers/tuition.controller";
import { authenticate, optionalAuth } from "../middleware/auth";
import { rateLimit } from "../middleware/rate-limit";

export const router = Router();

// Public Tutor directory
router.get("/tutors", ctrl.listTutors);
router.get("/tutors/:id", ctrl.getTutor);

// Public Tuition Jobs
router.get("/posts", optionalAuth, ctrl.listPosts);
router.get("/posts/:id", optionalAuth, ctrl.getPost);

// Guardian / Student workflows
router.post("/posts", authenticate, rateLimit("tuition-post", 15, 600), ctrl.createPost);
router.get("/my/posts", authenticate, ctrl.myPosts);
router.patch("/my/posts/:id/status", authenticate, ctrl.updateMyPostStatus);
router.patch("/my/posts/:id/applications/:appId", authenticate, ctrl.updateAppByGuardian);

// Tutor workflows
router.get("/my/tutor-profile", authenticate, ctrl.myTutorProfile);
router.patch("/my/tutor-profile", authenticate, ctrl.updateMyTutorProfile);
router.post("/posts/:id/apply", authenticate, rateLimit("tuition-apply", 20, 600), ctrl.applyToPost);
router.get("/my/applications", authenticate, ctrl.myApplications);
router.post("/my/applications/:appId/withdraw", authenticate, ctrl.withdrawApplication);
