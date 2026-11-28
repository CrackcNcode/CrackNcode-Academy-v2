/**
 * Signature-verified webhook routes for Bunny Stream and Mux Video.
 * Mounted inside WEBHOOK_MOUNTS before JSON parsing so signatures verify exact raw bytes.
 */
import { Router } from "express";
import * as ctrl from "../controllers/video-security.controller";

export const router = Router();

router.post("/bunny", ctrl.bunnyWebhook);
router.post("/mux", ctrl.muxWebhook);
