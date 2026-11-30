import { Router } from "express";
import * as ctrl from "../controllers/recruitment.controller";
import { authenticate } from "../middleware/auth";
import { rateLimit } from "../middleware/rate-limit";

export const router = Router();

router.get("/config", ctrl.publicConfig);
router.get("/my-profiles", authenticate, ctrl.myProfiles);
router.get("/applications", authenticate, ctrl.listMine);
router.post("/applications", authenticate, rateLimit("recruitment-apply", 20, 600), ctrl.saveOrSubmit);
router.get("/applications/:id", authenticate, ctrl.getMine);
router.post("/applications/:id/respond", authenticate, rateLimit("recruitment-respond", 20, 600), ctrl.respond);
router.post("/applications/:id/withdraw", authenticate, ctrl.withdraw);
router.get("/applications/:id/documents/:docId/download", authenticate, ctrl.downloadMyDoc);
