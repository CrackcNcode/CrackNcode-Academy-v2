import { Router } from "express";
import * as ctrl from "../controllers/recruitment.controller";
import { authenticate } from "../middleware/auth";

export const router = Router();

router.use(authenticate);

router.get("/stats", ctrl.adminStats);
router.get("/settings", ctrl.adminGetSettings);
router.patch("/settings", ctrl.adminUpdateSettings);
router.get("/applications", ctrl.adminList);
router.get("/applications/export.csv", ctrl.adminExportCsv);
router.get("/applications/:id", ctrl.adminGet);
router.patch("/applications/:id/status", ctrl.adminUpdateStatus);
router.patch("/applications/:id/reviewer", ctrl.adminAssignReviewer);
router.post("/applications/:id/notes", ctrl.adminAddNote);
router.get("/applications/:id/documents/:docId/download", ctrl.adminDownloadDoc);
