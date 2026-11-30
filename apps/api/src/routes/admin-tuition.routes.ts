import { Router } from "express";
import * as ctrl from "../controllers/tuition.controller";
import { authenticate } from "../middleware/auth";

export const router = Router();

router.use(authenticate);

router.get("/stats", ctrl.adminStats);
router.get("/posts", ctrl.adminListPosts);
router.patch("/posts/:id/status", ctrl.adminModeratePost);
router.get("/tutors", ctrl.adminListTutors);
router.patch("/tutors/:id", ctrl.adminUpdateTutor);
